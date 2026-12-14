import { ClassReportSheetService } from "../service/class-report-sheet-service";
import { seedHomeroom, seedLevels, seedObjectives, approveNarrative } from "./narrative-seed";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { ClassReportStatus, ReportProgress } from "../constants/class-report";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassReportResponse, ReportOverviewResponse, StudentReportResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { centralId } from "./academic-fixtures";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("kid-homeroom");
const mathTeacher = people.create("kid-math");
const MONTH = "2026-11";
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];

async function call<T>(method: "GET" | "PUT", url: string, cookie: string, body?: unknown) {
  const res = await web.request(url, { method, headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const signIn = (person: TestPerson, permissions: Permission[] = WRITER) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};

let classId = "";
let ana = "";
let budi = "";
const base = () => `/api/classes/${classId}/monthly-reports/${MONTH}`;
const subjectId = async (name: string) => (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject(name) } })).id;
const student = (id: string, cookie: string) => call<StudentReportResponse>("GET", `${base()}/students/${id}`, cookie);
const overview = (cookie: string) => call<ReportOverviewResponse>("GET", `${base()}/overview`, cookie);
const saveMath = async (id: string, cookie: string, body: unknown) => call<StudentReportResponse>("PUT", `${base()}/students/${id}/subjects/${await subjectId("Math")}`, cookie, body);
const saveHomeroom = (id: string, cookie: string, body: unknown) => call<StudentReportResponse>("PUT", `${base()}/students/${id}`, cookie, body);
const texts = { areas_of_growth: "Grows", goals_next_month: "Goals", classroom_support: "Class", parental_support: "Home", closing: "Well done" };
let objectives: string[] = [];

