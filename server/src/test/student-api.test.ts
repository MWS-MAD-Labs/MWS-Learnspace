import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { randomUUID } from "node:crypto";
import { web } from "../application/web";
import { AcademicErrorMessage } from "../constants/academic";
import { AuthErrorMessage } from "../constants/auth";
import { CacheKey, cacheKey } from "../constants/cache";
import { redis } from "../lib/redis";
import type { StudentResponse } from "../model/student-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { SupportSyncService } from "../service/support-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralSpecialEducation, centralStudent, centralSupport } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const teacher = people.create("roster-teacher");
const coordinator = people.create("roster-coordinator");

let classIds: Record<string, string> = {};

const studentsUrl = (classId: string) => `/api/classes/${classId}/students`;

async function get(url: string, cookie?: string) {
  const res = await web.request(url, { headers: cookie ? { cookie } : {} });
  return { status: res.status, body: (await res.json()) as { data?: StudentResponse[]; errors?: string } };
}

async function signIn(person: TestPerson, permissions: Permission[] = [Permission.USE]) {
  FakeCentral.grant(person.sub, { permissions });
  return hubCookie(person);
}

describe("GET /api/classes/:id/students", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("gone")]);
    await ClassSyncService.syncClasses();

    FakeCentral.classes([centralClass("a"), centralClass("b")]);
    FakeCentral.assignments([centralAssignment("a", { workforce_member: memberFor(teacher.email, "roster", teacher.sub) })]);
    await ClassSyncService.syncClasses();

    FakeCentral.students([centralStudent("left")]);
    await StudentSyncService.syncStudents();
    FakeCentral.students([
      centralStudent("zed", { full_name: "Zed Pratama" }),
      centralStudent("ana", { full_name: "Ana Lestari" }),
      centralStudent("budi", { current_class_id: centralId("b") }),
    ]);
    FakeCentral.specialEducation([centralSpecialEducation("ana"), centralSpecialEducation("budi")]);
    await StudentSyncService.syncStudents();
    FakeCentral.supports([centralSupport("ana", "se-a"), centralSupport("budi", "se-a")]);
    await SupportSyncService.syncSupports();

    classIds = Object.fromEntries((await findTestClasses()).map((klass) => [klass.name.replace("Class ", ""), klass.id]));
  });

  afterEach(async () => {
    await Promise.all(Object.values(classIds).map((id) => redis.del(cacheKey(CacheKey.ACADEMIC_STUDENTS, id))));
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.resetSupports();
    FakeCentral.specialEducation([]);
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("returns 401 without a Hub cookie", async () => {
    expect(await get(studentsUrl(classIds.a!))).toEqual({ status: 401, body: { errors: AuthErrorMessage.UNAUTHORIZED } });
  });

  it("returns 403 without learnspace access", async () => {
    expect((await get(studentsUrl(classIds.a!), await signIn(people.create("roster-denied"), []))).status).toBe(403);
  });

  it("returns 400 for an id that is not a uuid", async () => {
    expect(await get(studentsUrl("not-a-uuid"), await signIn(teacher))).toEqual({
      status: 400,
      body: { errors: AcademicErrorMessage.INVALID_CLASS_ID },
    });
  });

  it.each([
    ["an unknown class", () => randomUUID()],
    ["an inactive class", () => classIds.gone!],
  ])("returns 404 for %s", async (_, classId) => {
    expect(await get(studentsUrl(classId()), await signIn(coordinator, [Permission.USE, Permission.SCOPE_ORGANIZATION, Permission.STUDENTS_READ_ALL]))).toEqual({
      status: 404,
      body: { errors: AcademicErrorMessage.CLASS_NOT_FOUND },
    });
  });

  it("lists active students of the teacher's class by name", async () => {
    const res = await get(studentsUrl(classIds.a!), await signIn(teacher));

    expect(res.status).toBe(200);
    expect(res.body.data!.map((student) => student.full_name)).toEqual(["Ana Lestari", "Zed Pratama"]);
    expect(Object.keys(res.body.data![0]!).sort()).toEqual([
      "email",
      "full_name",
      "gender",
      "grade",
      "id",
      "nick_name",
      "nis",
      "support_teachers",
    ]);
    expect(res.body.data![0]).toMatchObject({ email: "ana@millennia21.id", gender: "FEMALE", grade: { name: "Grade 1" } });
  });

  it("names the special education teacher of each student", async () => {
    const res = await get(studentsUrl(classIds.a!), await signIn(teacher));

    expect(res.body.data!.map((student) => student.support_teachers.map((support) => support.name))).toEqual([
      ["Teacher se-a"],
      [],
    ]);
  });

  it("refuses a teacher of another class", async () => {
    expect(await get(studentsUrl(classIds.b!), await signIn(teacher))).toEqual({
      status: 403,
      body: { errors: AuthErrorMessage.ACCESS_DENIED },
    });
  });

  it("refuses someone with access to Learnspace but no class", async () => {
    expect((await get(studentsUrl(classIds.a!), await signIn(people.create("roster-none")))).status).toBe(403);
  });

  it("lets read-all see any class", async () => {
    const res = await get(studentsUrl(classIds.b!), await signIn(coordinator, [Permission.USE, Permission.SCOPE_ORGANIZATION, Permission.STUDENTS_READ_ALL]));

    expect(res.body.data!.map((student) => student.nick_name)).toEqual(["budi"]);
  });

  it("checks access even when the list is cached", async () => {
    await get(studentsUrl(classIds.a!), await signIn(teacher));
    expect(await redis.exists(cacheKey(CacheKey.ACADEMIC_STUDENTS, classIds.a!))).toBe(1);

    expect((await get(studentsUrl(classIds.a!), await signIn(people.create("roster-cached")))).status).toBe(403);
  });

  it("does not expose Central ids", async () => {
    const res = await get(studentsUrl(classIds.a!), await signIn(teacher));
    expect(JSON.stringify(res.body)).not.toContain(centralId("ana"));
  });
});
