import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { AttendanceErrorMessage } from "../constants/attendance";
import { CacheKey, cacheKey } from "../constants/cache";
import { HolidayErrorMessage } from "../constants/holiday";
import { LIMITS } from "../constants/limits";
import { AttendanceStatus, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { AttendanceOverviewResponse } from "../model/attendance-overview-model";
import type { AttendanceRecapResponse } from "../model/attendance-recap-model";
import type { HolidayResponse } from "../model/holiday-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { parseIsoDate } from "../utils/date";
import { centralId } from "./academic-fixtures";
import { addDays, beforeYear, lastSchoolDay, syncYearAroundToday, today } from "./attendance-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent } from "./student-fixtures";
import { createPersonTracker, testLabel, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const manager = people.create("holiday-manager");
const reader = people.create("holiday-reader");
const teacher = people.create("holiday-teacher");

const ORIGIN = (process.env.CORS_ORIGINS ?? "http://localhost:5181").split(",")[0]!.trim();
const MANAGE = [Permission.USE, Permission.SCOPE_ORGANIZATION, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE];
let classId = "";
let studentId = "";

async function signIn(person: TestPerson, permissions: Permission[]) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  return hubCookie(person);
}

type Reply<T> = { status: number; body: { data?: T; errors?: string } };

async function call<T>(method: string, path: string, cookie?: string, body?: unknown): Promise<Reply<T>> {
  const res = await web.request(path, {
    method,
    // A browser always sends its Origin; without it a DELETE with no body looks like a form post to the CSRF guard.
    headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as Reply<T>["body"] };
}

const listHolidays = (cookie: string) => call<HolidayResponse[]>("GET", "/api/school-holidays", cookie);
const create = (cookie: string, body: unknown) => call<HolidayResponse>("POST", "/api/school-holidays", cookie, body);
const update = (cookie: string, id: string, body: unknown) => call<HolidayResponse>("PUT", `/api/school-holidays/${id}`, cookie, body);
const remove = (cookie: string, id: string) => call<{ id: string }>("DELETE", `/api/school-holidays/${id}`, cookie);

// The names carry the run id, so the cleanup only removes what these tests made.
const name = (label: string) => testLabel(label);
const holiday = (label: string, start: string, end: string) => ({ name: name(label), start_date: start, end_date: end });

// A Monday well inside the active year and in the past, so the days have no attendance and no other test uses them.
function mondayOnOrAfter(isoDate: string) {
  let date = isoDate;
  while (parseIsoDate(date).getUTCDay() !== 1) date = addDays(date, 1);
  return date;
}
const MONDAY = () => mondayOnOrAfter(addDays(today(), -70));
const day = (offset: number) => addDays(MONDAY(), offset);

async function clearHolidays() {
  await prismaClient.schoolHoliday.deleteMany({ where: { name: { startsWith: name("") } } });
}

describe("school holidays", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncYearAroundToday();
    FakeCentral.classes([centralClass("a")]);
    FakeCentral.assignments([
      centralAssignment("a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(teacher.email, "hr", teacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([centralStudent("ana")]);
    await StudentSyncService.syncStudents();
    classId = (await findTestClasses())[0]!.id;
    studentId = (await prismaClient.student.findFirstOrThrow({ where: { central_id: centralId("ana") } })).id;
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  describe("managing", () => {
    it("creates a holiday and lists it with the others in date order", async () => {
      const cookie = await signIn(manager, MANAGE);
      try {
        const later = await create(cookie, holiday("later", day(14), day(16)));
        const first = await create(cookie, holiday("first", MONDAY(), day(2)));

        expect(first.status).toBe(201);
        expect(first.body.data).toMatchObject({ name: name("first"), start_date: MONDAY(), end_date: day(2) });
        expect(later.status).toBe(201);
        const mine = (await listHolidays(cookie)).body.data!.filter((item) => item.name.startsWith(name("")));
        expect(mine.map((item) => item.name)).toEqual([name("first"), name("later")]);
      } finally {
        await clearHolidays();
      }
    });

    it("trims the name and accepts a single day", async () => {
      const cookie = await signIn(manager, MANAGE);
      try {
        const res = await create(cookie, { name: `  ${name("single")}  `, start_date: MONDAY(), end_date: MONDAY() });

        expect(res.status).toBe(201);
        expect(res.body.data!.name).toBe(name("single"));
      } finally {
        await clearHolidays();
      }
    });

    it("lets anyone signed in read the list, but only an attendance manager change it", async () => {
      const managerCookie = await signIn(manager, MANAGE);
      const created = (await create(managerCookie, holiday("access", MONDAY(), day(1)))).body.data!;
      try {
        expect((await listHolidays(await signIn(reader, [Permission.USE]))).status).toBe(200);
        expect((await call("GET", "/api/school-holidays")).status).toBe(401);
        for (const permissions of [[Permission.USE], [Permission.USE, Permission.ATTENDANCE_READ], [Permission.USE, Permission.ATTENDANCE_RECORD]]) {
          const cookie = await signIn(reader, permissions);
          expect((await create(cookie, holiday("nope", day(7), day(8)))).status).toBe(403);
          expect((await update(cookie, created.id, holiday("nope", day(7), day(8)))).status).toBe(403);
          expect((await remove(cookie, created.id)).status).toBe(403);
        }
        expect((await create(undefined as never, holiday("nope", day(7), day(8)))).status).toBe(401);
      } finally {
        await clearHolidays();
      }
    });

    it("changes the name and the days of a holiday, and may keep its own days", async () => {
      const cookie = await signIn(manager, MANAGE);
      const created = (await create(cookie, holiday("old", MONDAY(), day(2)))).body.data!;
      try {
        const same = await update(cookie, created.id, holiday("renamed", MONDAY(), day(2)));
        const moved = await update(cookie, created.id, holiday("renamed", day(7), day(9)));

        expect(same.body.data!.name).toBe(name("renamed"));
        expect(moved.body.data).toMatchObject({ id: created.id, start_date: day(7), end_date: day(9) });
      } finally {
        await clearHolidays();
      }
    });

    it("removes a holiday, and says so when it is already gone", async () => {
      const cookie = await signIn(manager, MANAGE);
      const created = (await create(cookie, holiday("gone", MONDAY(), day(1)))).body.data!;
      try {
        expect((await remove(cookie, created.id)).body.data).toEqual({ id: created.id });

        expect((await remove(cookie, created.id)).status).toBe(404);
        expect((await update(cookie, created.id, holiday("gone", MONDAY(), day(1)))).status).toBe(404);
        expect((await listHolidays(cookie)).body.data!.some((item) => item.id === created.id)).toBe(false);
      } finally {
        await clearHolidays();
      }
    });
  });

  describe("refusing", () => {
    it("refuses a holiday that overlaps another, but not one right next to it", async () => {
      const cookie = await signIn(manager, MANAGE);
      const base = (await create(cookie, holiday("base", MONDAY(), day(2)))).body.data!;
      try {
        expect(await create(cookie, holiday("inside", day(1), day(1)))).toMatchObject({ status: 409, body: { errors: HolidayErrorMessage.OVERLAPS } });
        expect((await create(cookie, holiday("edge", day(2), day(4)))).status).toBe(409);
        expect((await create(cookie, holiday("wider", addDays(MONDAY(), -3), day(3)))).status).toBe(409);
        expect((await create(cookie, holiday("next", day(3), day(4)))).status).toBe(201);
        const other = (await create(cookie, holiday("far", day(14), day(15)))).body.data!;
        expect((await update(cookie, other.id, holiday("far", day(1), day(15)))).status).toBe(409);
        expect(base.id).toBeTruthy();
      } finally {
        await clearHolidays();
      }
    });

    it("refuses days that already have attendance, and names the first one", async () => {
      const cookie = await signIn(manager, MANAGE);
      const recorded = lastSchoolDay();
      const day0 = await call<{ version: string }>("GET", `/api/classes/${classId}/attendance?date=${recorded}`, cookie);
      const saved = await call("PUT", `/api/classes/${classId}/attendance`, cookie, {
        date: recorded,
        expected_version: day0.body.data!.version,
        records: [{ student_id: studentId, status: AttendanceStatus.PRESENT }],
      });
      expect(saved.status).toBe(200);

      const res = await create(cookie, holiday("busy", addDays(recorded, -1), recorded));

      expect(res.status).toBe(409);
      expect(res.body.errors).toBe(`${HolidayErrorMessage.HAS_ATTENDANCE}: ${recorded}`);
      expect(await prismaClient.schoolHoliday.count({ where: { name: name("busy") } })).toBe(0);
      const free = await create(cookie, holiday("free", MONDAY(), day(1)));
      expect(free.status).toBe(201);
      expect((await update(cookie, free.body.data!.id, holiday("free", addDays(recorded, -1), recorded))).status).toBe(409);
      await clearHolidays();
    });

    it.each([
      ["an end before the start", () => holiday("x", day(2), MONDAY()), HolidayErrorMessage.RANGE_ORDER],
      ["more than the longest holiday", () => holiday("x", MONDAY(), addDays(MONDAY(), LIMITS.HOLIDAY_DAYS_MAX)), HolidayErrorMessage.TOO_LONG],
      ["only a weekend", () => holiday("x", day(5), day(6)), HolidayErrorMessage.NO_SCHOOL_DAY],
      ["days outside the active year", () => holiday("x", beforeYear(), beforeYear()), AttendanceErrorMessage.OUTSIDE_YEAR],
    ])("returns 400 for %s", async (_, body, message) => {
      expect(await create(await signIn(manager, MANAGE), body())).toEqual({ status: 400, body: { errors: message } });
    });

    it.each([
      ["no name", () => ({ start_date: MONDAY(), end_date: MONDAY() })],
      ["a name of only spaces", () => ({ name: "   ", start_date: MONDAY(), end_date: MONDAY() })],
      ["a name over the limit", () => holiday("x".repeat(LIMITS.HOLIDAY_NAME_MAX), MONDAY(), MONDAY())],
      ["a date that does not exist", () => ({ name: "x", start_date: "2026-02-31", end_date: "2026-03-01" })],
      ["a missing end", () => ({ name: "x", start_date: MONDAY() })],
      ["an extra field", () => ({ ...holiday("x", MONDAY(), MONDAY()), color: "red" })],
      ["a body that is not JSON", () => "not json"],
    ])("returns 400 for %s", async (_, body) => {
      expect((await create(await signIn(manager, MANAGE), body())).status).toBe(400);
    });

    it("returns 400 for an id that is not a uuid", async () => {
      const cookie = await signIn(manager, MANAGE);
      expect((await update(cookie, "x", holiday("x", MONDAY(), MONDAY()))).status).toBe(400);
      expect((await remove(cookie, "x")).status).toBe(400);
    });
  });

  describe("what a holiday changes", () => {
    const attendanceUrl = (date: string) => `/api/classes/${classId}/attendance?date=${date}`;
    const save = (cookie: string, date: string) =>
      call("PUT", `/api/classes/${classId}/attendance`, cookie, { date, expected_version: "0", records: [{ student_id: studentId, status: AttendanceStatus.PRESENT }] });

    it("closes the day to attendance, and opens it again when the holiday is removed", async () => {
      const cookie = await signIn(manager, MANAGE);
      const created = (await create(cookie, holiday("closed", MONDAY(), day(1)))).body.data!;

      expect(await call("GET", attendanceUrl(MONDAY()), cookie)).toEqual({ status: 400, body: { errors: AttendanceErrorMessage.HOLIDAY } });
      expect(await save(cookie, day(1))).toEqual({ status: 400, body: { errors: AttendanceErrorMessage.HOLIDAY } });
      expect((await call("GET", attendanceUrl(day(2)), cookie)).status).toBe(200);
      expect(await prismaClient.attendanceRecord.count({ where: { class_id: classId, date: parseIsoDate(day(1)) } })).toBe(0);

      await remove(cookie, created.id);
      expect((await call("GET", attendanceUrl(MONDAY()), cookie)).status).toBe(200);
    });

    it("refuses a teacher too, not only a manager", async () => {
      const managerCookie = await signIn(manager, MANAGE);
      await create(managerCookie, holiday("teacher", MONDAY(), MONDAY()));
      try {
        const cookie = await signIn(teacher, [Permission.USE, Permission.ATTENDANCE_RECORD]);

        expect((await save(cookie, MONDAY())).body.errors).toBe(AttendanceErrorMessage.HOLIDAY);
      } finally {
        await clearHolidays();
      }
    });

    it("leaves holiday days out of the recap, and out of what is expected from each student", async () => {
      const cookie = await signIn(manager, MANAGE);
      await create(cookie, holiday("recap", MONDAY(), day(2)));
      try {
        const week = await call<AttendanceRecapResponse>("GET", `/api/classes/${classId}/attendance/recap?from=${MONDAY()}&to=${day(4)}`, cookie);
        const allHoliday = await call<AttendanceRecapResponse>("GET", `/api/classes/${classId}/attendance/recap?from=${MONDAY()}&to=${day(2)}`, cookie);

        expect(week.body.data!.school_days).toEqual([day(3), day(4)]);
        expect(week.body.data!.students[0]!.totals.NOT_RECORDED).toBe(2);
        expect(allHoliday.body.data!.school_days).toEqual([]);
        expect(allHoliday.body.data!.students[0]!.attendance_rate).toBeNull();
      } finally {
        await clearHolidays();
      }
    });

    it("leaves holiday days out of the overview, and counts a holiday across a weekend once", async () => {
      const cookie = await signIn(manager, MANAGE);
      // Friday to the Monday after: two school days, with the weekend between them.
      await create(cookie, holiday("overview", day(4), day(7)));
      try {
        const res = await call<AttendanceOverviewResponse>("GET", `/api/attendance/overview?from=${MONDAY()}&to=${day(11)}`, cookie);

        expect(res.body.data!.school_days).toBe(8);
        const row = res.body.data!.classes.find((item) => item.class.id === classId)!;
        expect(row.totals.NOT_RECORDED).toBe(row.student_count * 8);
      } finally {
        await clearHolidays();
      }
    });

    it("leaves a day that is not a holiday as it was", async () => {
      const cookie = await signIn(manager, MANAGE);
      const res = await call<AttendanceRecapResponse>("GET", `/api/classes/${classId}/attendance/recap?from=${MONDAY()}&to=${day(4)}`, cookie);

      expect(res.body.data!.school_days).toHaveLength(5);
    });
  });
});
