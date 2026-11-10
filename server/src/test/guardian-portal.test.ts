import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { web } from "../application/web";
import { CacheKey, cacheKey } from "../constants/cache";
import { GUARDIAN_SESSION_COOKIE, GuardianAuthMessage, GuardianPortalMessage } from "../constants/guardian-auth";
import { LIMITS } from "../constants/limits";
import { PortalDay } from "../generated/prisma/client";
import { testOutbox } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { codeMail, escapeHtml, noticeMail } from "../service/guardian-mail";
import type { GuardianPortalResponse } from "../service/guardian-portal-service";
import { GuardianSyncService } from "../service/guardian-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { describeDays, describeSchedule, portalIsOpen, schoolClock } from "../utils/guardian-portal";
import { centralClass, deleteAllTestData, deleteTestClassData, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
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
const ALL_DAYS = Object.values(PortalDay);
const DEFAULT_SETTING = { id: "default", is_open: true, open_minute: 0, close_minute: 1439, days: ALL_DAYS, report_days: null, session_hours: 168 };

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
const lastCode = (to: string) => [...testOutbox].reverse().find((item) => item.to === to)?.text.match(/\b(\d{6})\b/)?.[1];

async function guardianSignIn() {
  await post("/code", { email: MOM });
  const res = await post("/verify", { email: MOM, code: lastCode(MOM) });
  const token = /learnspace_guardian=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[1];
  if (token) sessionKeys.add(cacheKey(CacheKey.GUARDIAN_SESSION, createHash("sha256").update(token).digest("hex")));
  return { res, cookie: `${GUARDIAN_SESSION_COOKIE}=${token}` };
}

// A setting that is closed now: today is left out of the days.
const closedToday = async () => {
  const today = schoolClock(new Date()).day;
  await prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data: { days: ALL_DAYS.filter((day) => day !== today) } });
};
const setting = (data: Record<string, unknown>) => prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data });

const body = (overrides: Record<string, unknown> = {}) => ({ is_open: true, open_time: "06:00", close_time: "21:00", days: ALL_DAYS, report_days: 30, session_hours: 12, ...overrides });
const put = async (overrides: Record<string, unknown> = {}, permissions = MANAGE) => call<GuardianPortalResponse>("PUT", "/api/guardian-portal", await staff(manager, permissions), body(overrides));

const reset = async () => {
  await prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data: { ...DEFAULT_SETTING, updated_by_id: null } });
  await prismaClient.guardianPortalChange.deleteMany({ where: { actor: { central_person_id: { in: [manager.sub, reader.sub] } } } });
  await clearRedisKeys(cacheKey(CacheKey.GUARDIAN_CODE, TEST_RUN_ID));
  await clearRedisKeys(cacheKey(CacheKey.GUARDIAN_COOLDOWN, TEST_RUN_ID));
  if (sessionKeys.size > 0) await redis.del(...sessionKeys);
  sessionKeys.clear();
};

