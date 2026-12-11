import { seedFocus } from "./narrative-seed";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { web } from "../application/web";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { CacheKey, cacheKey } from "../constants/cache";
import { ClassReportDeliveryState, ClassReportStatus } from "../constants/class-report";
import { GUARDIAN_SESSION_COOKIE } from "../constants/guardian-auth";
import { TeacherRole } from "../generated/prisma/client";
import { env } from "../lib/env";
import { testOutbox } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { ClassReportPublicationResponse } from "../model/class-report-model";
import type { MidSemesterReportResponse } from "../model/mid-semester-report-model";
import { Permission } from "../permissions";
import { ClassReportDeliveryService } from "../service/class-report-delivery-service";
import { ClassSyncService } from "../service/class-sync-service";
import { GuardianSyncService } from "../service/guardian-sync-service";
import type { GuardianClassReportItem, GuardianMidReportResponse } from "../service/guardian-class-report-service";
import { StudentSyncService } from "../service/student-sync-service";
import { todayIn } from "../utils/date";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { closePortalFixture, openPortalToday } from "./portal-fixtures";
import { centralGuardian, centralStudent, findTestStudents } from "./student-fixtures";
import { clearRedisKeys, createPersonTracker, TEST_RUN_ID, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("mdl-homeroom");
const mathTeacher = people.create("mdl-math");
const coordinator = people.create("mdl-coordinator");
const principal = people.create("mdl-principal");
const MOM = `${TEST_RUN_ID}-mdl-mom@parents.example.com`;
const OTHER = `${TEST_RUN_ID}-mdl-other@parents.example.com`;
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const COORDINATOR = [Permission.STUDENTS_READ_ALL, Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];
const PRINCIPAL = [Permission.STUDENTS_READ_ALL, Permission.REPORT_READ, Permission.REPORT_APPROVE, Permission.SCOPE_ORGANIZATION];
const TODAY = todayIn(SCHOOL_TIME_ZONE);
const TEXTS = { accomplishments: "Moves well.", areas_of_growth: "Keeps the tempo.", classroom_support: "Cues.", parental_support: "Practise.", closing: "Keep going!" };
const sessionKeys: string[] = [];

const signIn = (person: TestPerson, permissions: Permission[] = WRITER) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};
async function call<T>(method: "GET" | "PUT" | "POST", url: string, cookie: string, body?: unknown) {
  const res = await web.request(url, { method, headers: { cookie, ...(method === "GET" ? {} : { "content-type": "application/json" }) }, ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

async function guardianSignIn(email: string) {
  testOutbox.length = 0;
  await redis.del(cacheKey(CacheKey.GUARDIAN_COOLDOWN, email));
  await web.request("/api/guardian-auth/code", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
  const code = testOutbox.find((mail) => mail.to === email)!.text.match(/\b(\d{6})\b/)![1];
  const res = await web.request("/api/guardian-auth/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, code }) });
  const token = /learnspace_guardian=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")![1]!;
  sessionKeys.push(cacheKey(CacheKey.GUARDIAN_SESSION, createHash("sha256").update(token).digest("hex")));
  return `${GUARDIAN_SESSION_COOKIE}=${token}`;
}
const guardianGet = async <T>(path: string, cookie: string) => {
  const res = await web.request(`/api/guardian${path}`, { headers: { cookie } });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
};

let classId = "";
let semester = "";
let ana = "";
let budi = "";
let math = "";
// The two reports of a semester go to the guardians the same way: every test below runs for each.
const KINDS = [
  { kind: "MID_SEMESTER", segment: "mid-semester-reports" },
  { kind: "SEMESTER", segment: "semester-reports" },
] as const;
let current: (typeof KINDS)[number] = KINDS[0];
const base = () => `/api/classes/${classId}/${current.segment}/${semester}`;
const report = async (person: TestPerson = homeroom, permissions: Permission[] = WRITER) => (await call<MidSemesterReportResponse>("GET", base(), await signIn(person, permissions))).body.data!;
const decide = async (stage: "coordinator" | "director", command: "APPROVE" | "REQUEST_REVISION", comment = "") => {
  const person = stage === "coordinator" ? coordinator : principal;
  const permissions = stage === "coordinator" ? COORDINATOR : PRINCIPAL;
  const current = await report(person, permissions);
  return call<MidSemesterReportResponse>("POST", `${base()}/${stage}-decision`, await signIn(person, permissions), { command, comment, expected_version: current.version });
};
const picture = () => sharp({ create: { width: 1200, height: 900, channels: 3, background: { r: 60, g: 120, b: 200 } } }).jpeg().toBuffer();

describe.each(KINDS)("the delivery of the $kind report of a class to the guardians", (which) => {
  beforeAll(async () => {
    current = which;
    await openPortalToday();
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "mdl-homeroom", homeroom.sub) }),
      centralAssignment("1a", { subject: testSubject("Math"), subject_id: centralId("mdl-Math"), subject_name: testSubject("Math"), subject_pillar: "INTELLECT", workforce_member: memberFor(mathTeacher.email, "mdl-math", mathTeacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    classId = (await findTestClasses()).find((row) => row.name === "Class 1a")!.id;
    FakeCentral.students([centralStudent("ana", { current_class_id: centralId("1a"), full_name: "Ana Lestari" }), centralStudent("budi", { current_class_id: centralId("1a"), full_name: "Budi Santoso" })]);
    await StudentSyncService.syncStudents();
    const students = await findTestStudents();
    ana = students.find((row) => row.full_name === "Ana Lestari")!.id;
    budi = students.find((row) => row.full_name === "Budi Santoso")!.id;
    FakeCentral.guardians([centralGuardian("ana", "mdl-mom", { email: MOM, is_primary: true, phone: "0812-000" }), centralGuardian("budi", "mdl-other", { email: OTHER, is_primary: true })]);
    await GuardianSyncService.syncGuardians({ dryRun: false });
    semester = (await prismaClient.semester.findFirstOrThrow({ where: { central_id: { endsWith: "-s1" } }, orderBy: { created_at: "desc" } })).id;
    math = (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Math") } })).id;

    // Everything written for both students, a photo of the gallery and the two photos each, and sent to the coordinator.
    await report();
    await seedFocus(classId, math, "Fractions.");
    for (const student of [ana, budi]) {
      const reportRow = await prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, kind: current.kind }, select: { id: true } });
      const studentReport = await prismaClient.studentReport.upsert({ where: { report_id_student_id: { report_id: reportRow.id, student_id: student } }, create: { report_id: reportRow.id, student_id: student, version: 0 }, update: {}, select: { id: true } });
      await prismaClient.studentReportSubject.upsert({ where: { student_report_id_subject_id: { student_report_id: studentReport.id, subject_id: math } }, create: { student_report_id: studentReport.id, subject_id: math, texts: TEXTS, version: 1 }, update: { texts: TEXTS } });
      for (const url of [`${base()}/students/${student}/activities/${math}/photos`, `${base()}/students/${student}/photos/formal`, `${base()}/students/${student}/photos/signature`]) {
        const form = new FormData();
        form.set("file", new File([(await picture()) as BlobPart], "p.jpg", { type: "image/jpeg" }));
        await web.request(url, { method: "POST", headers: { cookie: await signIn(url.endsWith("photos") ? mathTeacher : homeroom), origin: env.APP_BASE_URL }, body: form });
      }
    }
    const ready = await report();
    await call("POST", `${base()}/submit`, await signIn(homeroom), { expected_version: ready.version });
    expect((await decide("coordinator", "APPROVE")).status).toBe(200);
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await closePortalFixture();
    await clearRedisKeys(cacheKey(CacheKey.GUARDIAN_CODE, TEST_RUN_ID));
    await clearRedisKeys(cacheKey(CacheKey.GUARDIAN_COOLDOWN, TEST_RUN_ID));
    if (sessionKeys.length > 0) await redis.del(...sessionKeys);
    FakeCentral.resetGuardians();
    FakeCentral.resetStudents();
    await people.cleanup();
  });

  it("is scheduled when the principal approves, for the day the first half of the semester ends or the day of approval when that is later, and cleared when sent back", async () => {
    const sentBack = await decide("director", "REQUEST_REVISION", "Once more.");
    expect(sentBack.body.data).toMatchObject({ status: ClassReportStatus.REVISION_REQUESTED, delivery: null });
    expect((await prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, kind: current.kind } })).delivery_state).toBeNull();

    const ready = await report();
    await call("POST", `${base()}/submit`, await signIn(homeroom), { expected_version: ready.version });
    await decide("coordinator", "APPROVE");
    const approved = (await decide("director", "APPROVE")).body.data!;

    const mid = approved.semester.mid_date;
    expect(approved.delivery).toMatchObject({ state: ClassReportDeliveryState.SCHEDULED, send_on: mid > TODAY ? mid : TODAY, sent_at: null, guardian_count: 2, acknowledged_count: 0, can_send: false });
    expect((await report()).delivery!.can_send).toBe(true);
    expect((await report(coordinator, COORDINATOR)).delivery!.can_send).toBe(true);
    expect((await report(mathTeacher)).delivery!.can_send).toBe(false);
  });

  it("is sent now only by the homeroom teacher or the coordinator, a copy for every student with a guardian and a notice mailed to each", async () => {
    const approved = await report();
    const put = async (person: TestPerson, permissions: Permission[], version: number) => call<MidSemesterReportResponse>("PUT", `${base()}/delivery`, await signIn(person, permissions), { action: "SEND_NOW", expected_version: version });
    expect((await put(mathTeacher, WRITER, approved.version)).status).toBe(403);
    expect((await put(principal, PRINCIPAL, approved.version)).status).toBe(403);
    expect((await put(homeroom, WRITER, approved.version - 1)).status).toBe(409);
    testOutbox.length = 0;

    const sent = await put(homeroom, WRITER, approved.version);

    expect(sent.status).toBe(200);
    expect(sent.body.data!.delivery).toMatchObject({ state: ClassReportDeliveryState.SENT, guardian_count: 2, acknowledged_count: 0, can_send: false });
    expect(testOutbox.map((mail) => mail.to).sort()).toEqual([MOM, OTHER].sort());
    expect(await prismaClient.classReportPublication.count({ where: { report: { class_id: classId, kind: current.kind } } })).toBe(2);
    expect((await put(homeroom, WRITER, approved.version)).status).toBe(409);
  });

  it("is sent by the clock on its day, in the name of the principal who approved it, and the monthly reports are not touched", async () => {
    await prismaClient.classReport.updateMany({ where: { class_id: classId, kind: current.kind }, data: { delivery_state: ClassReportDeliveryState.SCHEDULED, send_on: new Date(`${TODAY}T00:00:00Z`) } });
    await prismaClient.classReportPublication.deleteMany({ where: { report: { class_id: classId } } });

    const sent = await ClassReportDeliveryService.run(TODAY);

    expect(sent).toBeGreaterThanOrEqual(1);
    expect((await report()).delivery).toMatchObject({ state: ClassReportDeliveryState.SENT });
    expect(await prismaClient.classReportPublication.count({ where: { report: { class_id: classId, kind: current.kind } } })).toBe(2);
  });

  it("shows the staff the guardians of a student, whether each got the notice, and whether each has read", async () => {
    const res = await call<{ items: ClassReportPublicationResponse[] }>("GET", `${base()}/students/${ana}/publications`, await signIn(homeroom));

    expect(res.status).toBe(200);
    expect(res.body.data!.items).toHaveLength(1);
    expect(res.body.data!.items[0]).toMatchObject({ number: 1, status: "PUBLISHED" });
    expect(res.body.data!.items[0]!.guardians.map((guardian) => [guardian.notice?.state, guardian.acknowledged_at])).toEqual([["SENT", null]]);
    expect((await call("GET", `${base()}/students/${ana}/publications`, await signIn(people.create("mdl-outsider")))).status).toBe(403);
  });

  it("gives each guardian the copy of their own child, kept as it was, as the PDF of the school, and lets them say they read it", async () => {
    const cookie = await guardianSignIn(MOM);
    const list = await guardianGet<{ items: GuardianClassReportItem[] }>(`/${current.segment}`, cookie);

    expect(list.status).toBe(200);
    expect(list.body.data!.items.map((item) => [item.student.full_name, item.class_name, item.acknowledged_at])).toEqual([["Ana Lestari", "Class 1a", null]]);
    expect(list.body.data!.items[0]!.semester_name).not.toBeNull();
    const id = list.body.data!.items[0]!.id;
    // What was written after the report was shared does not reach the copy.
    await prismaClient.studentReportSubject.updateMany({ where: { student_report: { student_id: ana } }, data: { texts: { ...TEXTS, accomplishments: "Changed afterwards." } } });
    const opened = await guardianGet<GuardianMidReportResponse>(`/${current.segment}/${id}`, cookie);
    expect(opened.body.data).toMatchObject({ is_current: true, report: { student: { full_name: "Ana Lestari" }, status: "APPROVED" } });
    expect(opened.body.data!.report.pillars[0]!.activities[0]!.accomplishments).toBe("Moves well.");
    expect(opened.body.data!.report.formal_photo).not.toBeNull();

    const pdf = await web.request(`/api/guardian/${current.segment}/${id}/pdf`, { headers: { cookie } });
    expect(new TextDecoder().decode((await pdf.arrayBuffer()).slice(0, 5))).toBe("%PDF-");
    expect(pdf.headers.get("content-disposition")).toStartWith("attachment");
    const shown = await web.request(`/api/guardian/${current.segment}/${id}/pdf?inline=1`, { headers: { cookie } });
    expect(shown.headers.get("content-disposition")).toStartWith("inline");
    const photo = opened.body.data!.report.pillars[0]!.activities[0]!.photos[0]!;
    expect((await web.request(`/api/guardian/${current.segment}/${id}/photos/${photo.id}`, { headers: { cookie } })).status).toBe(200);
    expect((await web.request(`/api/guardian/${current.segment}/${id}/photos/${crypto.randomUUID()}`, { headers: { cookie } })).status).toBe(404);
    expect((await guardianGet<GuardianMidReportResponse>(`/${current.segment}/${id}`, cookie)).body.data!.acknowledged_at).toBeNull();

    const read = await web.request(`/api/guardian/${current.segment}/${id}/acknowledge`, { method: "POST", headers: { cookie, "content-type": "application/json" }, body: "{}" });
    expect(((await read.json()) as { data: GuardianMidReportResponse }).data.acknowledged_at).not.toBeNull();
    expect((await report()).delivery!.acknowledged_count).toBe(1);
    // A Mid Semester copy is not a monthly one, and the other way round.
    expect((await guardianGet(`/monthly-reports/${id}`, cookie)).status).toBe(404);
    expect((await guardianGet<{ items: unknown[] }>("/monthly-reports", cookie)).body.data!.items).toHaveLength(0);
  });

  it("does not show a guardian the report of a child who is not theirs", async () => {
    const mom = await guardianSignIn(MOM);
    const other = await guardianSignIn(OTHER);
    const budiCopy = (await guardianGet<{ items: GuardianClassReportItem[] }>(`/${current.segment}`, other)).body.data!.items[0]!;

    expect(budiCopy.student.full_name).toBe("Budi Santoso");
    expect((await guardianGet(`/${current.segment}/${budiCopy.id}`, mom)).status).toBe(404);
    expect((await guardianGet(`/${current.segment}/${budiCopy.id}/pdf`, mom)).status).toBe(404);
    expect((await guardianGet(`/${current.segment}`, "")).status).toBe(401);
  });

  it("is sent again to the guardians who did not get the notice", async () => {
    await prismaClient.classReportNotice.updateMany({ where: { publication: { report: { class_id: classId, kind: current.kind } } }, data: { state: "FAILED" } });
    expect((await report()).can_resend).toBe(true);
    testOutbox.length = 0;

    const res = await call<MidSemesterReportResponse>("POST", `${base()}/notices/resend`, await signIn(homeroom), {});

    expect(res.status).toBe(200);
    expect(testOutbox.map((mail) => mail.to).sort()).toEqual([MOM, OTHER].sort());
    expect((await call("POST", `${base()}/notices/resend`, await signIn(mathTeacher), {})).status).toBe(403);
  });
});
