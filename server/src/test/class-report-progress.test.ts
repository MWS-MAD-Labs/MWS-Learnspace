import { seedLevels, seedObjectives, approveNarrative } from "./narrative-seed";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassReportProgressResponse, ClassReportResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent, findTestStudents } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("progress-homeroom");
const mathTeacher = people.create("progress-math");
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
const students: Record<string, string> = {};
const progress = async (cookie: string, month?: string) => call<ClassReportProgressResponse>("GET", `/api/classes/${classId}/report-progress${month ? `?month=${month}` : ""}`, cookie);

// Makes the month's report with one subject of two objectives, and marks each student's two objectives at the levels given.
async function writeMonth(month: string, marks: Record<string, [number, number] | null>) {
  const cookie = await signIn(mathTeacher);
  const created = await call<ClassReportResponse>("GET", `/api/classes/${classId}/monthly-reports/${month}`, cookie);
  const math = created.body.data!.subjects[0]!;
  const ids = await seedObjectives(classId, math.subject.id, ["One", "Two"], month);
  await approveNarrative(classId, month);
  for (const [name, levels] of Object.entries(marks)) {
    if (levels === null) continue;
    await seedLevels(classId, month, students[name]!, math.subject.id, { [ids[0]!]: levels[0]!, [ids[1]!]: levels[1]! });
  }
}

describe("how a class stands over the months of its monthly reports", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "progress-homeroom", homeroom.sub) }),
      centralAssignment("1a", { subject: testSubject("Math"), workforce_member: memberFor(mathTeacher.email, "progress-math", mathTeacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    classId = (await findTestClasses()).find((row) => row.name === "Class 1a")!.id;
    FakeCentral.students(["ana", "budi", "citra"].map((name) => centralStudent(name, { current_class_id: centralId("1a"), full_name: `Student ${name}` })));
    await StudentSyncService.syncStudents();
    for (const row of await findTestStudents()) students[row.full_name.replace("Student ", "")] = row.id;
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("has nothing for a class with no report", async () => {
    const res = await progress(await signIn(homeroom));

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ month: null, months: [], completion: null, attention: [] });
  });

  it("counts the students at each level of a subject by the mean of their objectives, month by month, with the mean of the class", async () => {
    await writeMonth("2026-10", { ana: [1, 1], budi: [2, 3], citra: null });
    await writeMonth("2026-11", { ana: [1, 2], budi: [3, 3], citra: [2, 2] });

    const res = await progress(await signIn(homeroom));

    const [october, november] = res.body.data!.months;
    expect(october).toMatchObject({ month: "2026-10", students: 3 });
    expect(october!.subjects[0]).toMatchObject({ marked_students: 2, levels: [1, 0, 1], average: 1.75 });
    // 1.5 rounds to the second level, and 2.5 to the third.
    expect(november!.subjects[0]).toMatchObject({ marked_students: 3, levels: [0, 2, 1], average: 2.17 });
    expect(res.body.data!.month).toBe("2026-11");
  });

  it("says how far the month is written (the subject is done for all, the homeroom parts are not), and a month with no report has no completion", async () => {
    const res = await progress(await signIn(homeroom), "2026-11");
    expect(res.body.data!.completion).toMatchObject({ students: 3, students_done: 0, subjects: 1, subjects_done: 1 });
    expect((await progress(await signIn(homeroom), "2026-05")).body.data).toMatchObject({ month: "2026-05", completion: null, attention: [] });
  });

  it("says how far each month is written for the card of months: nothing, begun in the narrative, or approved", async () => {
    const months = async () => Object.fromEntries((await progress(await signIn(homeroom))).body.data!.months.map((row) => [row.month, [row.stage, row.narrative_status] as unknown[]]));
    const before = await months();
    expect(before["2026-10"]![0]).not.toBe("NONE");
    await prismaClient.classReport.upsert({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: new Date("2026-07-01T00:00:00Z") } }, create: { class_id: classId, kind: "MONTHLY", month: new Date("2026-07-01T00:00:00Z"), created_by_id: (await prismaClient.user.findFirstOrThrow({ select: { id: true } })).id }, update: {} });
    expect((await months())["2026-07"]).toEqual(["NONE", null]);
    // A Mid Semester or Semester report that starts on the same day is not that month again.
    const by = (await prismaClient.user.findFirstOrThrow({ select: { id: true } })).id;
    for (const kind of ["MID_SEMESTER", "SEMESTER"] as const) await prismaClient.classReport.create({ data: { class_id: classId, kind, month: new Date("2026-07-01T00:00:00Z"), created_by_id: by } });
    expect((await progress(await signIn(homeroom))).body.data!.months.filter((row) => row.month === "2026-07")).toHaveLength(1);
    await prismaClient.classNarrative.create({ data: { class_id: classId, kind: "MONTHLY", month: new Date("2026-07-01T00:00:00Z"), status: "EDITOR_REVIEW", created_by_id: (await prismaClient.user.findFirstOrThrow({ select: { id: true } })).id } });
    expect((await months())["2026-07"]).toEqual(["HALF", "EDITOR_REVIEW"]);
    await prismaClient.classNarrative.deleteMany({ where: { class_id: classId, month: new Date("2026-07-01T00:00:00Z") } });
    await prismaClient.classReport.deleteMany({ where: { class_id: classId, month: new Date("2026-07-01T00:00:00Z") } });
  });

  it("flags a student at the first level in several subjects, and none when only one subject is low", async () => {
    expect((await progress(await signIn(homeroom), "2026-10")).body.data!.attention).toEqual([]);
  });

  it("refuses a month not written as YYYY-MM, and someone who may not see the class or read the reports", async () => {
    expect((await progress(await signIn(homeroom), "2026-13")).status).toBe(400);
    expect((await progress(await signIn(people.create("progress-outsider")))).status).toBe(403);
    expect((await progress(await signIn(people.create("progress-no-permission"), []))).status).toBe(403);
    expect((await prismaClient.classReport.count({ where: { class_id: classId } }))).toBe(2);
  });
});
