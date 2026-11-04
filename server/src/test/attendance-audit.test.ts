import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { AttendanceChangeKind, AttendanceErrorMessage } from "../constants/attendance";
import { CacheKey, cacheKey } from "../constants/cache";
import { LIMITS } from "../constants/limits";
import { AttendanceStatus, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { AttendanceAuditResponse } from "../model/attendance-audit-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { addCalendarMonthsClamped } from "../utils/date";
import { centralId } from "./academic-fixtures";
import { addDays, lastSchoolDay, syncYearAroundToday, today } from "./attendance-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { APPROVER, correct } from "./correction-fixtures";
import { centralStudent } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("audit-homeroom");
const reader = people.create("audit-reader");
const manager = people.create("audit-manager");
const auditor = people.create("audit-auditor");
const approver = people.create("audit-approver");

const MANAGE = [Permission.USE, Permission.SCOPE_ORGANIZATION, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE];
const AUDIT = [Permission.USE, Permission.SCOPE_ORGANIZATION, Permission.AUDIT_READ];
let classIds: Record<string, string> = {};
let studentIds: Record<string, string> = {};

async function signIn(person: TestPerson, permissions: Permission[]) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  return hubCookie(person);
}

async function audit(query: string, cookie?: string) {
  const res = await web.request(`/api/attendance/audit?${query}`, { headers: cookie ? { cookie } : {} });
  return { status: res.status, body: (await res.json()) as { data?: AttendanceAuditResponse; errors?: string } };
}

async function putDay(classId: string, date: string, cookie: string, records: unknown[]) {
  const day = await web.request(`/api/classes/${classId}/attendance?date=${date}`, { headers: { cookie } });
  const version = ((await day.json()) as { data: { version: string } }).data.version;
  const res = await web.request(`/api/classes/${classId}/attendance`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ date, expected_version: version, records }),
  });
  expect(res.status).toBe(200);
}

// The recent window the seeded entries fall in, and one class's slice of it.
const recent = () => `from=${addDays(today(), -6)}&to=${today()}`;
const inClass = (label: string, extra = "") => `${recent()}&class_id=${classIds[label]}${extra}`;

