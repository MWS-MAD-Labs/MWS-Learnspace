import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { web } from "../application/web";
import { CacheKey, cacheKey } from "../constants/cache";
import { GUARDIAN_SESSION_COOKIE, GuardianAuthMessage, GuardianPortalMessage } from "../constants/guardian-auth";
import { LIMITS } from "../constants/limits";
import { GuardianAccessMode } from "../generated/prisma/client";
import { env } from "../lib/env";
import { testOutbox } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { escapeHtml, signInLinkMail, monthlyNotice, noticeMail, progressNotice } from "../service/guardian-mail";
import type { GuardianPeriodResponse, GuardianPortalResponse } from "../service/guardian-portal-service";
import { GuardianSyncService } from "../service/guardian-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { describePeriod, nextPeriodAfter, openPeriodOn, periodsOverlap, periodState, PeriodState, shortDate } from "../utils/guardian-portal";
import { addDays, todayIn } from "../utils/date";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { centralClass, deleteAllTestData, deleteTestClassData, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { closePortalFixture, openPortalToday } from "./portal-fixtures";
import { centralGuardian, centralStudent } from "./student-fixtures";
import { clearRedisKeys, createPersonTracker, TEST_RUN_ID, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const manager = people.create("portal-manager");
const reader = people.create("portal-reader");
const plain = people.create("portal-plain");

const ORIGIN = (process.env.CORS_ORIGINS ?? "http://localhost:5181").split(",")[0]!.trim();
const MOM = `${TEST_RUN_ID}-portal-mom@parents.example.com`;
const READ = [Permission.USE, Permission.GUARDIAN_READ];
const MANAGE = [Permission.USE, Permission.GUARDIAN_READ, Permission.GUARDIAN_MANAGE];
const DEFAULT_SETTING = { id: "default", is_open: true, access_mode: GuardianAccessMode.ALWAYS, report_days: null, session_hours: 168 };
const TODAY = todayIn(SCHOOL_TIME_ZONE);

const sessionKeys = new Set<string>();

async function staff(person: TestPerson, permissions: Permission[]) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  return hubCookie(person);
}

type Reply<T> = { status: number; body: { data?: T; errors?: string } };

async function call<T>(method: string, path: string, cookie?: string, body?: unknown): Promise<Reply<T>> {
  const res = await web.request(path, {
    method,
    headers: { ...(cookie ? { cookie } : {}), origin: ORIGIN, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json()) as Reply<T>["body"] };
}

const post = (path: string, body: unknown, cookie?: string) =>
  web.request(`/api/guardian-auth${path}`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
// The address of the last sign-in link mailed, and its token.
const lastLink = (to: string) => [...testOutbox].reverse().find((item) => item.to === to)?.text.match(/https?:\/\/\S+/)?.[0];
const linkToken = (link: string) => new URL(link).searchParams.get("link")!;

async function guardianSignIn() {
  await redis.del(cacheKey(CacheKey.GUARDIAN_COOLDOWN, MOM));
  await post("/link/request", { email: MOM });
  const link = linkToken(lastLink(MOM)!);
  sessionKeys.add(cacheKey(CacheKey.GUARDIAN_LINK, createHash("sha256").update(link).digest("hex")));
  const res = await post("/link", { token: link });
  const token = /learnspace_guardian=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[1];
  const session = token ? cacheKey(CacheKey.GUARDIAN_SESSION, createHash("sha256").update(token).digest("hex")) : "";
  if (session) sessionKeys.add(session);
  return { res, cookie: `${GUARDIAN_SESSION_COOKIE}=${token}`, session };
}

const setting = (data: Record<string, unknown>) => prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data });

const body = (overrides: Record<string, unknown> = {}) => ({ is_open: true, access_mode: GuardianAccessMode.ALWAYS, report_days: 30, session_hours: 12, ...overrides });
const put = async (overrides: Record<string, unknown> = {}, permissions = MANAGE) => call<GuardianPortalResponse>("PUT", "/api/guardian-portal", await staff(manager, permissions), body(overrides));

const period = (overrides: Record<string, unknown> = {}) => ({
  name: `${TEST_RUN_ID} October`,
  opens_on: addDays(TODAY, 10),
  closes_on: addDays(TODAY, 14),
  fill_deadline: addDays(TODAY, 8),
  covers_from: null,
  covers_to: null,
  ...overrides,
});
const addPeriod = async (overrides: Record<string, unknown> = {}, permissions = MANAGE) => call<GuardianPeriodResponse>("POST", "/api/guardian-portal/periods", await staff(manager, permissions), period(overrides));
const periodRows = () => prismaClient.guardianAccessPeriod.findMany({ where: { name: { startsWith: TEST_RUN_ID } } });

const reset = async () => {
  await closePortalFixture();
  await prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data: { ...DEFAULT_SETTING, updated_by_id: null } });
  await prismaClient.guardianAccessPeriod.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
  await prismaClient.guardianPortalChange.deleteMany({ where: { actor: { central_person_id: { in: [manager.sub, reader.sub] } } } });
  await clearRedisKeys(cacheKey(CacheKey.GUARDIAN_COOLDOWN, TEST_RUN_ID));
  if (sessionKeys.size > 0) await redis.del(...sessionKeys);
  sessionKeys.clear();
};

