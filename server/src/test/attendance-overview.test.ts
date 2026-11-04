import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { AttendanceErrorMessage } from "../constants/attendance";
import { LIMITS } from "../constants/limits";
import { CacheKey, cacheKey } from "../constants/cache";
import { AttendanceStatus, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import { NOT_RECORDED } from "../model/attendance-recap-model";
import type { AttendanceOverviewResponse } from "../model/attendance-overview-model";
import { Permission } from "../permissions";
import { addCalendarMonthsClamped, schoolDaysBetween } from "../utils/date";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralId } from "./academic-fixtures";
import { addDays, beforeYear, lastSchoolDay, nextSchoolDay, previousSchoolDay, syncYearAroundToday, today } from "./attendance-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("overview-homeroom");
const reader = people.create("overview-reader");
const manager = people.create("overview-manager");
const supporter = people.create("overview-supporter");
const stranger = people.create("overview-stranger");
const zedSupporter = people.create("overview-zed-supporter");

let classIds: Record<string, string> = {};

async function signIn(person: TestPerson, permissions: Permission[]) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  return hubCookie(person);
}

async function overview(query: string, cookie?: string) {
  const res = await web.request(`/api/attendance/overview?${query}`, { headers: cookie ? { cookie } : {} });
  return { status: res.status, body: (await res.json()) as { data?: AttendanceOverviewResponse; errors?: string } };
}

const idsOf = async (label: string) => {
  const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classIds[label]! }, include: { grade: true } });
  return { unit: klass.grade.unit_id!, grade: klass.grade_id };
};
const range = () => `from=${addDays(lastSchoolDay(), -6)}&to=${lastSchoolDay()}`;
const READ = [Permission.USE, Permission.SCOPE_ORGANIZATION, Permission.ATTENDANCE_READ];