describe("GET /api/attendance/audit", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncYearAroundToday();
    FakeCentral.classes([centralClass("a"), centralClass("b")]);
    FakeCentral.assignments([
      centralAssignment("a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "hr", homeroom.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([
      centralStudent("ana"),
      centralStudent("zed"),
      centralStudent("cy", { current_class_id: centralId("b"), current_class: "Class b" }),
    ]);
    await StudentSyncService.syncStudents();
    classIds = Object.fromEntries((await findTestClasses()).map((klass) => [klass.name.slice(-1), klass.id]));
    const students = await prismaClient.student.findMany({ where: { central_id: { in: [centralId("ana"), centralId("zed"), centralId("cy")] } } });
    studentIds = Object.fromEntries(students.map((student) => [student.nick_name, student.id]));

    const day = lastSchoolDay();
    const teacher = await signIn(homeroom, [Permission.USE, Permission.ATTENDANCE_RECORD]);
    await putDay(classIds.a!, day, teacher, [
      { student_id: studentIds.ana, status: AttendanceStatus.PRESENT },
      { student_id: studentIds.zed, status: AttendanceStatus.SICK, notes: "Flu" },
    ]);
    const admin = await signIn(manager, MANAGE);
    await putDay(classIds.b!, day, admin, [{ student_id: studentIds.cy, status: AttendanceStatus.PRESENT }]);
    await correct(
      classIds.a!,
      { date: day, student_id: studentIds.zed!, status: AttendanceStatus.PRESENT, reason: "Parent called" },
      admin,
      await signIn(approver, APPROVER),
    );
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  it("lists every submit and correction of a class, newest first, with who changed what", async () => {
    const res = await audit(inClass("a"), await signIn(auditor, AUDIT));

    expect(res.status).toBe(200);
    const items = res.body.data!.items;
    expect(items).toHaveLength(3);
    const [newest] = items;
    expect(newest).toMatchObject({
      kind: AttendanceChangeKind.CORRECTED,
      changed_by: manager.email,
      class: { id: classIds.a, name: "Class a" },
      student: { id: studentIds.zed, full_name: "Student zed" },
      attendance_date: lastSchoolDay(),
      previous: { status: AttendanceStatus.SICK, notes: "Flu" },
      current: { status: AttendanceStatus.PRESENT },
      reason: "Parent called",
      approved_by: approver.email,
    });
    expect(items.slice(1).every((item) => item.kind === AttendanceChangeKind.SUBMITTED && item.previous === null)).toBe(true);
    const times = items.map((item) => item.changed_at);
    expect([...times].sort().reverse()).toEqual(times);
  });

  it("filters by kind", async () => {
    const cookie = await signIn(auditor, AUDIT);

    const submitted = await audit(inClass("a", `&kind=${AttendanceChangeKind.SUBMITTED}`), cookie);
    const corrected = await audit(inClass("a", `&kind=${AttendanceChangeKind.CORRECTED}`), cookie);

    expect(submitted.body.data!.items.map((item) => item.kind)).toEqual([AttendanceChangeKind.SUBMITTED, AttendanceChangeKind.SUBMITTED]);
    expect(corrected.body.data!.items.map((item) => item.kind)).toEqual([AttendanceChangeKind.CORRECTED]);
  });

  it("filters by class", async () => {
    const res = await audit(inClass("b"), await signIn(auditor, AUDIT));

    expect(res.body.data!.items.map((item) => item.student.id)).toEqual([studentIds.cy!]);
    expect(res.body.data!.paging.total).toBe(1);
  });

  it("searches email, class, student, NIS, and type", async () => {
    const part = manager.email.split("@")[0]!.toUpperCase();
    const cookie = await signIn(auditor, AUDIT);
    const res = await audit(inClass("a", `&search=${encodeURIComponent(part)}`), cookie);

    expect(res.body.data!.items.map((item) => item.changed_by)).toEqual([manager.email]);
    expect((await audit(`${recent()}&search=Class+b`, cookie)).body.data!.items.map((item) => item.class.name)).toEqual(["Class b"]);
    expect((await audit(`${recent()}&search=Student+cy`, cookie)).body.data!.items.map((item) => item.student.full_name)).toEqual(["Student cy"]);
    const nis = (await prismaClient.student.findUniqueOrThrow({ where: { id: studentIds.cy! } })).nis!;
    expect((await audit(`${recent()}&search=${nis}`, cookie)).body.data!.items.some((item) => item.student.id === studentIds.cy)).toBe(true);
    expect((await audit(inClass("a", "&search=corrected"), cookie)).body.data!.items.map((item) => item.kind)).toEqual([AttendanceChangeKind.CORRECTED]);
    expect((await audit(inClass("a", "&search=submitted"), cookie)).body.data!.items.every((item) => item.kind === AttendanceChangeKind.SUBMITTED)).toBe(true);
  });

  it("searches the actor's Central name", async () => {
    await prismaClient.user.update({ where: { central_person_id: manager.sub }, data: { full_name: "Attendance Manager" } });
    const res = await audit(inClass("a", "&search=Attendance+Manager"), await signIn(auditor, AUDIT));

    expect(res.body.data!.items).toHaveLength(1);
    expect(res.body.data!.items[0]).toMatchObject({ changed_by: manager.email, changed_by_name: "Attendance Manager" });
  });

  it("pages the log and reports the totals", async () => {
    const cookie = await signIn(auditor, AUDIT);
    const everything = (await audit(inClass("a"), cookie)).body.data!.items;

    const second = await audit(inClass("a", "&size=1&page=2"), cookie);

    expect(second.body.data!.paging).toEqual({ page: 2, size: 1, total: 3, total_pages: 3 });
    expect(second.body.data!.items).toEqual([everything[1]!]);
    const past = await audit(inClass("a", "&size=1&page=9"), cookie);
    expect(past.body.data!.items).toEqual([]);
    expect(past.body.data!.paging.total).toBe(3);
  });

  it("uses a default page size", async () => {
    const res = await audit(inClass("a"), await signIn(auditor, AUDIT));
    expect(res.body.data!.paging.size).toBe(LIMITS.AUDIT_PAGE_SIZE_DEFAULT);
  });

  it("counts a school day in Jakarta, not in UTC", async () => {
    const day = "2020-03-10";
    const record = await prismaClient.attendanceRecord.findFirstOrThrow({ where: { class_id: classIds.b! } });
    const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: manager.sub } });
    const at = (moment: string) =>
      prismaClient.attendanceChange.create({
        data: { record_id: record.id, changed_by_id: user.id, status: AttendanceStatus.PRESENT, created_at: new Date(moment) },
      });
    // Inside the day: its first and last moment in Jakarta. Outside: the moment before and after.
    await Promise.all([at(`${day}T00:00:00.000+07:00`), at(`${day}T23:59:59.999+07:00`), at("2020-03-09T23:59:59.999+07:00"), at("2020-03-11T00:00:00.000+07:00")]);

    const res = await audit(`from=${day}&to=${day}&class_id=${classIds.b}`, await signIn(auditor, AUDIT));

    expect(res.body.data!.items.map((item) => item.changed_at)).toEqual(["2020-03-10T16:59:59.999Z", "2020-03-09T17:00:00.000Z"]);
  });

  it("is open only to someone holding the audit permission", async () => {
    expect((await audit(recent(), await signIn(auditor, AUDIT))).status).toBe(200);
    // Correcting attendance everywhere does not open the log.
    expect((await audit(recent(), await signIn(manager, MANAGE))).status).toBe(403);
    expect((await audit(recent(), await signIn(reader, [Permission.USE, Permission.ATTENDANCE_READ]))).status).toBe(403);
    expect((await audit(recent(), await signIn(homeroom, [Permission.USE, Permission.ATTENDANCE_RECORD]))).status).toBe(403);
    expect((await audit(recent())).status).toBe(401);
  });

  const oneDay = () => `from=${lastSchoolDay()}&to=${lastSchoolDay()}`;
  it.each([
    ["an end before the start", () => `from=${lastSchoolDay()}&to=${addDays(lastSchoolDay(), -1)}`, AttendanceErrorMessage.RANGE_ORDER],
    ["a range over three months", () => {
      const start = addDays(today(), -100);
      return `from=${start}&to=${addDays(addCalendarMonthsClamped(start, LIMITS.AUDIT_MONTHS_MAX), 1)}`;
    }, AttendanceErrorMessage.RANGE_TOO_LONG],
    ["a size of zero", () => `${oneDay()}&size=0`, AttendanceErrorMessage.INVALID_PAGE_SIZE],
    ["a size over the limit", () => `${oneDay()}&size=${LIMITS.AUDIT_PAGE_SIZE_MAX + 1}`, AttendanceErrorMessage.INVALID_PAGE_SIZE],
    ["a size that is not a number", () => `${oneDay()}&size=ten`, AttendanceErrorMessage.INVALID_PAGE_SIZE],
    ["a page of zero", () => `${oneDay()}&page=0`, AttendanceErrorMessage.INVALID_PAGE],
    ["an unknown kind", () => `${oneDay()}&kind=DELETED`, AttendanceErrorMessage.INVALID_KIND],
    ["a class id that is not a uuid", () => `${oneDay()}&class_id=x`, AttendanceErrorMessage.INVALID_CLASS_ID],
  ])("returns 400 for %s", async (_, query, message) => {
    expect(await audit(query(), await signIn(auditor, AUDIT))).toEqual({ status: 400, body: { errors: message } });
  });

  it.each([
    ["no dates", ""],
    ["a missing end", `from=${lastSchoolDay()}`],
    ["an extra field", `${oneDay()}&student_id=x`],
    ["an empty search", `${oneDay()}&search=`],
  ])("returns 400 for %s", async (_, query) => {
    expect((await audit(query, await signIn(auditor, AUDIT))).status).toBe(400);
  });
});
