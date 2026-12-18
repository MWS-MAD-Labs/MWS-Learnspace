import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { centralAssignment, centralClass, deleteAllTestData, findTestAssignments, findTestClasses, findTestSubjects, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("merge-homeroom");
const mathTeacher = people.create("merge-math");
const MONTH = "2026-11";

async function call<T>(method: "GET" | "POST" | "PUT", url: string, cookie: string, body?: unknown) {
  const res = await web.request(url, { method, headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const signIn = (person: TestPerson, permissions: Permission[]) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};

const named = (name: string) => prismaClient.subject.findFirstOrThrow({ where: { name: testSubject(name) } });
const makeSubject = (name: string) => prismaClient.subject.create({ data: { name_key: testSubject(name).toLowerCase(), name: testSubject(name), synced_at: new Date() } });
const sync = () => ClassSyncService.syncClasses();

describe("merging a subject into another", () => {
  let manager: string;

  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "merge-homeroom", homeroom.sub) }),
      centralAssignment("1a", { subject: testSubject("Math"), workforce_member: memberFor(mathTeacher.email, "merge-math", mathTeacher.sub) }),
    ]);
    await sync();
    manager = await signIn(people.create("merge-manager"), [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION]);
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  const merge = async (from: string, into: string, cookie = manager, extra: object = {}) => call("POST", `/api/subjects/${from}/merge`, cookie, { into_id: into, ...extra });

  it("moves the assignments, the grades and the report sections to the subject that stays, and the one that is written wins a report that has both", async () => {
    const klass = (await findTestClasses())[0]!;
    const math = await named("Math");
    const target = await makeSubject("Mathematics");
    await prismaClient.gradeSubject.createMany({ data: [{ grade_id: klass.grade_id, subject_id: math.id, scale: "EXPLORING" }, { grade_id: klass.grade_id, subject_id: target.id, scale: "BEGINNER" }] });
    // The grade has both, so the report has a section for both, and only the old one is written.
    const reading = await call<{ subjects: { subject: { id: string } }[] }>("GET", `/api/classes/${klass.id}/monthly-reports/${MONTH}`, await signIn(homeroom, [Permission.REPORT_READ, Permission.REPORT_WRITE]));
    expect(reading.status).toBe(200);
    const reportRow = await prismaClient.classReport.findFirstOrThrow({ where: { class_id: klass.id } });
    await prismaClient.classReportSubject.updateMany({ where: { report_id: reportRow.id, subject_id: math.id }, data: { focus: "Fractions" } });

    const res = await merge(math.id, target.id);

    expect(res.status).toBe(200);
    expect(await prismaClient.subject.findUnique({ where: { id: math.id } })).toBeNull();
    expect((await findTestAssignments()).find((row) => row.role === TeacherRole.SUBJECT_TEACHER)!.subject_id).toBe(target.id);
    // The grade had both, so it keeps the subject that stays as it was.
    expect(await prismaClient.gradeSubject.findMany({ where: { grade_id: klass.grade_id }, select: { subject_id: true, scale: true } })).toEqual([{ subject_id: target.id, scale: "BEGINNER" }]);
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: reportRow.id } });
    expect(sections).toHaveLength(1);
    expect(sections[0]).toMatchObject({ subject_id: target.id, subject_name: target.name, focus: "Fractions" });
  });

  it("makes the next sync, which still sends the old subject, land on the subject that stays", async () => {
    const target = await named("Mathematics");
    expect(await prismaClient.subjectAlias.count({ where: { subject_id: target.id, name_key: testSubject("Math").toLowerCase() } })).toBe(1);

    const result = await sync();

    expect(result).toMatchObject({ summary: { subjects_created: 0, assignments_created: 0, assignments_deleted: 0 } });
    expect((await findTestSubjects()).map((subject) => subject.name)).toEqual([testSubject("Mathematics")]);
  });

  it("refuses to merge a subject into itself, an unknown subject, and anything but the subject to merge into", async () => {
    const target = await named("Mathematics");
    const other = await makeSubject("Other");
    expect((await merge(target.id, target.id)).status).toBe(400);
    expect((await merge(target.id, crypto.randomUUID())).status).toBe(404);
    expect((await merge(crypto.randomUUID(), target.id)).status).toBe(404);
    expect((await merge(other.id, target.id, manager, { extra: 1 })).status).toBe(400);
    expect((await call("POST", `/api/subjects/${other.id}/merge`, manager, {})).status).toBe(400);
    expect(await prismaClient.subject.findUnique({ where: { id: other.id } })).not.toBeNull();
  });

  it("is for whoever manages the reports", async () => {
    const target = await named("Mathematics");
    const other = await named("Other");

    expect((await merge(other.id, target.id, await signIn(people.create("merge-reader"), [Permission.REPORT_READ]))).status).toBe(403);
    expect(await prismaClient.subject.findUnique({ where: { id: other.id } })).not.toBeNull();
  });
});

describe("marking a subject as written per religion", () => {
  let manager: string;

  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "merge-homeroom", homeroom.sub) })]);
    await sync();
    manager = await signIn(people.create("religion-manager"), [Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION]);
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  const mark = (id: string, body: unknown, cookie = manager) => call<{ id: string; by_religion: boolean }>("PUT", `/api/subjects/${id}/by-religion`, cookie, body);

  it("sets and clears the flag, which a sync of Central leaves as it is", async () => {
    const religion = await makeSubject("Religion");

    const set = await mark(religion.id, { by_religion: true });
    expect(set.status).toBe(200);
    expect(set.body.data).toMatchObject({ id: religion.id, by_religion: true });
    await sync();
    expect((await named("Religion")).by_religion).toBe(true);

    expect((await mark(religion.id, { by_religion: false })).body.data?.by_religion).toBe(false);
    expect((await named("Religion")).by_religion).toBe(false);
  });

  it("refuses an unknown subject and a body that is not only the flag", async () => {
    const religion = await named("Religion");
    expect((await mark(crypto.randomUUID(), { by_religion: true })).status).toBe(404);
    expect((await mark("not-an-id", { by_religion: true })).status).toBe(400);
    expect((await mark(religion.id, { by_religion: "yes" })).status).toBe(400);
    expect((await mark(religion.id, { by_religion: true, extra: 1 })).status).toBe(400);
    expect((await mark(religion.id, {})).status).toBe(400);
  });

  it("is for whoever manages the reports", async () => {
    const religion = await named("Religion");
    expect((await mark(religion.id, { by_religion: true }, await signIn(people.create("religion-reader"), [Permission.REPORT_READ]))).status).toBe(403);
    expect((await named("Religion")).by_religion).toBe(false);
  });
});