describe("what is said of each student in the monthly report of a class", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "kid-homeroom", homeroom.sub) }),
      centralAssignment("1a", { subject: testSubject("Math"), workforce_member: memberFor(mathTeacher.email, "kid-math", mathTeacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("starts from the sections of the class, and has every active student of the class with nothing written", async () => {
    const klass = (await findTestClasses()).find((row) => row.name === "Class 1a")!;
    classId = klass.id;
    FakeCentral.students([centralStudent("ana", { current_class_id: centralId("1a"), full_name: "Ana Lestari" }), centralStudent("budi", { current_class_id: centralId("1a"), full_name: "Budi Santoso" })]);
    await StudentSyncService.syncStudents();
    const students = await findTestStudents();
    ana = students.find((row) => row.full_name === "Ana Lestari")!.id;
    budi = students.find((row) => row.full_name === "Budi Santoso")!.id;
    const created = await call<ClassReportResponse>("GET", base(), await signIn(mathTeacher));
    const math = created.body.data!.subjects.find((section) => section.subject.name === testSubject("Math"))!;
    objectives = await seedObjectives(classId, math.subject.id, ["One", "Two"], MONTH);
    await approveNarrative(classId, MONTH);

    const res = await overview(await signIn(homeroom));

    expect(res.status).toBe(200);
    expect(res.body.data!.students.map((row) => [row.full_name, row.homeroom, row.subjects[math.subject.id]])).toEqual([
      ["Ana Lestari", ReportProgress.EMPTY, ReportProgress.DONE],
      ["Budi Santoso", ReportProgress.EMPTY, ReportProgress.DONE],
    ]);
    const one = (await student(ana, await signIn(homeroom))).body.data!;
    expect(one).toMatchObject({ version: 0, focus_general: "", summary_level: null, highlights: "", areas_of_growth: "", can_write: true, status: ClassReportStatus.DRAFT });
    expect(one.subjects[0]).toMatchObject({ version: 0, highlight: "", levels: {}, can_write: false });
    // The people around the student, for the words a text of a level may name.
    expect(one.class_label).toBe("Grade 1 Class 1a");
    expect(one.student_words.homeroom_teachers).toEqual(["Test Teacher"]);
    expect(one.student_words.subject_teachers).toEqual([{ subject: testSubject("Math"), name: "Test Teacher" }]);
  });

  it("shows the levels the narrative wrote, and the subject as done once the narrative is approved", async () => {
    const cookie = await signIn(mathTeacher);
    const math = await subjectId("Math");
    await seedLevels(classId, MONTH, ana, math, { [objectives[0]!]: 3, [objectives[1]!]: 2 });

    const one = (await student(ana, cookie)).body.data!;

    expect(one.subjects[0]).toMatchObject({ levels: { [objectives[0]!]: 3, [objectives[1]!]: 2 }, version: 1, can_write: true });
    expect((await overview(cookie)).body.data!.students[0]!.subjects[math]).toBe(ReportProgress.DONE);
    await prismaClient.classNarrative.deleteMany({ where: { class_id: classId, kind: "MONTHLY" } });
    expect((await overview(cookie)).body.data!.students[0]!.subjects[math]).toBe(ReportProgress.EMPTY);
    await approveNarrative(classId, MONTH);
  });

  it("returns only the homeroom summary level that reaches the student, including the Everyone level", async () => {
    const narrative = await prismaClient.classNarrative.findFirstOrThrow({ where: { class_id: classId, kind: "MONTHLY" }, select: { id: true } });
    const explicit = await prismaClient.classNarrativeGroup.create({ data: { narrative_id: narrative.id, subject_id: null, level: 3, is_rest: false, texts: {} }, select: { id: true } });
    await prismaClient.classNarrativeMember.create({ data: { narrative_id: narrative.id, group_id: explicit.id, subject_id: null, student_id: ana } });
    await prismaClient.classNarrativeGroup.create({ data: { narrative_id: narrative.id, subject_id: null, level: 1, is_rest: true, texts: {} } });
    await prismaClient.classReport.updateMany({ where: { class_id: classId, kind: "MONTHLY" }, data: { focus_general: "Shared focus." } });

    expect((await student(ana, await signIn(homeroom))).body.data).toMatchObject({ focus_general: "Shared focus.", summary_level: 3 });
    expect((await student(budi, await signIn(homeroom))).body.data).toMatchObject({ focus_general: "Shared focus.", summary_level: 1 });
  });

  it("puts each student's own words into the shared learning focus", async () => {
    await prismaClient.classReport.updateMany({ where: { class_id: classId, kind: "MONTHLY" }, data: { focus_general: "This month {student_name} explored festivals." } });
    const cookie = await signIn(homeroom);
    expect((await student(ana, cookie)).body.data!.focus_general).toBe("This month Ana Lestari explored festivals.");
    expect((await student(budi, cookie)).body.data!.focus_general).toBe("This month Budi Santoso explored festivals.");
    const report = await prismaClient.classReport.findFirstOrThrow({ where: { class_id: classId, kind: "MONTHLY" }, select: { id: true } });
    expect((await ClassReportSheetService.build(report.id, ana)).focus_general).toBe("This month Ana Lestari explored festivals.");
    await prismaClient.classReport.updateMany({ where: { class_id: classId, kind: "MONTHLY" }, data: { focus_general: "Shared focus." } });
  });

  it("has no direct subject writer because levels come from Narrative", async () => {
    const cookie = await signIn(mathTeacher);
    const kept = { [objectives[0]!]: 3, [objectives[1]!]: 2 };
    expect((await saveMath(ana, cookie, { expected_version: 1, highlight: "", levels: kept })).status).toBe(404);
  });

  it("does not let the highlights or the parts of the homeroom teacher be written from the report either, and only the homeroom teacher may send the same ones", async () => {
    expect((await saveHomeroom(ana, await signIn(mathTeacher), { expected_version: 0, ...texts })).status).toBe(404);
    expect((await saveMath(ana, await signIn(homeroom), { expected_version: 2, highlight: "x", levels: {} })).status).toBe(404);
    await seedHomeroom(classId, MONTH, ana, { highlights: "Highlights", ...texts });

    const res = await student(ana, await signIn(homeroom));

    expect(res.body.data).toMatchObject({ highlights: "Highlights", ...texts, can_write: true });
    expect((await overview(await signIn(homeroom))).body.data!.students[0]!.homeroom).toBe(ReportProgress.DONE);
    expect((await saveHomeroom(ana, await signIn(homeroom), { expected_version: res.body.data!.version, highlights: "Highlights", ...texts })).status).toBe(404);
  });

  it("refuses a student who is not in the class, a report that is no longer a draft, and who may not read", async () => {
    const cookie = await signIn(homeroom);
    expect((await student(crypto.randomUUID(), cookie)).status).toBe(404);
    expect((await saveHomeroom(crypto.randomUUID(), cookie, { expected_version: 0, ...texts })).status).toBe(404);
    expect((await overview(await signIn(people.create("kid-outsider")))).status).toBe(403);
    await prismaClient.classReport.update({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: new Date(`${MONTH}-01T00:00:00Z`) } }, data: { status: ClassReportStatus.COORDINATOR_REVIEW } });

    expect((await saveHomeroom(budi, cookie, { expected_version: 0, ...texts })).status).toBe(404);
    expect((await saveMath(budi, await signIn(mathTeacher), { expected_version: 0, highlight: "x", levels: {} })).status).toBe(404);
    expect((await student(ana, cookie)).body.data!.can_write).toBe(false);
  });
});
