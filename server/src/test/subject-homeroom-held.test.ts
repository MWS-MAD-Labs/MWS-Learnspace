import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { ReportSubjectSource } from "../constants/class-report";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassReportSubjectResponse, GradeSubjectsResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("held-homeroom");
const supporting = people.create("held-supporting");
const mathTeacher = people.create("held-math");
const manager = people.create("held-manager");

async function call<T>(method: "GET" | "PUT", url: string, cookie: string, body?: unknown) {
  const res = await web.request(url, { method, headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}
const signIn = (person: TestPerson, permissions: Permission[] = []) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};
const row = (name: string, homeroomHeld: boolean) => ({ grade_id: centralId("grade-1"), grade_name: "Grade 1", subject_id: centralId(`held-${name}`), subject_name: testSubject(name), subject_pillar: "INTELLECT", subject_homeroom_held: homeroomHeld });

describe("the subjects held by the homeroom teachers of a class", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "held-homeroom", homeroom.sub) }),
      centralAssignment("1a", { role: TeacherRole.SUPPORTING_HOMEROOM, subject: null, workforce_member: memberFor(supporting.email, "held-supporting", supporting.sub) }),
      centralAssignment("1a", { subject: testSubject("Math"), subject_id: centralId("held-Math"), subject_name: testSubject("Math"), workforce_member: memberFor(mathTeacher.email, "held-math", mathTeacher.sub) }),
    ]);
    FakeCentral.gradeSubjects([row("Math", false), row("PBL", true), row("Reading", false)]);
    await ClassSyncService.syncClasses();
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  const subjectsOf = async (cookie: string) => call<ClassReportSubjectResponse[]>("GET", `/api/classes/${(await findTestClasses()).find((klass) => klass.name === "Class 1a")!.id}/report-subjects`, cookie);
  const byName = (list: ClassReportSubjectResponse[], name: string) => list.find((item) => item.subject.name === testSubject(name))!;

  it("takes from Central which subjects the homeroom teachers hold", async () => {
    expect((await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("PBL") } })).homeroom_held).toBe(true);
    expect((await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject("Math") } })).homeroom_held).toBe(false);
  });

  it("has the homeroom and the supporting homeroom teachers write a subject they hold, a subject with no teacher written by the homeroom teachers only, and a subject with a teacher by that teacher", async () => {
    const list = (await subjectsOf(await signIn(homeroom, [Permission.REPORT_READ]))).body.data!;

    expect(byName(list, "PBL").source).toBe(ReportSubjectSource.HOMEROOM);
    expect(byName(list, "PBL").writers.map((writer) => writer.person_id).sort()).toEqual([homeroom.sub, supporting.sub].sort());
    expect(byName(list, "Reading").writers.map((writer) => writer.person_id)).toEqual([homeroom.sub]);
    expect(byName(list, "Math")).toMatchObject({ source: ReportSubjectSource.SUBJECT_TEACHER });
  });

  it("keeps a subject teacher from writing a subject the homeroom holds, even when one is assigned", async () => {
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "held-homeroom", homeroom.sub) }),
      centralAssignment("1a", { subject: testSubject("PBL"), subject_id: centralId("held-PBL"), subject_name: testSubject("PBL"), subject_homeroom_held: true, workforce_member: memberFor(mathTeacher.email, "held-math", mathTeacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();

    const pbl = byName((await subjectsOf(await signIn(homeroom, [Permission.REPORT_READ]))).body.data!, "PBL");

    expect(pbl.source).toBe(ReportSubjectSource.HOMEROOM);
    expect(pbl.writers.map((writer) => writer.person_id)).toEqual([homeroom.sub]);
  });

  it("leaves the subjects of a grade to Central once Central lists them: only the scale is chosen here", async () => {
    const cookie = await signIn(manager, [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION, Permission.STUDENTS_READ_ALL]);
    const grade = (await findTestClasses()).find((klass) => klass.name === "Class 1a")!.grade_id;
    const current = (await call<GradeSubjectsResponse>("GET", `/api/grades/${grade}/subjects`, cookie)).body.data!;
    expect(current.grade.from_central).toBe(true);
    expect(current.subjects.map((item) => item.name).sort()).toEqual([testSubject("Math"), testSubject("PBL"), testSubject("Reading")].sort());

    const scaled = current.subjects.map((item) => ({ subject_id: item.id, scale: item.name === testSubject("Math") ? "EXPLORING" : item.scale }));
    const ok = await call<GradeSubjectsResponse>("PUT", `/api/grades/${grade}/subjects`, cookie, { subjects: scaled });
    expect(ok.status).toBe(200);
    expect(ok.body.data!.subjects.find((item) => item.name === testSubject("Math"))!.scale).toBe("EXPLORING");

    const fewer = await call("PUT", `/api/grades/${grade}/subjects`, cookie, { subjects: scaled.slice(1) });
    expect(fewer.status).toBe(409);
    expect(fewer.body.errors).toContain("set in Central");
  });
});