describe("GET /api/attendance/overview", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncYearAroundToday();
    FakeCentral.classes([
      centralClass("a"),
      centralClass("b"),
      centralClass("c", { unit_id: centralId("secondary"), unit_name: "Secondary", grade_id: centralId("grade-7"), grade_name: "Grade 7" }),
    ]);
    FakeCentral.assignments([
      centralAssignment("a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "hr", homeroom.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([
      centralStudent("ana"),
      centralStudent("zed"),
      centralStudent("bo"),
      centralStudent("cy", { current_class_id: centralId("b"), current_class: "Class b" }),
      centralStudent("dee", { current_class_id: centralId("c"), current_class: "Class c", current_grade_id: centralId("grade-7"), current_grade: "Grade 7" }),
    ]);
    await StudentSyncService.syncStudents();
    classIds = Object.fromEntries((await findTestClasses()).map((klass) => [klass.name.slice(-1), klass.id]));

    const students = await prismaClient.student.findMany({ where: { central_id: { in: [centralId("ana"), centralId("zed")] } } });
    const id = Object.fromEntries(students.map((student) => [student.nick_name, student.id]));
    const cookie = await signIn(homeroom, [Permission.USE, Permission.ATTENDANCE_RECORD]);
    const submit = async (date: string, records: unknown[]) => {
      const res = await web.request(`/api/classes/${classIds.a}/attendance`, {
        method: "PUT",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ date, expected_version: "0", records }),
      });
      expect(res.status).toBe(200);
    };
    await submit(lastSchoolDay(), [
      { student_id: id.ana, status: AttendanceStatus.PRESENT },
      { student_id: id.zed, status: AttendanceStatus.SICK, notes: "Flu" },
    ]);
    await submit(previousSchoolDay(), [{ student_id: id.ana, status: AttendanceStatus.UNEXCUSED_ABSENCE }]);
    // Before the period, which the overview must not count.
    await submit(addDays(lastSchoolDay(), -14), [{ student_id: id.ana, status: AttendanceStatus.PRESENT }]);
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  const rowOf = (data: AttendanceOverviewResponse, label: string) => data.classes.find((row) => row.class.id === classIds[label])!;

  it("counts each status over the period and what was never recorded", async () => {
    const res = await overview(range(), await signIn(reader, READ));

    expect(res.status).toBe(200);
    expect(res.body.data!.school_days).toBe(5);
    const row = rowOf(res.body.data!, "a");
    expect(row.class.grade_name).toBe("Grade 1");
    expect(row.student_count).toBe(3);
    expect(row.totals).toEqual({
      [AttendanceStatus.PRESENT]: 1,
      [AttendanceStatus.LATE]: 0,
      [AttendanceStatus.SICK]: 1,
      [AttendanceStatus.EXCUSED_ABSENCE]: 0,
      [AttendanceStatus.UNEXCUSED_ABSENCE]: 1,
      [NOT_RECORDED]: 12,
    });
    expect(row.attendance_rate).toBe(33.3);
  });

  it("shows a class nobody has recorded with no rate", async () => {
    const row = rowOf((await overview(range(), await signIn(reader, READ))).body.data!, "b");

    expect([row.student_count, row.attendance_rate]).toEqual([1, null]);
    expect(row.totals[NOT_RECORDED]).toBe(5);
  });

  it("counts only the days inside the period", async () => {
    const single = `from=${lastSchoolDay()}&to=${lastSchoolDay()}`;
    const row = rowOf((await overview(single, await signIn(reader, READ))).body.data!, "a");

    expect(row.totals).toMatchObject({ [AttendanceStatus.PRESENT]: 1, [AttendanceStatus.SICK]: 1, [AttendanceStatus.UNEXCUSED_ABSENCE]: 0, [NOT_RECORDED]: 1 });
  });

  it("adds the classes up in the summary", async () => {
    const data = (await overview(range(), await signIn(reader, READ))).body.data!;

    expect(data.summary.student_count).toBe(data.classes.reduce((sum, row) => sum + row.student_count, 0));
    for (const key of Object.keys(data.summary.totals) as (keyof typeof data.summary.totals)[]) {
      expect(data.summary.totals[key]).toBe(data.classes.reduce((sum, row) => sum + row.totals[key], 0));
    }
  });

  it("returns scoped class, student, homeroom, and SE teacher counts", async () => {
    const data = (await overview(range(), await signIn(reader, READ))).body.data!;
    expect(data.scope.classes).toBe(data.classes.length);
    expect(data.scope.students).toBeGreaterThanOrEqual(4);
    expect(data.scope.homeroom_teachers).toBe(1);
    expect(data.scope.se_teachers).toBe(0);
  });

  it("returns a school summary for each school day", async () => {
    const data = (await overview(range(), await signIn(reader, READ))).body.data!;
    const latest = data.daily.find((day) => day.date === lastSchoolDay())!;

    expect(data.daily.map((day) => day.date)).toEqual(schoolDaysBetween(addDays(lastSchoolDay(), -6), lastSchoolDay()));
    expect(latest.totals).toMatchObject({ [AttendanceStatus.PRESENT]: 1, [AttendanceStatus.SICK]: 1, [NOT_RECORDED]: 3 });
    expect(latest.attendance_rate).toBe(50);
  });


  describe("unit and grade filters", () => {
    const rows = async (extra: string) => {
      const res = await overview(`${range()}${extra}`, await signIn(reader, READ));
      return { res, labels: res.body.data?.classes.map((row) => row.class.id).filter((id) => Object.values(classIds).includes(id)).map((id) => Object.keys(classIds).find((label) => classIds[label] === id)) };
    };

    it("narrows the classes, the summary and every day to one unit", async () => {
      const { labels, res } = await rows(`&unit_id=${(await idsOf("c")).unit}`);

      expect(labels).toEqual(["c"]);
      const data = res.body.data!;
      expect(data.summary.student_count).toBe(1);
      expect(data.daily.reduce((sum, day) => sum + day.totals[NOT_RECORDED], 0)).toBe(data.summary.totals[NOT_RECORDED]);
      expect(data.daily.every((day) => day.totals[AttendanceStatus.PRESENT] === 0)).toBe(true);
    });

    it("narrows to one grade, and unit and grade together", async () => {
      expect((await rows(`&grade_id=${(await idsOf("a")).grade}`)).labels).toEqual(["a", "b"]);
      expect((await rows(`&unit_id=${(await idsOf("a")).unit}&grade_id=${(await idsOf("a")).grade}`)).labels).toEqual(["a", "b"]);
      expect((await rows(`&unit_id=${(await idsOf("a")).unit}&grade_id=${(await idsOf("c")).grade}`)).labels).toEqual([]);
    });

    it("shows nothing for a unit that has no classes", async () => {
      const { labels, res } = await rows(`&unit_id=${randomUUID()}`);
      expect([res.status, labels, res.body.data!.summary.student_count, res.body.data!.daily.length]).toEqual([200, [], 0, 5]);
    });

    it("never widens what the user may see", async () => {
      FakeCentral.employeeUnit(manager.sub, centralId("primary"));
      const cookie = await signIn(manager, [Permission.USE, Permission.ATTENDANCE_READ]);
      const res = await overview(`${range()}&unit_id=${(await idsOf("c")).unit}`, cookie);

      expect(res.status).toBe(200);
      expect(res.body.data!.classes.filter((row) => Object.values(classIds).includes(row.class.id))).toEqual([]);
    });

    it.each([["a unit id that is not a uuid", "&unit_id=x"], ["a grade id that is not a uuid", "&grade_id=x"]])("refuses %s", async (_label, extra) => {
      expect((await overview(`${range()}${extra}`, await signIn(reader, READ))).status).toBe(400);
    });
  });

  it("is open to a manager, who also has read", async () => {
    const res = await overview(range(), await signIn(manager, [...READ, Permission.ATTENDANCE_MANAGE]));
    expect(res.status).toBe(200);
  });

  describe("a teacher without attendance.read", () => {
    const RECORD = [Permission.USE, Permission.ATTENDANCE_RECORD];

    it("gets the own class only, counted like the school view of that class", async () => {
      const mine = (await overview(range(), await signIn(homeroom, RECORD))).body.data!;
      const all = (await overview(range(), await signIn(reader, READ))).body.data!;

      expect(mine.classes.map((row) => row.class.id)).toEqual([classIds.a!]);
      expect(mine.classes[0]).toEqual(rowOf(all, "a"));
      expect(mine.summary.student_count).toBe(rowOf(all, "a").student_count);
      expect(mine.scope.classes).toBe(1);
      expect(mine.daily.length).toBe(all.daily.length);
    });

    it("gets only the supported student in a class they do not teach", async () => {
      const cy = await prismaClient.student.findFirstOrThrow({ where: { central_id: centralId("cy") } });
      await prismaClient.studentSupport.create({
        data: {
          student_id: cy.id,
          role: "SPECIAL_ED",
          member_type: "EMPLOYEE",
          member_central_id: "sup",
          member_person_id: supporter.sub,
          member_email: supporter.email,
          member_name: "Supporter",
          synced_at: new Date(),
        },
      });
      const data = (await overview(range(), await signIn(supporter, RECORD))).body.data!;

      expect(data.classes.map((row) => row.class.id)).toEqual([classIds.b!]);
      expect(data.classes[0]!.student_count).toBe(1);
      expect(data.summary.student_count).toBe(1);
    });

    it("counts only the supported student of a class with more students", async () => {
      const zed = await prismaClient.student.findFirstOrThrow({ where: { central_id: centralId("zed") } });
      await prismaClient.studentSupport.create({
        data: { student_id: zed.id, role: "SPECIAL_ED", member_type: "EMPLOYEE", member_central_id: "sup2", member_person_id: zedSupporter.sub, member_email: zedSupporter.email, member_name: "Zed Supporter", synced_at: new Date() },
      });
      const data = (await overview(range(), await signIn(zedSupporter, RECORD))).body.data!;

      expect(data.classes[0]!.student_count).toBe(1);
      expect(data.classes[0]!.totals.SICK).toBe(1);
      expect(data.classes[0]!.totals.PRESENT).toBe(0);
    });

    it("gets nothing when they teach and support no one, and stays out of other units", async () => {
      const data = (await overview(range(), await signIn(stranger, RECORD))).body.data!;

      expect(data.classes).toEqual([]);
      expect(data.summary.student_count).toBe(0);
    });

    it("is not widened by the unit filter", async () => {
      const unit = (await prismaClient.class.findUniqueOrThrow({ where: { id: classIds.c! }, include: { grade: true } })).grade.unit_id!;
      const data = (await overview(`${range()}&unit_id=${unit}`, await signIn(homeroom, RECORD))).body.data!;

      expect(data.classes).toEqual([]);
    });

    it("is refused without access, and for someone not signed in", async () => {
      expect((await overview(range(), await signIn(homeroom, []))).status).toBe(403);
      expect((await overview(range())).status).toBe(401);
    });
  });

  it.each([
    ["an end before the start", () => `from=${lastSchoolDay()}&to=${previousSchoolDay()}`, AttendanceErrorMessage.RANGE_ORDER],
    ["an end in the future", () => `from=${lastSchoolDay()}&to=${nextSchoolDay()}`, AttendanceErrorMessage.FUTURE_DATE],
    ["a start before the active year", () => `from=${beforeYear()}&to=${addDays(beforeYear(), 1)}`, AttendanceErrorMessage.OUTSIDE_YEAR],
    ["a range over three months", () => {
      const start = addDays(lastSchoolDay(), -100);
      return `from=${start}&to=${addDays(addCalendarMonthsClamped(start, LIMITS.RECAP_MONTHS_MAX), 1)}`;
    }, AttendanceErrorMessage.RANGE_TOO_LONG],
  ])("returns 400 for %s", async (_, query, message) => {
    expect(await overview(query(), await signIn(reader, READ))).toEqual({ status: 400, body: { errors: message } });
  });

  it.each([["no dates", ""], ["a missing end", `from=${lastSchoolDay()}`], ["an extra field", `${range()}&class_id=x`]])("returns 400 for %s", async (_, query) => {
    expect((await overview(query, await signIn(reader, READ))).status).toBe(400);
  });

  // Last, because it moves a student for the rest of the file.
  it("counts a student who moved in each class for the days spent there, and keeps the record where it was made", async () => {
    FakeCentral.students([
      centralStudent("ana"),
      centralStudent("zed", { current_class_id: centralId("b"), current_class: "Class b" }),
      centralStudent("bo"),
      centralStudent("cy", { current_class_id: centralId("b"), current_class: "Class b" }),
    ]);
    await StudentSyncService.syncStudents();

    const data = (await overview(range(), await signIn(reader, READ))).body.data!;

    // Zed was in class a up to yesterday, and in class b from today. The record made in a stays in a.
    const days = schoolDaysBetween(addDays(lastSchoolDay(), -6), lastSchoolDay());
    const yesterday = addDays(today(), -1);
    const zedInA = new Set([...days.filter((day) => day <= yesterday), lastSchoolDay()]).size;
    const zedInB = days.includes(today()) ? 1 : 0;
    const [a, b] = [rowOf(data, "a"), rowOf(data, "b")];
    expect([a.student_count, a.totals[AttendanceStatus.SICK]]).toEqual([3, 1]);
    expect(a.totals[NOT_RECORDED]).toBe(days.length * 2 + zedInA - 3);
    expect([b.student_count, b.totals[NOT_RECORDED]]).toEqual([2, days.length + zedInB]);
  });
});
