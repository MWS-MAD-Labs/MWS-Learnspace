import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { CacheKey, cacheKey } from "../constants/cache";
import { ObservationStatus, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { DirectoryStudentList, DirectoryTeacherList } from "../model/directory-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { SupportSyncService } from "../service/support-sync-service";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, memberFor, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralSpecialEducation, centralStudent, centralSupport } from "./student-fixtures";
import { createPersonTracker } from "./test-utils";

const people = createPersonTracker();
const admin = people.create("directory-admin");
const wide = people.create("directory-wide");
const teacher = people.create("directory-teacher");
const otherTeacher = people.create("directory-other");
const PRIMARY = centralId("primary");
const SECONDARY = centralId("secondary");

async function signIn(person: typeof admin, permissions: Permission[], unit: string | null) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  if (unit) FakeCentral.employeeUnit(person.sub, unit);
  return hubCookie(person);
}

async function get<T>(path: string, cookie: string) {
  const response = await web.request(path, { headers: { cookie } });
  return { status: response.status, body: (await response.json()) as { data?: T; errors?: string } };
}

describe("Directory API", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([
      centralClass("a", { unit_id: PRIMARY, unit_name: "Primary" }),
      centralClass("b", { unit_id: SECONDARY, unit_name: "Secondary", grade_id: centralId("grade-7"), grade_name: "Grade 7" }),
    ]);
    FakeCentral.assignments([
      centralAssignment("a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(teacher.email, "teacher", teacher.sub) }),
      centralAssignment("a", { role: TeacherRole.SUBJECT_TEACHER, subject: "English", workforce_member: memberFor(teacher.email, "teacher", teacher.sub) }),
      centralAssignment("b", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(otherTeacher.email, "other", otherTeacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([
      centralStudent("ana", { full_name: "Ana", current_class_id: centralId("a") }),
      centralStudent("budi", { full_name: "Budi", current_class_id: centralId("a") }),
      centralStudent("cici", { full_name: "Cici", current_class_id: centralId("b"), current_grade_id: centralId("grade-7") }),
      centralStudent("dana", { full_name: "Dana", current_class_id: null }),
    ]);
    FakeCentral.specialEducation([centralSpecialEducation("ana")]);
    await StudentSyncService.syncStudents();
    FakeCentral.supports([centralSupport("ana", "directory-teacher", { workforce_member: memberFor(teacher.email, "teacher", teacher.sub) })]);
    await SupportSyncService.syncSupports();
    const student = await prismaClient.student.findFirstOrThrow({ where: { central_id: centralId("ana") } });
    const user = await prismaClient.user.create({ data: { central_person_id: centralId("creator"), email: "creator@test.local", role: "Coordinator", permissions: [], entitlement_version: 1, last_login_at: new Date() } });
    const definition = await prismaClient.observationDefinition.create({ data: { key: centralId("directory-def"), version: 1, type: "FEDC", title: "Directory", body: { milestones: [{ id: 1, title: "One", items: [{ id: "q1", number: "1", text: "Question" }] }] }, created_by_id: user.id, published_at: new Date() } });
    await prismaClient.observationAssignment.create({ data: { student_id: student.id, definition_id: definition.id, assigned_to_person_id: teacher.sub, assigned_to_name: teacher.email, assigned_to_email: teacher.email, assigned_by_id: user.id, due_date: new Date("2020-01-01"), status: ObservationStatus.PENDING } });
  });

  afterAll(async () => {
    FakeCentral.resetStudents(); FakeCentral.resetSupports(); FakeCentral.resetClasses();
    await deleteAllTestData(); await people.cleanup();
  });

  it("requires directory.read", async () => {
    expect((await get("/api/directory/students", await signIn(admin, [Permission.USE], PRIMARY))).status).toBe(403);
  });

  it("lists only students in the admin unit and pages them", async () => {
    const cookie = await signIn(admin, [Permission.USE, Permission.DIRECTORY_READ], PRIMARY);
    const response = await get<DirectoryStudentList>("/api/directory/students?page=1&size=1", cookie);
    expect(response.status).toBe(200);
    expect(response.body.data?.items).toHaveLength(1);
    expect(response.body.data?.paging).toMatchObject({ total: 3, total_pages: 3 });
    expect((await get<DirectoryStudentList>("/api/directory/students?search=Budi", cookie)).body.data?.items.map((item) => item.full_name)).toEqual(["Budi"]);
  });

  it("lists teachers once with assignments, support count and workload", async () => {
    const cookie = await signIn(admin, [Permission.USE, Permission.DIRECTORY_READ], PRIMARY);
    const response = await get<DirectoryTeacherList>("/api/directory/teachers", cookie);
    expect(response.status).toBe(200);
    expect(response.body.data?.items).toHaveLength(1);
    expect(response.body.data?.items[0]).toMatchObject({ person_id: teacher.sub, supported_students: 1, waiting: 1, overdue: 1, completed: 0 });
    expect(response.body.data?.items[0]?.assignments).toHaveLength(2);
  });

  it("expands to every unit with scope.organization", async () => {
    const cookie = await signIn(wide, [Permission.USE, Permission.DIRECTORY_READ, Permission.SCOPE_ORGANIZATION], null);
    expect((await get<DirectoryStudentList>("/api/directory/students", cookie)).body.data?.paging.total).toBe(4);
    expect((await get<DirectoryTeacherList>("/api/directory/teachers", cookie)).body.data?.paging.total).toBe(2);
  });

  it("rejects unknown query fields", async () => {
    const cookie = await signIn(admin, [Permission.USE, Permission.DIRECTORY_READ], PRIMARY);
    expect((await get("/api/directory/students?x=1", cookie)).status).toBe(400);
  });
});
