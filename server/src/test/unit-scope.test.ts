import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { CacheKey, cacheKey } from "../constants/cache";
import { AttendanceStatus, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { AttendanceAuditResponse } from "../model/attendance-audit-model";
import type { AttendanceOverviewResponse } from "../model/attendance-overview-model";
import type { ClassResponse } from "../model/class-model";
import type { MeResponse } from "../model/auth-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { addDays, lastSchoolDay, syncYearAroundToday } from "./attendance-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

// Unit access: without scope.organization the see-all permissions reach the user's own unit only.
const people = createPersonTracker();
const teacher = people.create("scope-teacher");
const headPrimary = people.create("scope-head-primary");
const headSecondary = people.create("scope-head-secondary");
const headNoUnit = people.create("scope-head-none");
const headUnknown = people.create("scope-head-unknown");
const headOrg = people.create("scope-head-org");
const managerPrimary = people.create("scope-manager");
const auditorPrimary = people.create("scope-auditor");
const auditorOrg = people.create("scope-auditor-org");
const teacherOfSecondary = people.create("scope-teacher-b");

const PRIMARY = centralId("primary");
const SECONDARY = centralId("secondary");
const SECONDARY_GRADE = { unit_id: SECONDARY, unit_name: "Secondary", grade_id: centralId("grade-7"), grade_name: "Grade 7" };
const READ = [Permission.USE, Permission.ATTENDANCE_READ, Permission.STUDENTS_READ_ALL];
const MANAGE = [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE];
const AUDIT = [Permission.USE, Permission.AUDIT_READ];

let classIds: Record<string, string> = {};
const id = (label: string) => classIds[label]!;

async function signIn(person: TestPerson, permissions: Permission[], unit?: string) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  if (unit) FakeCentral.employeeUnit(person.sub, unit);
  return hubCookie(person);
}

