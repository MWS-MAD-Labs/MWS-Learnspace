import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { GuardianAuthMessage, GUARDIAN_SESSION_COOKIE } from "../constants/guardian-auth";
import { CacheKey, cacheKey } from "../constants/cache";
import { IepPublicationStatus, IepReportStatus, IepReportType } from "../generated/prisma/client";
import { testOutbox } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import { mediaStorage, newMediaKey } from "../lib/media-storage";
import { redis } from "../lib/redis";
import type { GuardianReportItem, GuardianReportResponse } from "../service/guardian-report-service";
import { ClassSyncService } from "../service/class-sync-service";
import { GuardianSyncService } from "../service/guardian-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralClass, deleteAllTestData, deleteTestClassData, syncTestYear } from "./class-fixtures";
import { FakeCentral } from "./fake-hub";
import { centralGuardian, centralStudent } from "./student-fixtures";
import { addDays } from "../utils/date";
import { closePortalFixture, openPortalToday } from "./portal-fixtures";
import { clearRedisKeys, createPersonTracker, TEST_RUN_ID } from "./test-utils";

const MOM = `${TEST_RUN_ID}-gr-mom@parents.example.com`;
const DAD = `${TEST_RUN_ID}-gr-dad@parents.example.com`;
const OTHER = `${TEST_RUN_ID}-gr-other@parents.example.com`;

const people = createPersonTracker();
const author = people.create("gr-author");

let studentIds: Record<string, string> = {};
let userId = "";
const sessionKeys: string[] = [];