describe("when families can open the portal", () => {
  beforeAll(async () => {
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
    it("starts as the portal has always been, open all day every day, with no limit on reading", async () => {
      const res = await call<GuardianPortalResponse>("GET", "/api/guardian-portal", await staff(reader, READ));

      expect(res.body.data).toMatchObject({ is_open: true, open_time: "00:00", close_time: "23:59", days: ALL_DAYS, report_days: null, session_hours: 168, updated_by: null });
    });

    it("is read with the right to read it, and changed only with the right to manage it", async () => {
      expect((await call("GET", "/api/guardian-portal", await staff(plain, [Permission.USE]))).status).toBe(403);
      expect((await call("GET", "/api/guardian-portal")).status).toBe(401);
      expect((await put({}, READ)).status).toBe(403);
      expect(await prismaClient.guardianPortalSetting.findUniqueOrThrow({ where: { id: "default" } })).toMatchObject({ open_minute: 0, report_days: null });
    });

    it("saves what was sent, says who changed it, and keeps the change as it was and as it became", async () => {
      const res = await put({ days: [PortalDay.MONDAY, PortalDay.SATURDAY], report_days: 30 });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ open_time: "06:00", close_time: "21:00", days: [PortalDay.MONDAY, PortalDay.SATURDAY], report_days: 30, session_hours: 12, updated_by: manager.email });
      expect((await call<GuardianPortalResponse>("GET", "/api/guardian-portal", await staff(reader, READ))).body.data).toMatchObject({ session_hours: 12, updated_by: manager.email });
      const change = await prismaClient.guardianPortalChange.findFirstOrThrow({ where: { actor: { central_person_id: manager.sub } } });
      expect(change.before).toMatchObject({ session_hours: 168, report_days: null });
      expect(change.after).toMatchObject({ session_hours: 12, report_days: 30, open_minute: 360, close_minute: 1260 });
    });

    it("refuses what cannot work", async () => {
      const refused = async (overrides: Record<string, unknown>) => (await put(overrides)).status;

      expect(await refused({ open_time: "21:00", close_time: "06:00" })).toBe(400);
      expect(await refused({ open_time: "6:00" })).toBe(400);
      expect(await refused({ days: [] })).toBe(400);
      expect(await refused({ days: [PortalDay.MONDAY, PortalDay.MONDAY] })).toBe(400);
      expect(await refused({ days: ["FUNDAY"] })).toBe(400);
      expect(await refused({ session_hours: 0 })).toBe(400);
      expect(await refused({ session_hours: LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MAX + 1 })).toBe(400);
      expect(await refused({ report_days: 0 })).toBe(400);
      expect(await refused({ report_days: LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MAX + 1 })).toBe(400);
      expect(await refused({ extra: true })).toBe(400);
      expect((await put({ close_time: "05:00" })).body.errors).toBe(GuardianPortalMessage.TIME_ORDER);
      expect((await put({ days: [] })).body.errors).toBe(GuardianPortalMessage.DAYS_REQUIRED);
      expect(await prismaClient.guardianPortalChange.count({ where: { actor: { central_person_id: manager.sub } } })).toBe(0);
    });

    it("allows reading with no limit and the longest session", async () => {
      expect((await put({ report_days: null, session_hours: LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MAX })).status).toBe(200);
    });
  });

  describe("the hours", () => {
    it("says to anyone, signed in or not, whether the portal is open", async () => {
      const open = await call<{ open: boolean; message: string | null }>("GET", "/api/guardian-auth/portal-status");
      expect(open.body.data).toEqual({ open: true, message: null });

      await setting({ is_open: false });
      const closed = await call<{ open: boolean; message: string | null }>("GET", "/api/guardian-auth/portal-status");
      expect(closed.body.data).toEqual({ open: false, message: `${GuardianAuthMessage.PORTAL_CLOSED}. Please try again later.` });
    });

    it("names the hours when it is closed by the clock", async () => {
      await closedToday();

      const res = await call<{ open: boolean; message: string | null }>("GET", "/api/guardian-auth/portal-status");

      expect(res.body.data!.open).toBe(false);
      expect(res.body.data!.message).toContain("It opens");
      expect(res.body.data!.message).toContain("00:00 to 23:59");
    });

    it("sends no code and checks none while the portal is closed", async () => {
      await setting({ is_open: false });

      const asked = await post("/code", { email: MOM });
      const tried = await post("/verify", { email: MOM, code: "123456" });

      expect(asked.status).toBe(403);
      expect(tried.status).toBe(403);
      expect(((await asked.json()) as { errors: string }).errors).toContain(GuardianAuthMessage.PORTAL_CLOSED);
      expect(testOutbox.filter((item) => item.to === MOM)).toHaveLength(0);
    });

    it("refuses a guardian who is signed in while it is closed, keeps the session, and lets them in when it opens", async () => {
      const { cookie } = await guardianSignIn();
      expect((await web.request("/api/guardian-auth/me", { headers: { cookie } })).status).toBe(200);

      await closedToday();
      const closed = await web.request("/api/guardian/reports", { headers: { cookie } });
      expect(closed.status).toBe(403);
      expect(await redis.exists([...sessionKeys][0]!)).toBe(1);

      await setting({ days: ALL_DAYS });
      expect((await web.request("/api/guardian/reports", { headers: { cookie } })).status).toBe(200);
    });

    it("makes the session as long as the setting says", async () => {
      await setting({ session_hours: 2 });

      const { res } = await guardianSignIn();

      expect(res.headers.get("set-cookie")).toMatch(/Max-Age=7200/i);
      expect(await redis.ttl([...sessionKeys][0]!)).toBeLessThanOrEqual(7200);
      expect(await redis.ttl([...sessionKeys][0]!)).toBeGreaterThan(7000);
    });
  });

  describe("the rule of the hours", () => {
    const rule = { is_open: true, open_minute: 6 * 60, close_minute: 21 * 60, days: [PortalDay.MONDAY, PortalDay.TUESDAY, PortalDay.WEDNESDAY, PortalDay.THURSDAY, PortalDay.FRIDAY, PortalDay.SATURDAY] };
    // 12 Nov 2026 is a Thursday; school time is UTC+7.
    const at = (isoUtc: string) => new Date(isoUtc);

    it("is open on a named day from the opening minute to the end of the closing minute", () => {
      expect(portalIsOpen(rule, at("2026-11-12T00:00:00Z"))).toBe(true);
      expect(portalIsOpen(rule, at("2026-11-11T22:59:00Z"))).toBe(false);
      expect(portalIsOpen(rule, at("2026-11-11T23:00:00Z"))).toBe(true);
      expect(portalIsOpen(rule, at("2026-11-12T14:00:59Z"))).toBe(true);
      expect(portalIsOpen(rule, at("2026-11-12T14:01:00Z"))).toBe(false);
    });

    it("is closed on a day it does not name, and when it is switched off", () => {
      expect(portalIsOpen(rule, at("2026-11-15T03:00:00Z"))).toBe(false);
      expect(portalIsOpen({ ...rule, is_open: false }, at("2026-11-12T03:00:00Z"))).toBe(false);
    });

    it("counts the day by school time, not by the clock of the server", () => {
      expect(schoolClock(at("2026-11-12T20:00:00Z"))).toEqual({ day: PortalDay.FRIDAY, minute: 3 * 60 });
    });

    it("describes the hours in words", () => {
      expect(describeDays(rule.days)).toBe("Monday to Saturday");
      expect(describeDays([PortalDay.MONDAY, PortalDay.WEDNESDAY, PortalDay.FRIDAY])).toBe("Monday, Wednesday and Friday");
      expect(describeDays([PortalDay.SUNDAY])).toBe("Sunday");
      expect(describeDays(ALL_DAYS)).toBe("every day");
      expect(describeSchedule(rule)).toBe("Monday to Saturday, 06:00 to 21:00");
    });
  });

  describe("the mails", () => {
    it("mails the code as a small page and as text, the same code in both", async () => {
      await post("/code", { email: MOM });

      const mail = testOutbox.find((item) => item.to === MOM)!;
      const code = lastCode(MOM)!;

      expect(mail.text).toContain(code);
      expect(mail.html).toContain(code);
      expect(mail.html).toContain("Your sign-in code");
      expect(mail.html).toContain(`${LIMITS.GUARDIAN_CODE_TTL_SECONDS / 60} minutes`);
    });

    it("has no band of colour at the top of the code mail, and a coloured button only in the notice", () => {
      const code = codeMail({ to: "a@b.c", subject: "s", code: "123456", minutes: 10 });
      const notice = noticeMail({ to: "a@b.c", subject: "s", studentName: "Ana", signInUrl: "https://app.test/guardian/sign-in" });

      expect(code.html!).not.toContain("background:#7e1518");
      expect(notice.html!.match(/background:#7e1518/g)).toHaveLength(1);
      expect(notice.html!).toContain("Sign In</a>");
    });

    it("puts nothing from outside into a mail unescaped", () => {
      const mail = noticeMail({ to: "a@b.c", subject: "s", studentName: `<script>alert("x")</script> & Co`, signInUrl: `https://app.test/guardian/sign-in?a="1"&b=2` });

      expect(mail.html).not.toContain("<script>");
      expect(mail.html).toContain("&lt;script&gt;");
      expect(mail.html).toContain("&amp; Co");
      expect(mail.html).toContain("a=&quot;1&quot;&amp;b=2");
      expect(mail.text).toContain("<script>");
      expect(escapeHtml(`'"<>&`)).toBe("&#39;&quot;&lt;&gt;&amp;");
    });
  });
});
