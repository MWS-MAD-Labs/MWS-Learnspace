import { seedHomeroom, seedLevels, seedObjectives, seedPhoto, approveNarrative } from "./narrative-seed";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import sharp from "sharp";
import { web } from "../application/web";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { CacheKey, cacheKey } from "../constants/cache";
import { ClassReportDeliveryState, ClassReportStatus } from "../constants/class-report";
import { GUARDIAN_SESSION_COOKIE } from "../constants/guardian-auth";
import { TeacherRole } from "../generated/prisma/client";
import { testOutbox } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import { env } from "../lib/env";
import { redis } from "../lib/redis";
import type { ClassReportPublicationResponse, ClassReportResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassReportDeliveryService } from "../service/class-report-delivery-service";
import { ClassSyncService } from "../service/class-sync-service";
import { GuardianSyncService } from "../service/guardian-sync-service";
import type { GuardianClassReportItem, GuardianClassReportResponse } from "../service/guardian-class-report-service";
import { StudentSyncService } from "../service/student-sync-service";
import { addDays, todayIn } from "../utils/date";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { closePortalFixture, openPortalToday } from "./portal-fixtures";
import { centralGuardian, centralStudent, findTestStudents } from "./student-fixtures";
import { clearRedisKeys, createPersonTracker, TEST_RUN_ID, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("dlv-homeroom");
const mathTeacher = people.create("dlv-math");
const coordinator = people.create("dlv-coordinator");
const principal = people.create("dlv-principal");
const MOM = `${TEST_RUN_ID}-dlv-mom@parents.example.com`;
const OTHER = `${TEST_RUN_ID}-dlv-other@parents.example.com`;
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const COORDINATOR = [Permission.STUDENTS_READ_ALL, Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];
const PRINCIPAL = [Permission.STUDENTS_READ_ALL, Permission.REPORT_READ, Permission.REPORT_APPROVE, Permission.SCOPE_ORGANIZATION];
const TODAY = todayIn(SCHOOL_TIME_ZONE);
const sessionKeys: string[] = [];

async function call<T>(method: "GET" | "PUT" | "POST", url: string, cookie: string, body?: unknown) {
  const res = await web.request(url, { method, headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const signIn = (person: TestPerson, permissions: Permission[] = WRITER) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};

async function guardianSignIn(email: string) {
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

const guardianGet = async <T>(path: string, cookie: string) => {
  const res = await web.request(`/api/guardian${path}`, { headers: { cookie } });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
};

let classId = "";
let mathId = "";
let objectives: string[] = [];
let ana = "";
let budi = "";
const base = (month: string) => `/api/classes/${classId}/monthly-reports/${month}`;
const report = async (month: string, person = homeroom, permissions: Permission[] = WRITER) => (await call<ClassReportResponse>("GET", base(month), await signIn(person, permissions))).body.data!;
const decide = async (month: string, stage: "coordinator" | "director", command: "APPROVE" | "REQUEST_REVISION", comment = "") => {
  const person = stage === "coordinator" ? coordinator : principal;
  const permissions = stage === "coordinator" ? COORDINATOR : PRINCIPAL;
  const current = await report(month, person, permissions);
  return call<ClassReportResponse>("POST", `${base(month)}/${stage}-decision`, await signIn(person, permissions), { command, comment, expected_version: current.version });
};

// A month written for both students, sent, and approved by the coordinator; the principal's approval is left to the test.
async function sentMonth(month: string, photographed: readonly string[] = [ana, budi]) {
  const created = await report(month);
  void created;
  objectives = await seedObjectives(classId, mathId, ["One", "Two"], month);
  await approveNarrative(classId, month);
  for (const student of [ana, budi]) {
    await seedLevels(classId, month, student, mathId, { [objectives[0]!]: 3, [objectives[1]!]: 2 });
    await seedHomeroom(classId, month, student, { highlights: "Highlights", areas_of_growth: "a", goals_next_month: "g", classroom_support: "c", parental_support: "p", closing: "Well done" });
    if (photographed.includes(student)) await seedPhoto(classId, month, student);
  }
  const ready = await report(month);
  await call("POST", `${base(month)}/submit`, await signIn(homeroom), { expected_version: ready.version });
  expect((await decide(month, "coordinator", "APPROVE")).status).toBe(200);
}

const approvedMonth = async (month: string, photographed?: readonly string[]) => {
  await sentMonth(month, photographed);
  const res = await decide(month, "director", "APPROVE");
  expect(res.status).toBe(200);
  return res.body.data!;
};

const monthEndOf = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);

describe("the delivery of the monthly report of a class to the guardians", () => {
  beforeAll(async () => {
    await openPortalToday();
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "dlv-homeroom", homeroom.sub) }),
      centralAssignment("1a", { subject: testSubject("Math"), workforce_member: memberFor(mathTeacher.email, "dlv-math", mathTeacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    classId = (await findTestClasses()).find((row) => row.name === "Class 1a")!.id;
    FakeCentral.students([centralStudent("ana", { current_class_id: centralId("1a"), full_name: "Ana Lestari" }), centralStudent("budi", { current_class_id: centralId("1a"), full_name: "Budi Santoso" })]);
    await StudentSyncService.syncStudents();
    const students = await findTestStudents();
    ana = students.find((row) => row.full_name === "Ana Lestari")!.id;
    budi = students.find((row) => row.full_name === "Budi Santoso")!.id;
    FakeCentral.guardians([centralGuardian("ana", "dlv-mom", { email: MOM, is_primary: true }), centralGuardian("budi", "dlv-other", { email: OTHER, is_primary: true })]);
    await GuardianSyncService.syncGuardians({ dryRun: false });
    const first = await report("2026-11");
    mathId = first.subjects[0]!.subject.id;
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await closePortalFixture();
    await clearRedisKeys(cacheKey(CacheKey.GUARDIAN_CODE, TEST_RUN_ID));
    await clearRedisKeys(cacheKey(CacheKey.GUARDIAN_COOLDOWN, TEST_RUN_ID));
    if (sessionKeys.length > 0) await redis.del(...sessionKeys);
    FakeCentral.resetGuardians();
    await people.cleanup();
  });

  it("is scheduled when the principal approves, for the last day of the month or the day of approval when that is later, and cleared when sent back", async () => {
    await sentMonth("2026-11");
    const sentBack = await decide("2026-11", "director", "REQUEST_REVISION", "Once more.");
    expect(sentBack.body.data).toMatchObject({ status: ClassReportStatus.REVISION_REQUESTED, delivery: null });
    expect((await prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, month: new Date("2026-11-01T00:00:00Z") } })).delivery_state).toBeNull();

    const ready = await report("2026-11");
    await call("POST", `${base("2026-11")}/submit`, await signIn(homeroom), { expected_version: ready.version });
    await decide("2026-11", "coordinator", "APPROVE");
    const approved = (await decide("2026-11", "director", "APPROVE")).body.data!;

    const end = monthEndOf("2026-11");
    expect(approved.delivery).toMatchObject({ state: ClassReportDeliveryState.SCHEDULED, send_on: end > TODAY ? end : TODAY, sent_at: null, guardian_count: 2, acknowledged_count: 0, can_send: false });
    // The homeroom teacher and the coordinator may send it now, no one else.
    expect((await report("2026-11")).delivery!.can_send).toBe(true);
    expect((await report("2026-11", coordinator, COORDINATOR)).delivery!.can_send).toBe(true);
    expect((await report("2026-11", mathTeacher)).delivery!.can_send).toBe(false);
  });

  it("is sent now only by the homeroom teacher or the coordinator, to the guardians of every student, with a notice mailed to each", async () => {
    const approved = await report("2026-11");
    const put = async (person: TestPerson, permissions: Permission[], version: number) => call<ClassReportResponse>("PUT", `${base("2026-11")}/delivery`, await signIn(person, permissions), { action: "SEND_NOW", expected_version: version });
    expect((await put(mathTeacher, WRITER, approved.version)).status).toBe(403);
    expect((await put(principal, PRINCIPAL, approved.version)).status).toBe(403);
    expect((await put(homeroom, WRITER, approved.version - 1)).status).toBe(409);
    testOutbox.length = 0;

    const sent = await put(homeroom, WRITER, approved.version);

    expect(sent.status).toBe(200);
    expect(sent.body.data!.delivery).toMatchObject({ state: ClassReportDeliveryState.SENT, guardian_count: 2, acknowledged_count: 0, notice_waiting: expect.any(Number), can_send: false });
    expect(sent.body.data!.delivery!.sent_at).not.toBeNull();
    expect(testOutbox.map((mail) => mail.to).sort()).toEqual([MOM, OTHER].sort());
    expect(await prismaClient.classReportPublication.count({ where: { report: { class_id: classId } } })).toBe(2);
    expect((await put(homeroom, WRITER, approved.version)).status).toBe(409);
  });

  it("shows the staff the guardians of a student, whether each got the notice, and whether each has read", async () => {
    const res = await call<{ items: ClassReportPublicationResponse[] }>("GET", `${base("2026-11")}/students/${ana}/publications`, await signIn(homeroom));

    expect(res.status).toBe(200);
    expect(res.body.data!.items).toHaveLength(1);
    expect(res.body.data!.items[0]).toMatchObject({ number: 1, status: "PUBLISHED" });
    expect(res.body.data!.items[0]!.guardians.map((guardian) => [guardian.notice?.state, guardian.acknowledged_at])).toEqual([["SENT", null]]);
    expect((await call("GET", `${base("2026-11")}/students/${ana}/publications`, await signIn(people.create("dlv-outsider")))).status).toBe(403);
  });

  it("gives each guardian the copy of their own child, kept as it was, and lets them say they read it", async () => {
    const cookie = await guardianSignIn(MOM);
    const list = await guardianGet<{ items: GuardianClassReportItem[] }>("/monthly-reports", cookie);

    expect(list.status).toBe(200);
    expect(list.body.data!.items.map((item) => [item.student.full_name, item.month, item.class_name, item.acknowledged_at])).toEqual([["Ana Lestari", "2026-11", "Class 1a", null]]);
    const id = list.body.data!.items[0]!.id;
    // What was written after the report was shared does not reach the copy.
    await prismaClient.studentReport.updateMany({ where: { student_id: ana }, data: { areas_of_growth: "Changed afterwards." } });
    const opened = await guardianGet<GuardianClassReportResponse>(`/monthly-reports/${id}`, cookie);
    expect(opened.body.data).toMatchObject({ is_current: true, report: { areas_of_growth: "a", student: { full_name: "Ana Lestari" } } });

    const pdf = await web.request(`/api/guardian/monthly-reports/${id}/pdf`, { headers: { cookie } });
    expect(new TextDecoder().decode((await pdf.arrayBuffer()).slice(0, 5))).toBe("%PDF-");
    expect((await guardianGet<GuardianClassReportResponse>(`/monthly-reports/${id}`, cookie)).body.data!.acknowledged_at).toBeNull();

    const read = await web.request(`/api/guardian/monthly-reports/${id}/acknowledge`, { method: "POST", headers: { cookie, "content-type": "application/json" }, body: "{}" });
    expect(((await read.json()) as { data: GuardianClassReportResponse }).data.acknowledged_at).not.toBeNull();
    expect((await report("2026-11")).delivery!.acknowledged_count).toBe(1);
  });

  it("does not show a guardian the report of a child who is not theirs", async () => {
    const mom = await guardianSignIn(MOM);
    const other = await guardianSignIn(OTHER);
    const budiCopy = (await guardianGet<{ items: GuardianClassReportItem[] }>("/monthly-reports", other)).body.data!.items[0]!;

    expect(budiCopy.student.full_name).toBe("Budi Santoso");
    expect((await guardianGet(`/monthly-reports/${budiCopy.id}`, mom)).status).toBe(404);
    expect((await guardianGet(`/monthly-reports/${budiCopy.id}/pdf`, mom)).status).toBe(404);
    expect((await guardianGet("/monthly-reports", "")).status).toBe(401);
  });

  it("goes on the day it was scheduled, not before, and not twice", async () => {
    const approved = await approvedMonth("2026-10");
    expect(approved.delivery!.state).toBe(ClassReportDeliveryState.SCHEDULED);
    const sendOn = approved.delivery!.send_on!;

    expect(await ClassReportDeliveryService.run(addDays(sendOn, -1))).toBe(0);
    expect(await ClassReportDeliveryService.run(sendOn)).toBe(1);
    expect(await ClassReportDeliveryService.run(sendOn)).toBe(0);
    expect((await report("2026-10")).delivery).toMatchObject({ state: ClassReportDeliveryState.SENT });
  });

  it("waits in a Final Check until every student has a highlight photo, which may still be added after approval, and then goes", async () => {
    const approved = await approvedMonth("2026-07", [ana]);
    const sendOn = approved.delivery!.send_on!;
    const sendNow = async (version: number) => call<ClassReportResponse>("PUT", `${base("2026-07")}/delivery`, await signIn(homeroom), { action: "SEND_NOW", expected_version: version });
    const short = await sendNow(approved.version);
    expect(short.status).toBe(409);
    expect(short.body.errors).toBe("Every student needs at least one highlight photo before the report is sent");
    // The day comes, and it is held, still scheduled, not failed.
    expect(await ClassReportDeliveryService.run(sendOn)).toBe(0);
    expect((await report("2026-07")).delivery).toMatchObject({ state: ClassReportDeliveryState.SCHEDULED });

    const photo = async () => {
      const form = new FormData();
      form.set("file", new File([(await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#c87" } }).jpeg().toBuffer()) as BlobPart], "budi.jpg", { type: "image/jpeg" }));
      return (await web.request(`${base("2026-07")}/students/${budi}/photos`, { method: "POST", headers: { cookie: await signIn(homeroom), origin: env.APP_BASE_URL }, body: form })).status;
    };
    expect(await photo()).toBe(201);
    expect(await ClassReportDeliveryService.run(sendOn)).toBe(1);
    expect((await report("2026-07")).delivery).toMatchObject({ state: ClassReportDeliveryState.SENT });
    // Once sent, the photos are as the guardians got them.
    expect(await photo()).toBe(409);
  });

  it("is marked failed with why when no guardian can read it, and is sent by hand once there is one", async () => {
    await prismaClient.guardian.updateMany({ where: { student_id: { in: [ana, budi] } }, data: { is_active: false } });
    const approved = await approvedMonth("2026-09");

    expect(await ClassReportDeliveryService.run(approved.delivery!.send_on!)).toBe(0);

    const failed = await report("2026-09");
    expect(failed.delivery).toMatchObject({ state: ClassReportDeliveryState.FAILED, can_send: true });
    expect(failed.delivery!.note).toContain("guardian");
    await prismaClient.guardian.updateMany({ where: { student_id: { in: [ana, budi] } }, data: { is_active: true } });
    const put = await call<ClassReportResponse>("PUT", `${base("2026-09")}/delivery`, await signIn(homeroom), { action: "SEND_NOW", expected_version: failed.version });
    expect(put.body.data!.delivery!.state).toBe(ClassReportDeliveryState.SENT);
  });

  it("sends the notice again only to the addresses that did not get it, and not while the portal is closed", async () => {
    expect((await call("POST", `${base("2026-11")}/notices/resend`, await signIn(homeroom), {})).status).toBe(409);
    const publication = await prismaClient.classReportPublication.findFirstOrThrow({ where: { student_id: budi, report: { month: new Date("2026-11-01T00:00:00Z") } } });
    await prismaClient.classReportNotice.updateMany({ where: { publication_id: publication.id }, data: { state: "FAILED", error: "no route" } });
    expect((await report("2026-11")).can_resend).toBe(true);
    await closePortalFixture();
    expect((await call("POST", `${base("2026-11")}/notices/resend`, await signIn(homeroom), {})).status).toBe(409);
    await openPortalToday();
    testOutbox.length = 0;

    const res = await call<ClassReportResponse>("POST", `${base("2026-11")}/notices/resend`, await signIn(homeroom), {});

    expect(res.status).toBe(200);
    expect(testOutbox.map((mail) => mail.to)).toEqual([OTHER]);
    expect(res.body.data!.can_resend).toBe(false);
    expect((await call("POST", `${base("2026-11")}/notices/resend`, await signIn(mathTeacher), {})).status).toBe(403);
  });

  it("is not on an unapproved report, and a body that is not allowed is refused", async () => {
    const draft = await report("2026-08");
    expect(draft.delivery).toBeNull();
    expect((await call("PUT", `${base("2026-08")}/delivery`, await signIn(homeroom), { action: "SEND_NOW", expected_version: draft.version })).status).toBe(409);
    expect((await call("PUT", `${base("2026-08")}/delivery`, await signIn(homeroom), { action: "SEND_LATER", expected_version: draft.version })).status).toBe(400);
    expect((await call("PUT", `${base("2026-08")}/delivery`, await signIn(homeroom), { action: "SEND_NOW", expected_version: draft.version, extra: 1 })).status).toBe(400);
  });
});