async function get<T>(url: string, cookie: string) {
  const res = await web.request(url, { headers: { cookie } });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const range = () => `from=${addDays(lastSchoolDay(), -6)}&to=${lastSchoolDay()}`;
const dayUrl = (label: string) => `/api/classes/${id(label)}/attendance?date=${lastSchoolDay()}`;
const ownClassIds = (items: { id: string }[]) => items.map((item) => item.id).filter((id) => Object.values(classIds).includes(id)).sort();
const bothClasses = () => Object.values(classIds).sort();

describe("unit access", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncYearAroundToday();
    FakeCentral.classes([centralClass("a"), centralClass("b", SECONDARY_GRADE)]);
    FakeCentral.assignments([
      centralAssignment("a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(teacher.email, "hr", teacher.sub) }),
      centralAssignment("b", {
        role: TeacherRole.HOMEROOM,
        subject: null,
        workforce_member: memberFor(teacherOfSecondary.email, "hr-b", teacherOfSecondary.sub),
      }),
    ]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([
      centralStudent("ana"),
      centralStudent("bo", { current_class_id: centralId("b"), current_class: "Class b" }),
    ]);
    await StudentSyncService.syncStudents();
    classIds = Object.fromEntries((await findTestClasses()).map((klass) => [klass.name.slice(-1), klass.id]));

    const students = await prismaClient.student.findMany({ where: { central_id: { in: [centralId("ana"), centralId("bo")] } } });
    const studentId = Object.fromEntries(students.map((student) => [student.nick_name, student.id]));
    const submit = async (person: TestPerson, label: string, studentId: string) => {
      const cookie = await signIn(person, [Permission.USE, Permission.ATTENDANCE_RECORD], person === teacher ? PRIMARY : SECONDARY);
      const res = await web.request(`/api/classes/${id(label)}/attendance`, {
        method: "PUT",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ date: lastSchoolDay(), expected_version: "0", records: [{ student_id: studentId, status: AttendanceStatus.PRESENT }] }),
      });
      expect(res.status).toBe(200);
    };
    await submit(teacher, "a", studentId.ana!);
    await submit(teacherOfSecondary, "b", studentId.bo!);
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  describe("class list", () => {
    it("shows the own unit only", async () => {
      const res = await get<ClassResponse[]>("/api/classes", await signIn(headPrimary, READ, PRIMARY));
      expect(ownClassIds(res.body.data!)).toEqual([id("a")]);
    });

    it("shows another unit to the people of that unit", async () => {
      const res = await get<ClassResponse[]>("/api/classes", await signIn(headSecondary, READ, SECONDARY));
      expect(ownClassIds(res.body.data!)).toEqual([id("b")]);
    });

    it("shows every unit with scope.organization, while still reading the employee name", async () => {
      const res = await get<ClassResponse[]>("/api/classes", await signIn(headOrg, [...READ, Permission.SCOPE_ORGANIZATION]));
      expect(ownClassIds(res.body.data!)).toEqual(bothClasses());
      expect(FakeCentral.employeeHits(headOrg.sub)).toBe(1);
    });

    it("shows nothing for a person who is not an employee", async () => {
      const res = await get<ClassResponse[]>("/api/classes", await signIn(headNoUnit, READ));
      expect(ownClassIds(res.body.data!)).toEqual([]);
    });

    it("keeps the classes a teacher teaches, whatever their unit", async () => {
      const res = await get<ClassResponse[]>("/api/classes", await signIn(teacherOfSecondary, [Permission.USE, Permission.ATTENDANCE_RECORD], PRIMARY));
      expect(ownClassIds(res.body.data!)).toEqual(bothClasses());
    });
  });

  describe("one class", () => {
    it("lists the students of the own unit and refuses another", async () => {
      const cookie = await signIn(headPrimary, READ, PRIMARY);
      expect((await get(`/api/classes/${id("a")}/students`, cookie)).status).toBe(200);
      expect((await get(`/api/classes/${id("b")}/students`, cookie)).status).toBe(403);
    });

    it("shows the day of the own unit and refuses another", async () => {
      const cookie = await signIn(headPrimary, READ, PRIMARY);
      expect((await get(dayUrl("a"), cookie)).status).toBe(200);
      expect((await get(dayUrl("b"), cookie)).status).toBe(403);
    });

    it("limits the manage permission to the own unit too", async () => {
      const cookie = await signIn(managerPrimary, MANAGE, PRIMARY);
      expect((await get(dayUrl("a"), cookie)).status).toBe(200);
      expect((await get(dayUrl("b"), cookie)).status).toBe(403);
    });

    it("limits the recap to the own unit", async () => {
      const cookie = await signIn(headPrimary, READ, PRIMARY);
      expect((await get(`/api/classes/${id("a")}/attendance/recap?${range()}`, cookie)).status).toBe(200);
      expect((await get(`/api/classes/${id("b")}/attendance/recap?${range()}`, cookie)).status).toBe(403);
    });

    it("lets scope.organization see every unit", async () => {
      const cookie = await signIn(headOrg, [...READ, Permission.SCOPE_ORGANIZATION]);
      expect((await get(dayUrl("b"), cookie)).status).toBe(200);
    });

    it("keeps the teacher of a class in another unit", async () => {
      const cookie = await signIn(teacherOfSecondary, [Permission.USE, Permission.ATTENDANCE_RECORD], PRIMARY);
      expect((await get(dayUrl("b"), cookie)).status).toBe(200);
    });
  });

  describe("overview and audit", () => {
    const overviewRows = async (cookie: string) =>
      ownClassIds((await get<AttendanceOverviewResponse>(`/api/attendance/overview?${range()}`, cookie)).body.data!.classes.map((row) => row.class));
    const auditClasses = async (cookie: string) => {
      const res = await get<AttendanceAuditResponse>(`/api/attendance/audit?${range()}`, cookie);
      return ownClassIds(res.body.data!.items.map((item) => item.class));
    };

    it("counts the own unit only in the overview and its summary", async () => {
      const cookie = await signIn(headPrimary, READ, PRIMARY);
      expect(await overviewRows(cookie)).toEqual([id("a")]);
      const { summary } = (await get<AttendanceOverviewResponse>(`/api/attendance/overview?${range()}`, cookie)).body.data!;
      expect(summary.student_count).toBeLessThanOrEqual(1);
    });

    it("counts every unit in the overview with scope.organization", async () => {
      expect(await overviewRows(await signIn(headOrg, [...READ, Permission.SCOPE_ORGANIZATION]))).toEqual(bothClasses());
    });

    it("shows the changes of the own unit only in the audit log", async () => {
      expect(await auditClasses(await signIn(auditorPrimary, AUDIT, PRIMARY))).toEqual([id("a")]);
    });

    it("keeps the class filter of the audit log inside the unit", async () => {
      const cookie = await signIn(auditorPrimary, AUDIT, PRIMARY);
      const res = await get<AttendanceAuditResponse>(`/api/attendance/audit?${range()}&class_id=${id("b")}`, cookie);
      expect(res.body.data!.items.filter((item) => item.class.id === id("b"))).toEqual([]);
    });

    it("shows every unit in the audit log with scope.organization", async () => {
      expect(await auditClasses(await signIn(auditorOrg, [...AUDIT, Permission.SCOPE_ORGANIZATION]))).toEqual(bothClasses());
    });
  });

  describe("the unit from Central", () => {
    it("keeps the stored unit when Central cannot answer", async () => {
      await signIn(headUnknown, READ, PRIMARY);
      expect((await get("/api/auth/me", await signIn(headUnknown, READ, PRIMARY))).status).toBe(200);

      FakeCentral.employeeFails(headUnknown.sub);
      const cookie = await signIn(headUnknown, READ);
      expect(ownClassIds((await get<ClassResponse[]>("/api/classes", cookie)).body.data!)).toEqual([id("a")]);
    });

    it("lets a person in without a unit and shows them nothing", async () => {
      const person = people.create("scope-fresh");
      FakeCentral.employeeFails(person.sub);
      const cookie = await signIn(person, READ);
      expect((await get("/api/auth/me", cookie)).status).toBe(200);
      expect(ownClassIds((await get<ClassResponse[]>("/api/classes", cookie)).body.data!)).toEqual([]);
    });

    it("forgets the unit when Central says the person is no employee", async () => {
      await get("/api/auth/me", await signIn(headPrimary, READ, PRIMARY));
      FakeCentral.employeeFails(headPrimary.sub, 404);
      const cookie = await signIn(headPrimary, READ);
      expect(ownClassIds((await get<ClassResponse[]>("/api/classes", cookie)).body.data!)).toEqual([]);
    });

    it("does not send the unit to the client", async () => {
      const res = await get<MeResponse>("/api/auth/me", await signIn(headPrimary, READ, PRIMARY));
      expect(Object.keys(res.body.data!)).not.toContain("unit_central_id");
    });
  });
});