type Status = { open: boolean; message: string | null };
const status = () => call<Status>("GET", "/api/guardian-auth/portal-status");

describe("when families can open the portal", () => {
  beforeAll(async () => {
    await reset();
    await deleteTestClassData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a")]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([centralStudent("ana")]);
    await StudentSyncService.syncStudents();
  });

  beforeEach(async () => {
    FakeCentral.guardians([centralGuardian("ana", "mom", { full_name: "Siti Ibu", type: "MOTHER", email: MOM, is_primary: true })]);
    await GuardianSyncService.syncGuardians({ dryRun: false });
    testOutbox.length = 0;
  });

  afterEach(async () => {
    await reset();
    FakeCentral.resetGuardians();
  });

  afterAll(async () => {
    await reset();
    await deleteAllTestData();
  });

  describe("the setting", () => {
    it("starts with the portal on and always open, no limit on reading, and a week of sign in", async () => {
      const res = await call<GuardianPortalResponse>("GET", "/api/guardian-portal", await staff(reader, READ));

      expect(res.body.data).toMatchObject({ is_open: true, access_mode: GuardianAccessMode.ALWAYS, report_days: null, session_hours: 168, updated_by: null });
    });

    it("is read with the right to read it, and changed only with the right to manage it", async () => {
      expect((await call("GET", "/api/guardian-portal", await staff(plain, [Permission.USE]))).status).toBe(403);
      expect((await call("GET", "/api/guardian-portal")).status).toBe(401);
      expect((await put({}, READ)).status).toBe(403);
      expect(await prismaClient.guardianPortalSetting.findUniqueOrThrow({ where: { id: "default" } })).toMatchObject({ report_days: null, session_hours: 168 });
    });

    it("saves what was sent, says who changed it, and keeps the change as it was and as it became", async () => {
      const res = await put({ access_mode: GuardianAccessMode.PERIODS, report_days: 30, session_hours: 12 });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ access_mode: GuardianAccessMode.PERIODS, report_days: 30, session_hours: 12, updated_by: manager.email });
      const change = await prismaClient.guardianPortalChange.findFirstOrThrow({ where: { actor: { central_person_id: manager.sub } } });
      expect(change.before).toMatchObject({ access_mode: GuardianAccessMode.ALWAYS, session_hours: 168, report_days: null });
      expect(change.after).toMatchObject({ access_mode: GuardianAccessMode.PERIODS, session_hours: 12, report_days: 30 });
    });

    it("refuses what cannot work", async () => {
      const refused = async (overrides: Record<string, unknown>) => (await put(overrides)).status;

      expect(await refused({ session_hours: 0 })).toBe(400);
      expect(await refused({ session_hours: LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MAX + 1 })).toBe(400);
      expect(await refused({ report_days: 0 })).toBe(400);
      expect(await refused({ report_days: LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MAX + 1 })).toBe(400);
      expect(await refused({ days: ["MONDAY"] })).toBe(400);
      expect(await refused({ access_mode: "SOMETIMES" })).toBe(400);
      expect(await refused({ access_mode: undefined })).toBe(400);
      expect(await prismaClient.guardianPortalChange.count({ where: { actor: { central_person_id: manager.sub } } })).toBe(0);
    });

    it("allows reading with no limit and the longest session", async () => {
      expect((await put({ report_days: null, session_hours: LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MAX })).status).toBe(200);
    });
  });

  describe("the periods", () => {
    it("adds a period, lists it newest first with its state, and is seen by readers", async () => {
      const added = await addPeriod();
      await addPeriod({ name: `${TEST_RUN_ID} November`, opens_on: addDays(TODAY, 40), closes_on: addDays(TODAY, 44), fill_deadline: addDays(TODAY, 38) });

      const list = await call<GuardianPeriodResponse[]>("GET", "/api/guardian-portal/periods", await staff(reader, READ));

      expect(added.status).toBe(201);
      expect(added.body.data).toMatchObject({ name: `${TEST_RUN_ID} October`, opens_on: addDays(TODAY, 10), closes_on: addDays(TODAY, 14), fill_deadline: addDays(TODAY, 8), state: PeriodState.UPCOMING });
      expect(list.body.data!.filter((item) => item.name.startsWith(TEST_RUN_ID)).map((item) => item.name)).toEqual([`${TEST_RUN_ID} November`, `${TEST_RUN_ID} October`]);
    });

    it("says whether a period is upcoming, open, or closed", async () => {
      await addPeriod({ name: `${TEST_RUN_ID} past`, opens_on: addDays(TODAY, -20), closes_on: addDays(TODAY, -15), fill_deadline: addDays(TODAY, -22) });
      await addPeriod({ name: `${TEST_RUN_ID} now`, opens_on: addDays(TODAY, -1), closes_on: addDays(TODAY, 1), fill_deadline: addDays(TODAY, -3) });

      const list = (await call<GuardianPeriodResponse[]>("GET", "/api/guardian-portal/periods", await staff(reader, READ))).body.data!.filter((item) => item.name.startsWith(TEST_RUN_ID));

      expect(Object.fromEntries(list.map((item) => [item.name.replace(`${TEST_RUN_ID} `, ""), item.state]))).toEqual({ past: PeriodState.CLOSED, now: PeriodState.OPEN });
    });

    it("changes and removes a period, with the right to manage, and keeps each change", async () => {
      const added = (await addPeriod()).body.data!;
      const cookie = await staff(manager, MANAGE);

      const changed = await call<GuardianPeriodResponse>("PUT", `/api/guardian-portal/periods/${added.id}`, cookie, period({ closes_on: addDays(TODAY, 15) }));
      expect(changed.body.data!.closes_on).toBe(addDays(TODAY, 15));
      expect((await call("PUT", `/api/guardian-portal/periods/${added.id}`, await staff(reader, READ), period())).status).toBe(403);
      expect((await call("DELETE", `/api/guardian-portal/periods/${added.id}`, await staff(reader, READ))).status).toBe(403);
      expect((await call("DELETE", `/api/guardian-portal/periods/${added.id}`, cookie)).status).toBe(200);
      expect((await call("DELETE", `/api/guardian-portal/periods/${added.id}`, cookie)).status).toBe(404);

      expect(await periodRows()).toHaveLength(0);
      const kept = await prismaClient.guardianPortalChange.findMany({ where: { actor: { central_person_id: manager.sub } }, orderBy: { created_at: "asc" } });
      expect(kept.map((item) => Object.keys(item.after as object)[0] ?? Object.keys(item.before as object)[0])).toEqual(["added", "changed", "removed"]);
    });

    it("refuses what cannot work", async () => {
      const refused = async (overrides: Record<string, unknown>) => (await addPeriod(overrides)).status;

      expect(await refused({ name: "  " })).toBe(400);
      expect(await refused({ closes_on: addDays(TODAY, 9) })).toBe(400);
      expect(await refused({ closes_on: addDays(TODAY, 10 + LIMITS.GUARDIAN_PERIOD_DAYS_MAX) })).toBe(400);
      expect(await refused({ fill_deadline: addDays(TODAY, 10) })).toBe(400);
      expect(await refused({ covers_from: addDays(TODAY, 1) })).toBe(400);
      expect(await refused({ covers_from: addDays(TODAY, 5), covers_to: addDays(TODAY, 2) })).toBe(400);
      expect(await refused({ covers_from: addDays(TODAY, 1), covers_to: addDays(TODAY, 9) })).toBe(400);
      expect(await refused({ extra: true })).toBe(400);
      expect(await refused({ opens_on: "2026-13-40" })).toBe(400);
      expect((await addPeriod({}, READ)).status).toBe(403);
      expect(await periodRows()).toHaveLength(0);
    });

    it("keeps the days covered by the reports, and refuses a second period that shares a day", async () => {
      const added = await addPeriod({ covers_from: addDays(TODAY, -20), covers_to: addDays(TODAY, 8) });
      expect(added.body.data).toMatchObject({ covers_from: addDays(TODAY, -20), covers_to: addDays(TODAY, 8) });

      const clash = await addPeriod({ name: `${TEST_RUN_ID} clash`, opens_on: addDays(TODAY, 14), closes_on: addDays(TODAY, 20), fill_deadline: addDays(TODAY, 12) });
      expect(clash.status).toBe(409);
      expect(clash.body.errors).toBe(GuardianPortalMessage.OVERLAP);
      expect((await addPeriod({ name: `${TEST_RUN_ID} next`, opens_on: addDays(TODAY, 15), closes_on: addDays(TODAY, 20), fill_deadline: addDays(TODAY, 12) })).status).toBe(201);
    });

    it("lets a period be changed without clashing with itself, and clears its mail marks when its days move", async () => {
      const added = (await addPeriod()).body.data!;
      await prismaClient.guardianAccessPeriod.update({ where: { id: added.id }, data: { opened_notice_sent_at: new Date(), closing_notice_sent_at: new Date() } });
      const cookie = await staff(manager, MANAGE);

      await call("PUT", `/api/guardian-portal/periods/${added.id}`, cookie, period({ name: `${TEST_RUN_ID} renamed` }));
      expect(await prismaClient.guardianAccessPeriod.findUniqueOrThrow({ where: { id: added.id } })).toMatchObject({ name: `${TEST_RUN_ID} renamed`, opened_notice_sent_at: expect.any(Date) });

      await call("PUT", `/api/guardian-portal/periods/${added.id}`, cookie, period({ closes_on: addDays(TODAY, 20) }));
      expect(await prismaClient.guardianAccessPeriod.findUniqueOrThrow({ where: { id: added.id } })).toMatchObject({ opened_notice_sent_at: null, closing_notice_sent_at: null });
    });
  });

  describe("always open", () => {
    it("is open with no period, and sends a sign-in link", async () => {
      expect((await status()).body.data).toEqual({ open: true, message: null });
      expect((await post("/link/request", { email: MOM })).status).toBe(200);
      expect(testOutbox.filter((item) => item.to === MOM)).toHaveLength(1);
    });

    it("is closed when switched off, and says to try again later", async () => {
      await setting({ is_open: false });
      expect((await status()).body.data).toEqual({ open: false, message: `${GuardianAuthMessage.PORTAL_CLOSED}. Please try again later.` });
      expect((await post("/link/request", { email: MOM })).status).toBe(403);
    });
  });

  // The rest is for a school that chose periods: the portal opens only in them.
  describe("opening and closing", () => {
    beforeEach(async () => {
      await setting({ access_mode: GuardianAccessMode.PERIODS });
    });

    it("is closed with no period, and says to try again later", async () => {
      expect((await status()).body.data).toEqual({ open: false, message: `${GuardianAuthMessage.PORTAL_CLOSED}. Please try again later.` });
    });

    it("names the next period while it is closed, and is open inside one", async () => {
      await addPeriod({ opens_on: addDays(TODAY, 10), closes_on: addDays(TODAY, 14), fill_deadline: addDays(TODAY, 8) });

      const closed = (await status()).body.data!;
      expect(closed.open).toBe(false);
      expect(closed.message).toBe(`${GuardianAuthMessage.PORTAL_CLOSED}. It opens ${describePeriod({ opens_on: addDays(TODAY, 10), closes_on: addDays(TODAY, 14) })}.`);

      await addPeriod({ name: `${TEST_RUN_ID} now`, opens_on: addDays(TODAY, -1), closes_on: addDays(TODAY, 1), fill_deadline: addDays(TODAY, -3) });
      expect((await status()).body.data).toEqual({ open: true, message: null });
    });

    it("is open on the first and the last day of a period, and closed the day after", async () => {
      await addPeriod({ name: `${TEST_RUN_ID} first`, opens_on: TODAY, closes_on: addDays(TODAY, 3), fill_deadline: addDays(TODAY, -2) });
      expect((await status()).body.data!.open).toBe(true);
      await prismaClient.guardianAccessPeriod.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });

      await addPeriod({ name: `${TEST_RUN_ID} last`, opens_on: addDays(TODAY, -3), closes_on: TODAY, fill_deadline: addDays(TODAY, -5) });
      expect((await status()).body.data!.open).toBe(true);
      await prismaClient.guardianAccessPeriod.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });

      await addPeriod({ name: `${TEST_RUN_ID} over`, opens_on: addDays(TODAY, -5), closes_on: addDays(TODAY, -1), fill_deadline: addDays(TODAY, -7) });
      expect((await status()).body.data!.open).toBe(false);
    });

    it("can be switched off even inside a period", async () => {
      await addPeriod({ opens_on: addDays(TODAY, -1), closes_on: addDays(TODAY, 1), fill_deadline: addDays(TODAY, -3) });
      await setting({ is_open: false });

      expect((await status()).body.data).toEqual({ open: false, message: `${GuardianAuthMessage.PORTAL_CLOSED}. Please try again later.` });
    });

    it("sends no link and opens none while the portal is closed", async () => {
      const asked = await post("/link/request", { email: MOM });
      const tried = await post("/link", { token: "a".repeat(LIMITS.GUARDIAN_LINK_TOKEN_LENGTH) });

      expect(asked.status).toBe(403);
      expect(tried.status).toBe(403);
      expect(((await asked.json()) as { errors: string }).errors).toContain(GuardianAuthMessage.PORTAL_CLOSED);
      expect(testOutbox.filter((item) => item.to === MOM)).toHaveLength(0);
    });

    it("refuses a guardian who is signed in once the period is over, keeps the session, and lets them in when a period opens", async () => {
      await openPortalToday();
      const { cookie, session } = await guardianSignIn();
      expect((await web.request("/api/guardian-auth/me", { headers: { cookie } })).status).toBe(200);

      await closePortalFixture();
      expect((await web.request("/api/guardian/reports", { headers: { cookie } })).status).toBe(403);
      expect(await redis.exists(session)).toBe(1);

      await openPortalToday();
      expect((await web.request("/api/guardian/reports", { headers: { cookie } })).status).toBe(200);
    });

    it("makes the session as long as the setting says", async () => {
      await openPortalToday();
      await setting({ session_hours: 2 });

      const { res, session } = await guardianSignIn();

      expect(res.headers.get("set-cookie")).toMatch(/Max-Age=7200/i);
      expect(await redis.ttl(session)).toBeLessThanOrEqual(7200);
      expect(await redis.ttl(session)).toBeGreaterThan(7000);
    });
  });

  describe("the rule of the periods", () => {
    const october = { opens_on: "2026-10-26", closes_on: "2026-10-30" };
    const november = { opens_on: "2026-11-26", closes_on: "2026-11-30" };

    it("tells where a day stands against a period", () => {
      expect(periodState(october, "2026-10-25")).toBe(PeriodState.UPCOMING);
      expect(periodState(october, "2026-10-26")).toBe(PeriodState.OPEN);
      expect(periodState(october, "2026-10-30")).toBe(PeriodState.OPEN);
      expect(periodState(october, "2026-10-31")).toBe(PeriodState.CLOSED);
    });

    it("finds the open period and the next one", () => {
      expect(openPeriodOn([october, november], "2026-11-27")).toEqual(november);
      expect(openPeriodOn([october, november], "2026-11-01")).toBeNull();
      expect(nextPeriodAfter([november, october], "2026-11-01")).toEqual(november);
      expect(nextPeriodAfter([october], "2026-11-01")).toBeNull();
    });

    it("sees whether two periods share a day", () => {
      expect(periodsOverlap(october, { opens_on: "2026-10-30", closes_on: "2026-11-02" })).toBe(true);
      expect(periodsOverlap(october, november)).toBe(false);
    });

    it("writes a period the short way, and across two months", () => {
      expect(describePeriod(october)).toBe("26 to 30 Oct");
      expect(describePeriod({ opens_on: "2026-10-28", closes_on: "2026-11-02" })).toBe("28 Oct to 2 Nov");
      expect(describePeriod({ opens_on: "2026-10-28", closes_on: "2026-10-28" })).toBe("28 Oct");
      expect(shortDate("2026-01-05")).toBe("5 Jan");
    });
  });

  describe("the mails", () => {
    it("mails the sign-in link as a small page and as text, the same link in both", async () => {
      await openPortalToday();
      await post("/link/request", { email: MOM });

      const mail = testOutbox.find((item) => item.to === MOM)!;
      const link = lastLink(MOM)!;
      sessionKeys.add(cacheKey(CacheKey.GUARDIAN_LINK, createHash("sha256").update(linkToken(link)).digest("hex")));

      expect(mail.html).toContain(escapeHtml(link));
      expect(mail.html).toContain("Sign in to Learnspace");
      expect(mail.html).toContain(`${LIMITS.GUARDIAN_SIGN_IN_LINK_TTL_SECONDS / 60} minutes`);
    });

    it("gives the sign-in mail and the notice the letterhead, the button, and the address of the school", () => {
      const code = signInLinkMail({ to: "a@b.c", subject: "s", link: "https://app.test/guardian/sign-in?link=abc", minutes: 30 });
      const notice = noticeMail({ to: "a@b.c", subject: "s", notice: monthlyNotice({ full: "Ana Putri", first: "Ana" }, "KG 2 Sunflower", "2026-12"), link: "https://app.test/guardian/sign-in?link=abc" });

      expect(code.html!).toContain("MILLENNIA WORLD SCHOOL");
      expect(code.html!).toContain("Sign In</a>");
      expect(notice.html!).toContain("MILLENNIA WORLD SCHOOL");
      expect(notice.html!).toContain(`${env.APP_BASE_URL}/brand/millennia-logo-mail.png`);
      expect(notice.html!).toContain("Monthly Report · December 2026");
      expect(notice.html!).toContain("Ana Putri&#39;s report is ready");
      expect(notice.html!).toContain("Dear Parents, the teachers of KG 2 Sunflower have finished the December report for Ana.");
      expect(notice.html!).toContain("Read the Report</a>");
      expect(notice.html!).toContain("You receive this because you are a guardian of Ana Putri.");
      expect(notice.text).toContain("https://app.test/guardian/sign-in?link=abc");
    });

    it("puts nothing from outside into a mail unescaped", () => {
      const mail = noticeMail({ to: "a@b.c", subject: "s", notice: progressNotice({ full: `<script>alert("x")</script> & Co`, first: "Ana" }), link: `https://app.test/guardian/sign-in?a="1"&b=2` });

      expect(mail.html).not.toContain("<script>");
      expect(mail.html).toContain("&lt;script&gt;");
      expect(mail.html).toContain("&amp; Co");
      expect(mail.html).toContain("a=&quot;1&quot;&amp;b=2");
      expect(mail.text).toContain("<script>");
      expect(escapeHtml(`'"<>&`)).toBe("&#39;&quot;&lt;&gt;&amp;");
    });
  });
});
