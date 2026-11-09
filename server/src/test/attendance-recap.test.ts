import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { AttendanceErrorMessage } from "../constants/attendance";
import { CacheKey, cacheKey } from "../constants/cache";
import { LIMITS } from "../constants/limits";
import { AttendanceStatus, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import { NOT_RECORDED, type AttendanceRecapResponse } from "../model/attendance-recap-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { SupportSyncService } from "../service/support-sync-service";
import { addCalendarMonthsClamped, isWeekday } from "../utils/date";
import { centralId } from "./academic-fixtures";
import { addDays, beforeYear, lastSchoolDay, nextSchoolDay, previousSchoolDay, syncYearAroundToday } from "./attendance-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralSpecialEducation, centralStudent, centralSupport } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("recap-homeroom");
const seTeacher = people.create("recap-se");
const outsider = people.create("recap-outsider");

let classId = "";
let studentIds: Record<string, string> = {};

async function signIn(person: TestPerson, permissions: Permission[] = [Permission.USE, Permission.ATTENDANCE_RECORD]) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  return hubCookie(person);
}

async function recap(query: string, cookie: string) {
  const res = await web.request(`/api/classes/${classId}/attendance/recap?${query}`, { headers: { cookie } });
  return { status: res.status, body: (await res.json()) as { data?: AttendanceRecapResponse; errors?: string } };
}

async function submit(date: string, records: unknown[]) {
  const cookie = await signIn(homeroom);
  const day = await web.request(`/api/classes/${classId}/attendance?date=${date}`, { headers: { cookie } });
  const version = ((await day.json()) as { data: { version: string } }).data.version;
  const res = await web.request(`/api/classes/${classId}/attendance`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ date, expected_version: version, records }),
  });
  expect(res.status).toBe(200);
}

const from = () => addDays(lastSchoolDay(), -6);
const range = () => `from=${from()}&to=${lastSchoolDay()}`;

describe("GET /api/classes/:id/attendance/recap", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncYearAroundToday();
    FakeCentral.classes([centralClass("a")]);
    FakeCentral.assignments([
      centralAssignment("a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "hr", homeroom.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([centralStudent("zed", { full_name: "Zed" }), centralStudent("ana", { full_name: "Ana" })]);
    FakeCentral.specialEducation([centralSpecialEducation("ana")]);
    await StudentSyncService.syncStudents();
    const support = centralSupport("ana", "se");
    FakeCentral.supports([{ ...support, workforce_member: { ...support.workforce_member, person_id: seTeacher.sub } }]);
    await SupportSyncService.syncSupports();

    classId = (await findTestClasses())[0]!.id;
    const students = await prismaClient.student.findMany({ where: { central_id: { in: [centralId("ana"), centralId("zed")] } } });
    studentIds = Object.fromEntries(students.map((student) => [student.nick_name, student.id]));

    await submit(previousSchoolDay(), [{ student_id: studentIds.ana, status: AttendanceStatus.SICK, notes: "Flu" }]);
    await submit(lastSchoolDay(), [{ student_id: studentIds.ana, status: AttendanceStatus.PRESENT }]);
  });

  afterAll(async () => {
    FakeCentral.resetSupports();
    FakeCentral.specialEducation([]);
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("lists the school days without weekends and each student's status per day", async () => {
    const res = await recap(range(), await signIn(homeroom));

    expect(res.status).toBe(200);
    expect(res.body.data!.school_days).toHaveLength(5);
    expect(res.body.data!.school_days.every(isWeekday)).toBe(true);
    const [ana, zed] = res.body.data!.students;
    const dayIndex = (date: string) => res.body.data!.school_days.indexOf(date);
    expect(ana!.student.full_name).toBe("Ana");
    expect(ana!.days[dayIndex(previousSchoolDay())]).toBe(AttendanceStatus.SICK);
    expect(ana!.days[dayIndex(lastSchoolDay())]).toBe(AttendanceStatus.PRESENT);
    expect(ana!.totals).toMatchObject({ [AttendanceStatus.PRESENT]: 1, [AttendanceStatus.SICK]: 1, [NOT_RECORDED]: 3 });
    expect(ana!.attendance_rate).toBe(50);
    expect(zed!.days.every((day) => day === null)).toBe(true);
    expect(zed!.attendance_rate).toBeNull();
  });

  it("counts late as attending in the rate", async () => {
    const res = await recap(`from=${lastSchoolDay()}&to=${lastSchoolDay()}`, await signIn(homeroom));
    expect(res.body.data!.students[0]!.attendance_rate).toBe(100);
  });

  it("shows a special education teacher only their students", async () => {
    const res = await recap(range(), await signIn(seTeacher));
    expect(res.body.data!.students.map((row) => row.student.full_name)).toEqual(["Ana"]);
  });

  it("refuses someone who does not teach the class", async () => {
    expect((await recap(range(), await signIn(outsider))).status).toBe(403);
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
    expect(await recap(query(), await signIn(homeroom))).toEqual({ status: 400, body: { errors: message } });
  });

  it.each([
    ["a missing end", () => `from=${lastSchoolDay()}`],
    ["an extra field", () => `${range()}&student_id=x`],
  ])("returns 400 for %s", async (_, query) => {
    expect((await recap(query(), await signIn(homeroom))).status).toBe(400);
  });
});
