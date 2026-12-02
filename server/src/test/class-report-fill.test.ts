import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { ReportFillSkip } from "../constants/class-report-fill";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { StudentReportResponse } from "../model/class-report-model";
import type { MidStudentReportResponse } from "../model/mid-semester-report-model";
import type { ReportFillResponse } from "../model/class-report-fill-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("fill-homeroom");
const artTeacher = people.create("fill-art");
const reader = people.create("fill-reader");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const MONTH = "2026-09";

const signIn = (person: TestPerson, permissions: Permission[] = WRITER) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};
async function call<T>(method: "GET" | "POST" | "PUT", url: string, person: TestPerson, body?: unknown, permissions: Permission[] = WRITER) {
  const res = await web.request(url, { method, headers: { cookie: await signIn(person, permissions), ...(method === "GET" ? {} : { "content-type": "application/json" }) }, ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

let classId = "";
let semester = "";
let ana = "";
let budi = "";
let math = "";
let art = "";
let dance = "";

describe("putting texts into the students of a class at once", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    const placed = (name: string, pillar: string) => ({ subject: testSubject(name), subject_id: centralId(`fill-${name}`), subject_name: testSubject(name), subject_pillar: pillar });
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "fill-homeroom", homeroom.sub) }),
      centralAssignment("1a", { ...placed("Math", "INTELLECT"), workforce_member: memberFor(homeroom.email, "fill-homeroom", homeroom.sub) }),
      centralAssignment("1a", { ...placed("Art", "ARTISTIC_ABILITY"), workforce_member: memberFor(artTeacher.email, "fill-art", artTeacher.sub) }),
      centralAssignment("1a", { ...placed("Dance", "PASSION"), workforce_member: memberFor(artTeacher.email, "fill-art", artTeacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    classId = (await findTestClasses()).find((row) => row.name === "Class 1a")!.id;
    FakeCentral.students([centralStudent("ana", { current_class_id: centralId("1a"), full_name: "Ana Lestari" }), centralStudent("budi", { current_class_id: centralId("1a"), full_name: "Budi Santoso" })]);
    await StudentSyncService.syncStudents();
    const students = await findTestStudents();
    ana = students.find((row) => row.full_name === "Ana Lestari")!.id;
    budi = students.find((row) => row.full_name === "Budi Santoso")!.id;
    semester = (await prismaClient.semester.findFirstOrThrow({ where: { central_id: { endsWith: "-s1" } }, orderBy: { created_at: "desc" } })).id;
    const subject = async (name: string) => (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject(name) } })).id;
    math = await subject("Math");
    art = await subject("Art");
    dance = await subject("Dance");
    await call("GET", `/api/classes/${classId}/monthly-reports/${MONTH}`, homeroom);
    await call("GET", `/api/classes/${classId}/mid-semester-reports/${semester}`, homeroom);
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  const monthlyFill = (person: TestPerson, entries: unknown[], permissions: Permission[] = WRITER) => call<ReportFillResponse>("POST", `/api/classes/${classId}/monthly-reports/${MONTH}/fill`, person, { entries }, permissions);
  const periodFill = (person: TestPerson, entries: unknown[]) => call<ReportFillResponse>("POST", `/api/classes/${classId}/mid-semester-reports/${semester}/fill`, person, { entries });
  const student = (id: string) => call<StudentReportResponse>("GET", `/api/classes/${classId}/monthly-reports/${MONTH}/students/${id}`, homeroom).then((res) => res.body.data!);

  it("fills the highlights and the parts of the homeroom teacher that are empty, and leaves what is written", async () => {
    await call("PUT", `/api/classes/${classId}/monthly-reports/${MONTH}/students/${budi}/subjects/${math}`, homeroom, { expected_version: 0, highlight: "Budi's own words.", levels: {} });

    const res = await monthlyFill(homeroom, [
      { student_id: ana, subject_id: math, field: "highlight", text: "Ana did well." },
      { student_id: budi, subject_id: math, field: "highlight", text: "Budi did well." },
      { student_id: ana, field: "closing", text: "Keep going!" },
      { student_id: budi, field: "closing", text: "Keep going!" },
    ]);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ filled: 3, skipped: [{ reason: ReportFillSkip.ALREADY_WRITTEN, count: 1 }] });
    expect((await student(ana)).subjects.find((entry) => entry.subject.id === math)!.highlight).toBe("Ana did well.");
    expect((await student(budi)).subjects.find((entry) => entry.subject.id === math)!.highlight).toBe("Budi's own words.");
    expect((await student(ana)).closing).toBe("Keep going!");
    expect((await monthlyFill(homeroom, [{ student_id: ana, subject_id: math, field: "highlight", text: "Again." }])).body.data).toEqual({ filled: 0, skipped: [{ reason: ReportFillSkip.ALREADY_WRITTEN, count: 1 }] });
  });

  it("leaves out what the person does not write, what is Passion, a text too long and a student of no class", async () => {
    const res = await monthlyFill(artTeacher, [
      { student_id: ana, subject_id: math, field: "highlight", text: "Not mine." },
      { student_id: ana, subject_id: dance, field: "highlight", text: "Passion is the mentor's." },
      { student_id: ana, field: "goals_next_month", text: "Not the homeroom teacher." },
      { student_id: ana, subject_id: art, field: "highlight", text: "Art is mine." },
      { student_id: "00000000-0000-4000-8000-000000000000", subject_id: art, field: "highlight", text: "Who?" },
    ]);

    expect(res.body.data!.filled).toBe(1);
    expect(Object.fromEntries(res.body.data!.skipped.map((row) => [row.reason, row.count]))).toEqual({ NOT_WRITER: 3, UNKNOWN_STUDENT: 1 });
    expect((await monthlyFill(homeroom, [{ student_id: budi, field: "closing", text: "x".repeat(201) }])).body.data!.skipped).toEqual([{ reason: ReportFillSkip.TOO_LONG, count: 1 }]);
  });

  it("refuses a person who may not write, a part named wrongly and too many parts", async () => {
    expect((await monthlyFill(reader, [{ student_id: ana, subject_id: math, field: "highlight", text: "x" }], [Permission.REPORT_READ])).status).toBe(403);
    expect((await monthlyFill(homeroom, [{ student_id: ana, field: "highlight", text: "x" }])).status).toBe(400);
    expect((await monthlyFill(homeroom, [{ student_id: ana, subject_id: math, field: "closing", text: "x" }])).status).toBe(400);
    expect((await monthlyFill(homeroom, [])).status).toBe(400);
  });

  it("does the same for the Mid Semester report, a part of an activity at a time", async () => {
    const res = await periodFill(artTeacher, [
      { student_id: ana, subject_id: art, field: "accomplishments", text: "Painted a lot." },
      { student_id: ana, subject_id: art, field: "closing", text: "Well done." },
      { student_id: ana, subject_id: dance, field: "accomplishments", text: "Not the teacher's." },
      { student_id: ana, subject_id: math, field: "accomplishments", text: "Not Art." },
    ]);

    expect(res.body.data!.filled).toBe(2);
    expect(Object.fromEntries(res.body.data!.skipped.map((row) => [row.reason, row.count]))).toEqual({ NOT_WRITER: 2 });
    const seen = (await call<MidStudentReportResponse>("GET", `/api/classes/${classId}/mid-semester-reports/${semester}/students/${ana}`, artTeacher)).body.data!;
    const artEntry = seen.pillars.flatMap((group) => group.activities).find((entry) => entry.subject.id === art)!;
    expect(artEntry).toMatchObject({ accomplishments: "Painted a lot.", closing: "Well done." });
    expect((await periodFill(artTeacher, [{ student_id: ana, subject_id: art, field: "accomplishments", text: "Again." }])).body.data).toEqual({ filled: 0, skipped: [{ reason: ReportFillSkip.ALREADY_WRITTEN, count: 1 }] });
  });
});