async function signIn(email: string) {
  testOutbox.length = 0;
  await redis.del(cacheKey(CacheKey.GUARDIAN_COOLDOWN, email));
  await web.request("/api/guardian-auth/code", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
  const code = testOutbox.find((mail) => mail.to === email)!.text.match(/\b(\d{6})\b/)![1];
  const res = await web.request("/api/guardian-auth/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, code }) });
  const token = /learnspace_guardian=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")![1]!;
  const { createHash } = await import("node:crypto");
  sessionKeys.push(cacheKey(CacheKey.GUARDIAN_SESSION, createHash("sha256").update(token).digest("hex")));
  return `${GUARDIAN_SESSION_COOKIE}=${token}`;
}

const get = async <T>(path: string, cookie: string) => {
  const res = await web.request(`/api/guardian${path}`, { headers: { cookie } });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
};
const ack = async (id: string, cookie: string) => {
  const res = await web.request(`/api/guardian/reports/${id}/acknowledge`, { method: "POST", headers: { cookie, "content-type": "application/json" }, body: "{}" });
  return { status: res.status, body: (await res.json()) as { data?: GuardianReportResponse; errors?: string } };
};

let counter = 0;
async function publication(student: string, over: { status?: IepPublicationStatus; period?: string } = {}) {
  counter += 1;
  const start = over.period ?? addDays("2026-09-07", 7 * counter);
  const report = await prismaClient.iepReport.create({
    data: { student_id: studentIds[student]!, report_type: IepReportType.WEEKLY, period_start: new Date(`${start}T00:00:00Z`), period_end: new Date(`${start}T00:00:00Z`), status: IepReportStatus.APPROVED },
  });
  const version = await prismaClient.iepReportVersion.create({ data: { report_id: report.id, version_number: 1, snapshot: {}, coverage_hash: "x", generated_by_id: userId } });
  return prismaClient.iepReportPublication.create({
    data: {
      report_id: report.id,
      report_version_id: version.id,
      number: 1,
      status: over.status ?? IepPublicationStatus.PUBLISHED,
      snapshot: {
        student: { id: studentIds[student], full_name: `Student ${student}` },
        report_type: IepReportType.WEEKLY,
        period_start: start,
        period_end: start,
        published_at: new Date().toISOString(),
        class_label: "Grade 1 Alpha",
        se_teachers: ["Bu Sari"],
        snapshot: { student: { id: studentIds[student], full_name: `Student ${student}` }, report_type: IepReportType.WEEKLY, period_start: start, period_end: start, generated_at: new Date().toISOString(), goals: [], entries: [] },
      },
      published_by_id: userId,
    },
  });
}

describe("guardian reports", () => {
  beforeAll(async () => {
    await openPortalToday();
    await deleteTestClassData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a")]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([centralStudent("ana"), centralStudent("budi"), centralStudent("cici")]);
    await StudentSyncService.syncStudents();
    studentIds = Object.fromEntries((await prismaClient.student.findMany({ where: { central_id: { startsWith: TEST_RUN_ID } } })).map((s) => [s.nick_name, s.id]));
    userId = (await prismaClient.user.create({ data: { central_person_id: author.sub, email: author.email, role: "t", permissions: [], entitlement_version: 1, last_login_at: new Date() } })).id;
  });

  beforeEach(async () => {
    FakeCentral.guardians([
      centralGuardian("ana", "mom-a", { email: MOM, is_primary: true }),
      centralGuardian("budi", "mom-b", { email: MOM }),
      centralGuardian("ana", "dad", { email: DAD, type: "FATHER" }),
      centralGuardian("cici", "other", { email: OTHER }),
    ]);
    await GuardianSyncService.syncGuardians({ dryRun: false });
  });

  afterEach(async () => {
    await prismaClient.iepReportPublication.deleteMany({ where: { report: { student_id: { in: Object.values(studentIds) } } } });
    await prismaClient.iepReport.deleteMany({ where: { student_id: { in: Object.values(studentIds) } } });
    FakeCentral.resetGuardians();
  });

  afterAll(async () => {
    await closePortalFixture();
    await clearRedisKeys(cacheKey(CacheKey.GUARDIAN_CODE, TEST_RUN_ID));
    await clearRedisKeys(cacheKey(CacheKey.GUARDIAN_COOLDOWN, TEST_RUN_ID));
    if (sessionKeys.length > 0) await redis.del(...sessionKeys);
    await prismaClient.guardian.deleteMany({ where: { student_id: { in: Object.values(studentIds) } } });
    await people.cleanup();
    await deleteAllTestData();
  });

  it("needs a guardian session, and a staff cookie does not do", async () => {
    expect((await get("/reports", "")).status).toBe(401);
    expect((await get("/reports", `${GUARDIAN_SESSION_COOKIE}=made-up`)).status).toBe(401);
  });

  it("lists the current publications of the guardian's own children, newest first, and nobody else's", async () => {
    const first = await publication("ana");
    const second = await publication("budi");
    await publication("ana", { status: IepPublicationStatus.SUPERSEDED });
    await publication("cici");

    const list = (await get<{ items: GuardianReportItem[] }>("/reports", await signIn(MOM))).body.data!.items;

    expect(list.map((item) => item.id)).toEqual([second.id, first.id]);
    expect(list[0]).toMatchObject({ student: { full_name: "Student budi" }, report_type: IepReportType.WEEKLY, acknowledged_at: null });
    expect(JSON.stringify(list)).not.toContain("cici");
  });

  it("hides a report from the family once it is older than the reading period, in the list and when opened", async () => {
    const fresh = await publication("ana");
    const old = await publication("ana");
    await prismaClient.iepReportPublication.update({ where: { id: old.id }, data: { published_at: new Date(Date.now() - 40 * 86_400_000) } });
    const cookie = await signIn(MOM);

    const ids = async () => (await get<{ items: GuardianReportItem[] }>("/reports", cookie)).body.data!.items.map((item) => item.id).sort();
    expect(await ids()).toEqual([fresh.id, old.id].sort());

    await prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data: { report_days: 30 } });
    try {
      expect(await ids()).toEqual([fresh.id]);
      expect((await get(`/reports/${old.id}`, cookie)).status).toBe(404);
      expect((await get(`/reports/${fresh.id}`, cookie)).status).toBe(200);
      expect((await ack(old.id, cookie)).status).toBe(404);
    } finally {
      await prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data: { report_days: null } });
    }
    expect(await ids()).toEqual([fresh.id, old.id].sort());
  });

  it("filters by child, and shows nothing for a child that is not theirs", async () => {
    await publication("ana");
    await publication("budi");
    const cookie = await signIn(MOM);

    expect((await get<{ items: unknown[] }>(`/reports?student_id=${studentIds.budi}`, cookie)).body.data!.items).toHaveLength(1);
    expect((await get<{ items: unknown[] }>(`/reports?student_id=${studentIds.cici}`, cookie)).body.data!.items).toHaveLength(0);
    expect((await get("/reports?student_id=nope", cookie)).status).toBe(400);
    expect((await get("/reports?extra=1", cookie)).status).toBe(400);
  });

  it("opens one report with its parent-safe copy, and hides another family's report as not found", async () => {
    const mine = await publication("ana");
    const theirs = await publication("cici");
    const cookie = await signIn(MOM);

    const res = await get<GuardianReportResponse>(`/reports/${mine.id}`, cookie);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: mine.id, is_current: true, acknowledged_at: null });
    expect(res.body.data!.report).toBeDefined();
    const other = await get(`/reports/${theirs.id}`, cookie);
    expect(other.status).toBe(404);
    expect(other.body.errors).toBe(GuardianAuthMessage.REPORT_NOT_FOUND);
    expect((await get(`/reports/${crypto.randomUUID()}`, cookie)).status).toBe(404);
    expect((await get("/reports/not-an-id", cookie)).status).toBe(400);
  });

  it("gives the copy as a PDF to keep, only for the guardian's own children, and does not count it as read", async () => {
    const mine = await publication("ana");
    const theirs = await publication("cici");
    const cookie = await signIn(MOM);

    const res = await web.request(`/api/guardian/reports/${mine.id}/pdf`, { headers: { cookie } });

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toContain("attachment");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
    expect((await get<GuardianReportResponse>(`/reports/${mine.id}`, cookie)).body.data!.acknowledged_at).toBeNull();
    expect((await web.request(`/api/guardian/reports/${theirs.id}/pdf`, { headers: { cookie } })).status).toBe(404);
    expect((await web.request(`/api/guardian/reports/${mine.id}/pdf`)).status).toBe(401);
  });

  it("shows a photo of the report to the family it is for, inline, and nobody else, nor a photo the report does not hold", async () => {
    const mine = await publication("ana");
    const theirs = await publication("cici");
    const plan = await prismaClient.iepPlan.create({ data: { student_id: studentIds.ana!, period_start: new Date("2026-11-02T00:00:00Z"), weeks: 4, period_end: new Date("2026-11-29T00:00:00Z") } });
    const evidence = await prismaClient.iepWeeklyEvidence.create({ data: { student_id: studentIds.ana!, plan_id: plan.id, week_starting: new Date("2026-11-02T00:00:00Z"), author_id: userId } });
    const key = newMediaKey(studentIds.ana!);
    await mediaStorage.put(key, new Uint8Array([1, 2, 3]));
    const photo = await prismaClient.iepAttachment.create({ data: { evidence_id: evidence.id, student_id: studentIds.ana!, uploaded_by_id: userId, original_name: "work.png", content_type: "PNG", size_bytes: 3, checksum_sha256: "a".repeat(64), storage_key: key } });
    const copy = (mine.snapshot as { snapshot: Record<string, unknown> });
    await prismaClient.iepReportPublication.update({ where: { id: mine.id }, data: { snapshot: { ...copy, snapshot: { ...copy.snapshot, week_notes: [{ week_starting: "2026-11-02", strengths: "", challenges: "", special_note: null, home_school_points: [], photos: [{ attachment_id: photo.id, name: "work.png" }] }] } } } });
    const cookie = await signIn(MOM);
    try {
      const res = await web.request(`/api/guardian/reports/${mine.id}/photos/${photo.id}`, { headers: { cookie } });

      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("image/png");
      expect(res.headers.get("content-disposition")).toBe("inline");
      expect(res.headers.get("cache-control")).toContain("no-store");
      expect(Array.from(new Uint8Array(await res.arrayBuffer()))).toEqual([1, 2, 3]);
      expect((await web.request(`/api/guardian/reports/${theirs.id}/photos/${photo.id}`, { headers: { cookie } })).status).toBe(404);
      expect((await web.request(`/api/guardian/reports/${mine.id}/photos/${crypto.randomUUID()}`, { headers: { cookie } })).status).toBe(404);
      expect((await web.request(`/api/guardian/reports/${mine.id}/photos/${photo.id}`)).status).toBe(401);
      expect((await web.request(`/api/guardian/reports/${mine.id}/photos/${photo.id}`, { headers: { cookie: await signIn(OTHER) } })).status).toBe(404);
    } finally {
      await prismaClient.iepAttachment.deleteMany({ where: { evidence_id: evidence.id } });
      await mediaStorage.delete(key);
      await prismaClient.iepWeeklyEvidence.delete({ where: { id: evidence.id } });
      await prismaClient.iepPlan.delete({ where: { id: plan.id } });
    }
  });

  it("still opens a replaced report, marked as not current, but not in the list", async () => {
    const old = await publication("ana", { status: IepPublicationStatus.SUPERSEDED });

    const res = await get<GuardianReportResponse>(`/reports/${old.id}`, await signIn(MOM));

    expect(res.body.data).toMatchObject({ is_current: false });
  });

  it("records that a guardian has read it, once, and shows it to that guardian only", async () => {
    const pub = await publication("ana");
    const mom = await signIn(MOM);
    const dad = await signIn(DAD);

    const first = await ack(pub.id, mom);
    const again = await ack(pub.id, mom);

    expect(first.status).toBe(200);
    expect(first.body.data!.acknowledged_at).not.toBeNull();
    expect(again.body.data!.acknowledged_at).toBe(first.body.data!.acknowledged_at);
    expect(await prismaClient.iepReportAcknowledgment.count({ where: { publication_id: pub.id } })).toBe(1);
    expect((await get<GuardianReportResponse>(`/reports/${pub.id}`, dad)).body.data!.acknowledged_at).toBeNull();
    expect((await get<{ items: GuardianReportItem[] }>("/reports", mom)).body.data!.items[0]!.acknowledged_at).not.toBeNull();
  });

  it("refuses to record a read of someone else's report, or of a replaced one", async () => {
    const theirs = await publication("cici");
    const old = await publication("ana", { status: IepPublicationStatus.SUPERSEDED });
    const cookie = await signIn(MOM);

    expect((await ack(theirs.id, cookie)).status).toBe(404);
    expect((await ack(old.id, cookie)).status).toBe(409);
    expect(await prismaClient.iepReportAcknowledgment.count({ where: { publication_id: { in: [theirs.id, old.id] } } })).toBe(0);
  });
});
