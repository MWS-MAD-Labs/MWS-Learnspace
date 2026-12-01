import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { ReportSubjectSource } from "../constants/class-report";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { ClassReportSubjectResponse, GradeSetupResponse, GradeSubjectsResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("report-homeroom");
const mathTeacher = people.create("report-math");
const outsider = people.create("report-outsider");
const secondary = { unit_id: centralId("secondary"), unit_name: "Secondary", grade_id: centralId("grade-7"), grade_name: "Grade 7" };

async function call<T>(method: "GET" | "PUT", url: string, cookie: string, body?: unknown) {
  const res = await web.request(url, { method, headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const signIn = (person: TestPerson, permissions: Permission[] = []) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};

const classId = async (name: string) => (await findTestClasses()).find((klass) => klass.name === name)!.id;
const gradeId = async (name: string) => (await findTestClasses()).find((klass) => klass.name === name)!.grade_id;
const subjectId = async (name: string) => (await prismaClient.subject.findFirstOrThrow({ where: { name: testSubject(name) } })).id;

describe("the subjects of a class for its monthly report", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a"), centralClass("1b"), centralClass("7a", secondary)]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(`${homeroom.email}`, "report-homeroom", homeroom.sub) }),
      centralAssignment("1a", { role: TeacherRole.SUPPORTING_HOMEROOM, subject: null, workforce_member: memberFor("pendamping@millennia21.id", "report-supporting") }),
      centralAssignment("1a", { subject: testSubject("Math"), workforce_member: memberFor(mathTeacher.email, "report-math", mathTeacher.sub) }),
      centralAssignment("1b", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor("wali1b@millennia21.id", "report-homeroom-b") }),
    ]);
    await ClassSyncService.syncClasses();
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  const subjectsOf = async (name: string, cookie: string) => call<ClassReportSubjectResponse[]>("GET", `/api/classes/${await classId(name)}/report-subjects`, cookie);

  it("has the subject of a subject teacher of the class, written by that teacher", async () => {
    const res = await subjectsOf("Class 1a", await signIn(homeroom));

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([{ subject: { id: await subjectId("Math"), name: testSubject("Math") }, scale: "BEGINNER", source: ReportSubjectSource.SUBJECT_TEACHER, writers: [{ person_id: mathTeacher.sub, name: "Test Teacher" }], homeroom_held: false }]);
  });

  it("has no subject for a class with no teacher of a subject and none chosen for its grade", async () => {
    expect((await subjectsOf("Class 1b", await signIn(people.create("report-seer"), [Permission.STUDENTS_READ_ALL, Permission.SCOPE_ORGANIZATION]))).body.data).toEqual([]);
  });

  it("has the homeroom teachers write a subject chosen for the grade that has no subject teacher in the class, and the supporting homeroom teacher never", async () => {
    const manager = await signIn(people.create("report-manager"), [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION, Permission.STUDENTS_READ_ALL]);
    const art = await prismaClient.subject.create({ data: { name_key: testSubject("Art").toLowerCase(), name: testSubject("Art"), synced_at: new Date() } });
    const set = await call<GradeSubjectsResponse>("PUT", `/api/grades/${await gradeId("Class 1a")}/subjects`, manager, { subjects: [{ subject_id: art.id, scale: "BEGINNER" }] });
    expect(set.status).toBe(200);
    expect(set.body.data!.subjects.map((subject) => subject.name)).toEqual([testSubject("Art")]);

    const own = (await subjectsOf("Class 1a", manager)).body.data!;

    expect(own.map((row) => [row.subject.name, row.source])).toEqual([[testSubject("Art"), ReportSubjectSource.HOMEROOM], [testSubject("Math"), ReportSubjectSource.SUBJECT_TEACHER]]);
    expect(own[0]!.writers).toEqual([{ person_id: homeroom.sub, name: "Test Teacher" }]);
    // The other class of the grade has no subject teacher at all, so its homeroom teacher writes the subject of the grade.
    const other = (await subjectsOf("Class 1b", manager)).body.data!;
    expect(other.map((row) => [row.subject.name, row.source])).toEqual([[testSubject("Art"), ReportSubjectSource.HOMEROOM]]);
  });

  it("lists for a teacher the subjects they write in their classes, to keep words for one of them", async () => {
    const asMath = await signIn(mathTeacher, [Permission.REPORT_READ, Permission.REPORT_WRITE]);

    const own = await call<{ items: { id: string; name: string; grades: { id: string; name: string }[] }[] }>("GET", "/api/class-reports/texts/subjects", asMath);
    // The teacher of a subject writes it, and not the subject the homeroom teacher writes because the class has no teacher for it.
    expect(own.body.data!.items.map((row) => row.name)).toEqual([testSubject("Math")]);
    // Each subject comes with the grades the teacher writes it in, to keep words for one of them.
    expect(own.body.data!.items[0]!.grades).toEqual([{ id: await gradeId("Class 1a"), name: expect.any(String) }]);
    expect((await call("GET", "/api/class-reports/texts/subjects", await signIn(outsider, [Permission.REPORT_READ]))).status).toBe(403);
  });

  it("lists the subjects of a class for the Subjects tab with the pillar and the role of each teacher, for whoever sees the class, with no permission of the reports", async () => {
    const asMath = await signIn(mathTeacher);
    const own = await call<{ subject: { id: string; name: string; pillar: string | null }; homeroom_held: boolean; source: string; writers: { person_id: string; name: string; role: string }[] }[]>("GET", `/api/classes/${await classId("Class 1a")}/subjects`, asMath);

    expect(own.status).toBe(200);
    const math = own.body.data!.find((row) => row.subject.name === testSubject("Math"))!;
    expect(math).toMatchObject({ homeroom_held: false, source: ReportSubjectSource.SUBJECT_TEACHER, subject: { pillar: null }, writers: [{ person_id: mathTeacher.sub, role: "SUBJECT_TEACHER" }] });
    const art = own.body.data!.find((row) => row.subject.name === testSubject("Art"))!;
    expect(art.source).toBe(ReportSubjectSource.HOMEROOM);
    expect(art.writers).toEqual([{ person_id: homeroom.sub, name: "Test Teacher", role: "HOMEROOM" }]);
    // Someone who does not see the class is refused.
    expect((await call("GET", `/api/classes/${await classId("Class 7a")}/subjects`, asMath)).status).toBe(403);
  });

  it("lets only who may manage the reports change the subjects of a grade, in their own unit, with subjects that exist and each once", async () => {
    const grade = await gradeId("Class 1a");
    const math = await subjectId("Math");
    expect((await call("PUT", `/api/grades/${grade}/subjects`, await signIn(homeroom), { subjects: [{ subject_id: math, scale: "EXPLORING" }] })).status).toBe(403);
    const manager = await signIn(people.create("report-manager-two"), [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION]);
    expect((await call("PUT", `/api/grades/${grade}/subjects`, manager, { subjects: [{ subject_id: crypto.randomUUID(), scale: "EXPLORING" }] })).status).toBe(400);
    expect((await call("PUT", `/api/grades/${grade}/subjects`, manager, { subjects: [{ subject_id: math, scale: "EXPLORING" }, { subject_id: math, scale: "BEGINNER" }] })).status).toBe(400);
    expect((await call("PUT", `/api/grades/${grade}/subjects`, manager, { subjects: [{ subject_id: math, scale: "EXPLORING" }], extra: 1 })).status).toBe(400);
    expect((await call("PUT", `/api/grades/${crypto.randomUUID()}/subjects`, manager, { subjects: [] })).status).toBe(404);
    const own = await signIn(people.create("report-manager-own"), [Permission.REPORT_READ, Permission.REPORT_MANAGE]);
    FakeCentral.grant(people.create("report-unitless").sub, { permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_MANAGE] });
    expect((await call("GET", `/api/grades/${grade}/subjects`, own)).status).toBe(403);
    expect((await call<GradeSubjectsResponse>("PUT", `/api/grades/${grade}/subjects`, manager, { subjects: [] })).body.data!.subjects).toEqual([]);
  });

  it("lists the grades the person manages with their subjects, and every subject, for the screen that sets them", async () => {
    const manager = await signIn(people.create("report-setup"), [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION]);
    const art = await subjectId("Art");
    const gradeOfClass = await gradeId("Class 1a");
    expect((await call("PUT", `/api/grades/${await gradeId("Class 1a")}/subjects`, manager, { subjects: [{ subject_id: art, scale: "EXPLORING" }] })).status).toBe(200);

    const res = await call<GradeSetupResponse>("GET", "/api/grades", manager);

    expect(res.status).toBe(200);
    const grade = res.body.data!.grades.find((row) => row.id === gradeOfClass)!;
    expect(grade.subjects).toEqual([{ id: art, name: testSubject("Art"), scale: "EXPLORING" }]);
    expect(res.body.data!.subjects.map((row) => row.name)).toEqual(expect.arrayContaining([testSubject("Art"), testSubject("Math")]));
    expect((await call("GET", "/api/grades", await signIn(homeroom))).status).toBe(403);
  });

  it("is seen only by a teacher of the class or whoever sees the classes of its unit", async () => {
    expect((await subjectsOf("Class 1a", await signIn(outsider))).status).toBe(403);
    expect((await subjectsOf("Class 1a", await signIn(mathTeacher))).status).toBe(200);
  });
});
