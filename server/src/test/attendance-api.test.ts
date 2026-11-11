import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "bun:test";
import { randomUUID } from "node:crypto";
import { web } from "../application/web";
import { AcademicErrorMessage } from "../constants/academic";
import {
  AttendanceErrorMessage,
  CorrectionErrorMessage,
  EMPTY_ATTENDANCE_VERSION,
} from "../constants/attendance";
import { AuthErrorMessage } from "../constants/auth";
import { LIMITS } from "../constants/limits";
import { AttendanceStatus, TeacherRole } from "../generated/prisma/client";
import { CacheKey, cacheKey } from "../constants/cache";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type {
  AttendanceDayResponse,
  AttendanceSaveResponse,
} from "../model/attendance-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { SupportSyncService } from "../service/support-sync-service";
import { INVALID_DATE_FORMAT } from "../validation/date-validation";
import { centralId } from "./academic-fixtures";
import {
  beforeYear,
  lastSchoolDay,
  nextSchoolDay,
  pastWeekend,
  previousSchoolDay,
  syncYearAroundToday,
} from "./attendance-fixtures";
import {
  centralAssignment,
  centralClass,
  deleteAllTestData,
  findTestClasses,
  memberFor,
} from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import {
  APPROVER,
  correct,
  decideCorrection,
  requestCorrection,
} from "./correction-fixtures";
import { centralSpecialEducation, centralStudent, centralSupport } from "./student-fixtures";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("att-homeroom");
const supporting = people.create("att-supporting");
const subjectTeacher = people.create("att-subject");
const coordinator = people.create("att-coordinator");
const seTeacher = people.create("att-se");
const seOther = people.create("att-se-other");
const manager = people.create("att-manager");
const approver = people.create("att-approver");

// The usual teacher role: may use Learnspace and record attendance where assigned.
const TEACHER = [Permission.USE, Permission.ATTENDANCE_RECORD];
const VIEW_ONLY = [Permission.USE];

const supportBy = (studentLabel: string, label: string, person: TestPerson) => {
  const support = centralSupport(studentLabel, label);
  return {
    ...support,
    workforce_member: { ...support.workforce_member, person_id: person.sub },
  };
};

type Body = { data?: unknown; errors?: string };
let classIds: Record<string, string> = {};
let studentIds: Record<string, string> = {};

const url = (classId: string, date?: string) =>
  `/api/classes/${classId}/attendance${date ? `?date=${date}` : ""}`;

// The principal is cached per person, so a test that changes permissions drops the cache first.
async function signIn(person: TestPerson, permissions: Permission[] = TEACHER) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  return hubCookie(person);
}

async function getDay(classId: string, date: string, cookie?: string) {
  const res = await web.request(url(classId, date), {
    headers: cookie ? { cookie } : {},
  });
  return {
    status: res.status,
    body: (await res.json()) as Body & { data?: AttendanceDayResponse },
  };
}

async function save(classId: string, body: unknown, cookie: string) {
  const res = await web.request(url(classId), {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return {
    status: res.status,
    body: (await res.json()) as Body & { data?: AttendanceSaveResponse },
  };
}

const present = (student: string) => ({
  student_id: studentIds[student]!,
  status: AttendanceStatus.PRESENT,
});

describe("attendance", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncYearAroundToday();
    FakeCentral.classes([centralClass("a"), centralClass("b")]);
    FakeCentral.assignments([
      centralAssignment("a", {
        role: TeacherRole.HOMEROOM,
        subject: null,
        workforce_member: memberFor(homeroom.email, "hr", homeroom.sub),
      }),
      centralAssignment("a", {
        role: TeacherRole.SUPPORTING_HOMEROOM,
        subject: null,
        workforce_member: memberFor(supporting.email, "shr", supporting.sub),
      }),
      centralAssignment("a", {
        workforce_member: memberFor(
          subjectTeacher.email,
          "st",
          subjectTeacher.sub,
        ),
      }),
    ]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([
      centralStudent("zed", { full_name: "Zed" }),
      centralStudent("ana", { full_name: "Ana" }),
      centralStudent("cici", { current_class_id: centralId("b") }),
      centralStudent("left", { full_name: "Left" }),
    ]);
    FakeCentral.specialEducation([centralSpecialEducation("ana"), centralSpecialEducation("left"), centralSpecialEducation("zed"), centralSpecialEducation("cici")]);
    await StudentSyncService.syncStudents();
    FakeCentral.supports([
      supportBy("ana", "se", seTeacher),
      supportBy("left", "se", seTeacher),
      supportBy("zed", "st-se", subjectTeacher),
      supportBy("cici", "se-other", seOther),
    ]);
    await SupportSyncService.syncSupports();
    // "left" leaves the school; the support row stays but the student is no longer active.
    FakeCentral.students([
      centralStudent("zed", { full_name: "Zed" }),
      centralStudent("ana", { full_name: "Ana" }),
      centralStudent("cici", { current_class_id: centralId("b") }),
    ]);
    await StudentSyncService.syncStudents();

    classIds = Object.fromEntries(
      (await findTestClasses()).map((klass) => [
        klass.name.replace("Class ", ""),
        klass.id,
      ]),
    );
    const students = await prismaClient.student.findMany({
      where: {
        central_id: {
          in: ["zed", "ana", "cici"].map((label) => centralId(label)),
        },
      },
    });
    studentIds = Object.fromEntries(
      students.map((student) => [student.nick_name, student.id]),
    );
  });

  beforeEach(async () => {
    await prismaClient.attendanceRecord.deleteMany({
      where: { class_id: { in: Object.values(classIds) } },
    });
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.resetSupports();
    FakeCentral.specialEducation([]);
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  describe("GET /api/classes/:id/attendance", () => {
    it("returns 401 without a Hub cookie", async () => {
      expect(await getDay(classIds.a!, lastSchoolDay())).toEqual({
        status: 401,
        body: { errors: AuthErrorMessage.UNAUTHORIZED },
      });
    });

    it.each([
      ["a badly formed date", () => "30-10-2026", INVALID_DATE_FORMAT],
      ["an impossible date", () => "2026-02-30", INVALID_DATE_FORMAT],
      ["a weekend", pastWeekend, AttendanceErrorMessage.WEEKEND],
      [
        "a future school day",
        nextSchoolDay,
        AttendanceErrorMessage.FUTURE_DATE,
      ],
      [
        "a day before the active year",
        beforeYear,
        AttendanceErrorMessage.OUTSIDE_YEAR,
      ],
    ])("returns 400 for %s", async (_, date, message) => {
      expect(await getDay(classIds.a!, date(), await signIn(homeroom))).toEqual(
        { status: 400, body: { errors: message } },
      );
    });

    it("returns 400 without a date", async () => {
      const res = await web.request(url(classIds.a!), {
        headers: { cookie: await signIn(homeroom) },
      });
      expect(res.status).toBe(400);
    });

    it("returns 404 for an unknown class", async () => {
      expect(
        await getDay(randomUUID(), lastSchoolDay(), await signIn(homeroom)),
      ).toEqual({
        status: 404,
        body: { errors: AcademicErrorMessage.CLASS_NOT_FOUND },
      });
    });

    it("refuses someone who does not teach the class", async () => {
      expect(
        (await getDay(classIds.b!, lastSchoolDay(), await signIn(homeroom)))
          .status,
      ).toBe(403);
    });

    it("lists every active student, not yet recorded, and lets the homeroom teacher edit", async () => {
      const res = await getDay(
        classIds.a!,
        lastSchoolDay(),
        await signIn(homeroom),
      );

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        date: lastSchoolDay(),
        version: EMPTY_ATTENDANCE_VERSION,
        can_edit: true,
      });
      expect(
        res.body.data!.records.map((record) => [
          record.student.full_name,
          record.status,
        ]),
      ).toEqual([
        ["Ana", null],
        ["Zed", null],
      ]);
    });

    it.each([
      ["a supporting homeroom teacher", () => supporting, TEACHER, true],
      [
        "a homeroom teacher without the record permission",
        () => homeroom,
        VIEW_ONLY,
        false,
      ],
      [
        "read-all",
        () => coordinator,
        [
          Permission.USE,
          Permission.SCOPE_ORGANIZATION,
          Permission.STUDENTS_READ_ALL,
        ],
        false,
      ],
      [
        "the attendance read permission",
        () => coordinator,
        [
          Permission.USE,
          Permission.SCOPE_ORGANIZATION,
          Permission.ATTENDANCE_READ,
        ],
        false,
      ],
    ])(
      "lets %s see the day with the right can_edit",
      async (_, person, permissions, canEdit) => {
        const res = await getDay(
          classIds.a!,
          lastSchoolDay(),
          await signIn(person(), permissions),
        );
        expect(res.status).toBe(200);
        expect(res.body.data!.can_edit).toBe(canEdit);
      },
    );
  });

  describe("PUT /api/classes/:id/attendance", () => {
    it("saves the day and returns a new version", async () => {
      const cookie = await signIn(homeroom);
      const date = lastSchoolDay();

      const res = await save(
        classIds.a!,
        {
          date,
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [
            {
              student_id: studentIds.ana,
              status: AttendanceStatus.LATE,
              minutes_late: 10,
              notes: "  Traffic  ",
            },
            {
              student_id: studentIds.zed,
              status: AttendanceStatus.SICK,
              notes: "  Flu  ",
            },
          ],
        },
        cookie,
      );

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ date, saved_count: 2 });
      expect(res.body.data!.version).not.toBe(EMPTY_ATTENDANCE_VERSION);
      const day = await getDay(classIds.a!, date, cookie);
      expect(day.body.data!.version).toBe(res.body.data!.version);
      expect(
        day.body.data!.records.map((record) => [
          record.status,
          record.minutes_late,
          record.notes,
        ]),
      ).toEqual([
        [AttendanceStatus.LATE, 10, "Traffic"],
        [AttendanceStatus.SICK, null, "Flu"],
      ]);
      expect(day.body.data!.academic_year.start_date).toBeTruthy();
    });

    it("records who saved it", async () => {
      const cookie = await signIn(homeroom);
      await save(
        classIds.a!,
        {
          date: lastSchoolDay(),
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana")],
        },
        cookie,
      );

      const record = await prismaClient.attendanceRecord.findFirstOrThrow({
        where: { student_id: studentIds.ana },
        include: { recorded_by: true },
      });
      expect(record.recorded_by.central_person_id).toBe(homeroom.sub);
    });

    it("leaves students that are not sent alone, so the rest can be submitted later", async () => {
      const cookie = await signIn(homeroom);
      const date = lastSchoolDay();
      const first = await save(
        classIds.a!,
        {
          date,
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana")],
        },
        cookie,
      );

      const second = await save(
        classIds.a!,
        {
          date,
          expected_version: first.body.data!.version,
          records: [
            {
              student_id: studentIds.zed,
              status: AttendanceStatus.UNEXCUSED_ABSENCE,
            },
          ],
        },
        cookie,
      );

      expect(second.status).toBe(200);
      expect(
        (await getDay(classIds.a!, date, cookie)).body.data!.records.map(
          (record) => record.status,
        ),
      ).toEqual([AttendanceStatus.PRESENT, AttendanceStatus.UNEXCUSED_ABSENCE]);
    });

    it("locks submitted attendance: saving refuses it, and can_edit then means a correction may be asked for", async () => {
      const cookie = await signIn(homeroom);
      const date = lastSchoolDay();
      const first = await save(
        classIds.a!,
        {
          date,
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana")],
        },
        cookie,
      );

      const day = await getDay(classIds.a!, date, cookie);
      expect(
        day.body.data!.records.map((record) => [
          record.student.full_name,
          record.submitted,
          record.can_edit,
        ]),
      ).toEqual([
        ["Ana", true, true],
        ["Zed", false, true],
      ]);

      const change = await save(
        classIds.a!,
        {
          date,
          expected_version: first.body.data!.version,
          records: [
            {
              student_id: studentIds.ana,
              status: AttendanceStatus.UNEXCUSED_ABSENCE,
            },
          ],
        },
        cookie,
      );
      expect(change).toEqual({
        status: 403,
        body: { errors: AttendanceErrorMessage.ALREADY_SUBMITTED },
      });
      expect(
        (await getDay(classIds.a!, date, cookie)).body.data!.records[0]!.status,
      ).toBe(AttendanceStatus.PRESENT);
    });

    it("keeps days apart", async () => {
      const cookie = await signIn(homeroom);
      await save(
        classIds.a!,
        {
          date: lastSchoolDay(),
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana")],
        },
        cookie,
      );

      const other = await getDay(classIds.a!, previousSchoolDay(), cookie);
      expect(other.body.data).toMatchObject({
        version: EMPTY_ATTENDANCE_VERSION,
      });
      expect(
        other.body.data!.records.every((record) => record.status === null),
      ).toBe(true);
    });

    it("lets a supporting homeroom teacher save", async () => {
      const res = await save(
        classIds.a!,
        {
          date: lastSchoolDay(),
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana")],
        },
        await signIn(supporting),
      );
      expect(res.status).toBe(200);
    });

    it.each([
      [
        "a subject teacher for a student they do not support",
        () => subjectTeacher,
        TEACHER,
      ],
      [
        "a homeroom teacher without the record permission",
        () => homeroom,
        VIEW_ONLY,
      ],
      [
        "read-all",
        () => coordinator,
        [
          Permission.USE,
          Permission.SCOPE_ORGANIZATION,
          Permission.STUDENTS_READ_ALL,
        ],
      ],
    ])("refuses %s", async (_, person, permissions) => {
      const res = await save(
        classIds.a!,
        {
          date: lastSchoolDay(),
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana")],
        },
        await signIn(person(), permissions),
      );
      expect(res).toEqual({
        status: 403,
        body: { errors: AuthErrorMessage.ACCESS_DENIED },
      });
    });

    it("refuses a save made from an old version", async () => {
      const cookie = await signIn(homeroom);
      const date = lastSchoolDay();
      await save(
        classIds.a!,
        {
          date,
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana")],
        },
        cookie,
      );

      const stale = await save(
        classIds.a!,
        {
          date,
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("zed")],
        },
        cookie,
      );

      expect(stale).toEqual({
        status: 409,
        body: { errors: AttendanceErrorMessage.VERSION_CONFLICT },
      });
    });

    it("lets only one of two saves at the same time win", async () => {
      const cookie = await signIn(homeroom);
      const body = {
        date: lastSchoolDay(),
        expected_version: EMPTY_ATTENDANCE_VERSION,
        records: [present("ana")],
      };

      const results = await Promise.all([
        save(classIds.a!, body, cookie),
        save(classIds.a!, body, cookie),
      ]);

      expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    });

    it("refuses a student of another class and changes nothing", async () => {
      const cookie = await signIn(homeroom);
      const res = await save(
        classIds.a!,
        {
          date: lastSchoolDay(),
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana"), present("cici")],
        },
        cookie,
      );

      expect(res).toEqual({
        status: 400,
        body: { errors: AttendanceErrorMessage.STUDENT_NOT_IN_CLASS },
      });
      expect(
        await prismaClient.attendanceRecord.count({
          where: { class_id: classIds.a },
        }),
      ).toBe(0);
    });

    describe("invalid body", () => {
      const base = () => ({
        date: lastSchoolDay(),
        expected_version: EMPTY_ATTENDANCE_VERSION,
        records: [present("ana")],
      });
      it.each([
        ["no records", () => ({ ...base(), records: [] })],
        [
          "more than 100 records",
          () => ({
            ...base(),
            records: Array.from(
              { length: LIMITS.ATTENDANCE_RECORDS_MAX + 1 },
              () => ({
                student_id: randomUUID(),
                status: AttendanceStatus.PRESENT,
              }),
            ),
          }),
        ],
        [
          "a repeated student",
          () => ({ ...base(), records: [present("ana"), present("ana")] }),
        ],
        [
          "an unknown status",
          () => ({
            ...base(),
            records: [{ student_id: studentIds.ana, status: "HOLIDAY" }],
          }),
        ],
        [
          "minutes late on PRESENT",
          () => ({
            ...base(),
            records: [{ ...present("ana"), minutes_late: 5 }],
          }),
        ],
        [
          "minutes late of 0",
          () => ({
            ...base(),
            records: [
              {
                student_id: studentIds.ana,
                status: AttendanceStatus.LATE,
                minutes_late: 0,
              },
            ],
          }),
        ],
        [
          "minutes late over 240",
          () => ({
            ...base(),
            records: [
              {
                student_id: studentIds.ana,
                status: AttendanceStatus.LATE,
                minutes_late: 241,
              },
            ],
          }),
        ],
        [
          "notes over 500 chars",
          () => ({
            ...base(),
            records: [
              {
                ...present("ana"),
                notes: "N".repeat(LIMITS.ATTENDANCE_NOTES_MAX + 1),
              },
            ],
          }),
        ],
        [
          "a student id that is not a uuid",
          () => ({
            ...base(),
            records: [{ student_id: "abc", status: AttendanceStatus.PRESENT }],
          }),
        ],
        ["an extra field", () => ({ ...base(), class_id: classIds.a })],
        [
          "an extra record field",
          () => ({
            ...base(),
            records: [{ ...present("ana"), recorded_by: "me" }],
          }),
        ],
        [
          "a missing version",
          () => ({ date: lastSchoolDay(), records: [present("ana")] }),
        ],
        [
          "a version over 64 chars",
          () => ({
            ...base(),
            expected_version: "v".repeat(LIMITS.VERSION_MAX + 1),
          }),
        ],
        ["a weekend", () => ({ ...base(), date: pastWeekend() })],
        ["a future school day", () => ({ ...base(), date: nextSchoolDay() })],
        [
          "a day before the active year",
          () => ({ ...base(), date: beforeYear() }),
        ],
      ])("rejects %s with 400", async (_, body) => {
        const res = await save(classIds.a!, body(), await signIn(homeroom));
        expect(res.status).toBe(400);
        expect(
          await prismaClient.attendanceRecord.count({
            where: { class_id: classIds.a },
          }),
        ).toBe(0);
      });

      it("accepts LATE without minutes", async () => {
        const res = await save(
          classIds.a!,
          {
            ...base(),
            records: [
              {
                student_id: studentIds.ana,
                status: AttendanceStatus.LATE,
                notes: "Bus",
              },
            ],
          },
          await signIn(homeroom),
        );
        expect(res.status).toBe(200);
      });

      it.each([
        AttendanceStatus.LATE,
        AttendanceStatus.SICK,
        AttendanceStatus.EXCUSED_ABSENCE,
      ])("needs notes for %s", async (status) => {
        const res = await save(
          classIds.a!,
          {
            ...base(),
            records: [{ student_id: studentIds.ana, status, notes: "   " }],
          },
          await signIn(homeroom),
        );
        expect(res).toEqual({
          status: 400,
          body: { errors: AttendanceErrorMessage.NOTES_REQUIRED },
        });
      });

      it.each([AttendanceStatus.PRESENT, AttendanceStatus.UNEXCUSED_ABSENCE])(
        "does not need notes for %s",
        async (status) => {
          const res = await save(
            classIds.a!,
            { ...base(), records: [{ student_id: studentIds.ana, status }] },
            await signIn(homeroom),
          );
          expect(res.status).toBe(200);
        },
      );

      it("rejects a reason, which only a correction request takes", async () => {
        const res = await save(
          classIds.a!,
          { ...base(), reason: "Because" },
          await signIn(homeroom),
        );
        expect(res.status).toBe(400);
      });

      it("rejects a body that is not JSON", async () => {
        const res = await web.request(url(classIds.a!), {
          method: "PUT",
          headers: {
            cookie: await signIn(homeroom),
            "content-type": "application/json",
          },
          body: "{not json",
        });
        expect(res.status).toBe(400);
      });
    });
  });

  describe("special education teachers and managers", () => {
    const day = () => lastSchoolDay();
    const names = (body: Body & { data?: AttendanceDayResponse }) =>
      body.data!.records.map((record) => [
        record.student.full_name,
        record.can_edit,
      ]);

    it("shows a special education teacher only the active students they support, editable", async () => {
      const res = await getDay(classIds.a!, day(), await signIn(seTeacher));

      expect(res.status).toBe(200);
      expect(names(res.body)).toEqual([["Ana", true]]);
      expect(res.body.data!.can_edit).toBe(true);
    });

    it("lets a special education teacher save their student", async () => {
      const res = await save(
        classIds.a!,
        {
          date: day(),
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana")],
        },
        await signIn(seTeacher),
      );
      expect(res.status).toBe(200);
    });

    it("lets a special education teacher ask for a correction only for their submitted student", async () => {
      const date = day();
      await save(
        classIds.a!,
        {
          date,
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana"), present("zed")],
        },
        await signIn(homeroom),
      );
      const cookie = await signIn(seTeacher);
      expect(names((await getDay(classIds.a!, date, cookie)).body)).toEqual([
        ["Ana", true],
      ]);

      const asked = await requestCorrection(
        classIds.a!,
        {
          date,
          student_id: studentIds.ana,
          status: AttendanceStatus.SICK,
          notes: "Flu",
          reason: "Parent confirmed absence",
        },
        cookie,
      );
      const other = await requestCorrection(
        classIds.a!,
        {
          date,
          student_id: studentIds.zed,
          status: AttendanceStatus.SICK,
          notes: "Flu",
          reason: "Not my student",
        },
        cookie,
      );

      expect(asked.status).toBe(201);
      expect(other.status).toBe(403);
    });

    it("refuses a special education teacher another student of the class and saves nothing", async () => {
      const res = await save(
        classIds.a!,
        {
          date: day(),
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana"), present("zed")],
        },
        await signIn(seTeacher),
      );

      expect(res).toEqual({
        status: 403,
        body: { errors: AuthErrorMessage.ACCESS_DENIED },
      });
      expect(
        await prismaClient.attendanceRecord.count({
          where: { class_id: classIds.a },
        }),
      ).toBe(0);
    });

    it("lets a special education teacher without the record permission only look", async () => {
      const cookie = await signIn(seTeacher, VIEW_ONLY);

      expect(names((await getDay(classIds.a!, day(), cookie)).body)).toEqual([
        ["Ana", false],
      ]);
      expect(
        (
          await save(
            classIds.a!,
            {
              date: day(),
              expected_version: EMPTY_ATTENDANCE_VERSION,
              records: [present("ana")],
            },
            cookie,
          )
        ).status,
      ).toBe(403);
    });

    it("refuses a special education teacher a class where they support nobody", async () => {
      expect(
        (await getDay(classIds.a!, day(), await signIn(seOther))).status,
      ).toBe(403);
    });

    it("lets a subject teacher who supports one student see the class but edit only that student", async () => {
      const cookie = await signIn(subjectTeacher);

      expect(names((await getDay(classIds.a!, day(), cookie)).body)).toEqual([
        ["Ana", false],
        ["Zed", true],
      ]);
      expect(
        (
          await save(
            classIds.a!,
            {
              date: day(),
              expected_version: EMPTY_ATTENDANCE_VERSION,
              records: [present("zed")],
            },
            cookie,
          )
        ).status,
      ).toBe(200);
    });

    it("keeps a regular subject teacher from asking for a correction of a student they do not support", async () => {
      const date = day();
      await save(
        classIds.a!,
        {
          date,
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana")],
        },
        await signIn(homeroom),
      );
      const res = await requestCorrection(
        classIds.a!,
        {
          date,
          student_id: studentIds.ana,
          status: AttendanceStatus.SICK,
          notes: "Flu",
          reason: "Subject correction",
        },
        await signIn(subjectTeacher),
      );
      expect(res).toEqual({
        status: 403,
        body: { errors: AuthErrorMessage.ACCESS_DENIED },
      });
    });

    it("lets the manage permission record any class without an assignment", async () => {
      const cookie = await signIn(manager, [
        Permission.USE,
        Permission.SCOPE_ORGANIZATION,
        Permission.ATTENDANCE_READ,
        Permission.ATTENDANCE_MANAGE,
      ]);

      const res = await getDay(classIds.b!, day(), cookie);
      expect(names(res.body)).toEqual([["Student cici", true]]);
      expect(
        (
          await save(
            classIds.b!,
            {
              date: day(),
              expected_version: EMPTY_ATTENDANCE_VERSION,
              records: [present("cici")],
            },
            cookie,
          )
        ).status,
      ).toBe(200);
    });
  });

  describe("corrections and history", () => {
    const manageCookie = () =>
      signIn(manager, [
        Permission.USE,
        Permission.SCOPE_ORGANIZATION,
        Permission.ATTENDANCE_READ,
        Permission.ATTENDANCE_MANAGE,
      ]);
    const historyUrl = (classId: string, date: string, studentId: string) =>
      `/api/classes/${classId}/attendance/history?date=${date}&student_id=${studentId}`;

    async function history(
      classId: string,
      date: string,
      studentId: string,
      cookie: string,
    ) {
      const res = await web.request(historyUrl(classId, date, studentId), {
        headers: { cookie },
      });
      return {
        status: res.status,
        body: (await res.json()) as Body & {
          data?: Array<Record<string, unknown>>;
        },
      };
    }

    async function submitAna() {
      const date = lastSchoolDay();
      const res = await save(
        classIds.a!,
        {
          date,
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana")],
        },
        await signIn(homeroom),
      );
      return { date, version: res.body.data!.version };
    }

    const sick = (reason = "Parent called later") => ({
      date: lastSchoolDay(),
      student_id: studentIds.ana!,
      status: AttendanceStatus.SICK,
      notes: "Flu",
      reason,
    });
    const approverCookie = () => signIn(approver, APPROVER);
    const decideCorrectionOk = async (id: string, cookie: string) =>
      expect((await decideCorrection(id, "approve", cookie, {})).status).toBe(
        200,
      );

    it("changes a submitted record only after a request is approved", async () => {
      const { date } = await submitAna();
      const cookie = await manageCookie();

      const asked = await requestCorrection(classIds.a!, sick(), cookie);
      expect(asked.status).toBe(201);
      const waiting = (await getDay(classIds.a!, date, cookie)).body.data!
        .records[0]!;
      expect(waiting).toMatchObject({
        status: AttendanceStatus.PRESENT,
        corrected: false,
        can_edit: false,
        pending_correction: asked.body.data!.id,
      });

      await decideCorrectionOk(asked.body.data!.id, await approverCookie());
      const day = await getDay(classIds.a!, date, cookie);
      expect(day.body.data!.records[0]).toMatchObject({
        status: AttendanceStatus.SICK,
        notes: "Flu",
        submitted: true,
        corrected: true,
        can_edit: true,
        pending_correction: null,
      });
    });

    it("needs a reason for the request", async () => {
      await submitAna();
      const { reason, ...withoutReason } = sick();

      expect(reason).toBeDefined();
      expect(
        (
          await requestCorrection(
            classIds.a!,
            withoutReason,
            await manageCookie(),
          )
        ).status,
      ).toBe(400);
    });

    it("keeps every submit and approved correction in the history, oldest first, with who approved", async () => {
      const { date } = await submitAna();
      await correct(
        classIds.a!,
        sick(),
        await manageCookie(),
        await approverCookie(),
      );

      const res = await history(
        classIds.a!,
        date,
        studentIds.ana!,
        await signIn(homeroom),
      );

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([
        expect.objectContaining({
          changed_by: homeroom.email,
          approved_by: null,
          previous: null,
          current: {
            status: AttendanceStatus.PRESENT,
            minutes_late: null,
            notes: null,
          },
          reason: null,
        }),
        expect.objectContaining({
          changed_by: manager.email,
          approved_by: approver.email,
          previous: {
            status: AttendanceStatus.PRESENT,
            minutes_late: null,
            notes: null,
          },
          current: {
            status: AttendanceStatus.SICK,
            minutes_late: null,
            notes: "Flu",
          },
          reason: "Parent called later",
        }),
      ]);
    });

    it("refuses a request that changes nothing, and logs nothing", async () => {
      const { date } = await submitAna();

      const res = await requestCorrection(
        classIds.a!,
        {
          date,
          student_id: studentIds.ana,
          status: AttendanceStatus.PRESENT,
          reason: "Check",
        },
        await manageCookie(),
      );

      expect(res).toEqual({
        status: 400,
        body: { errors: CorrectionErrorMessage.NO_CHANGE },
      });
      expect(
        (
          await history(
            classIds.a!,
            date,
            studentIds.ana!,
            await signIn(homeroom),
          )
        ).body.data,
      ).toHaveLength(1);
    });

    it("lets a manager submit for the first time without a reason", async () => {
      const res = await save(
        classIds.a!,
        {
          date: lastSchoolDay(),
          expected_version: EMPTY_ATTENDANCE_VERSION,
          records: [present("ana")],
        },
        await manageCookie(),
      );
      expect(res.status).toBe(200);
    });

    it("returns 404 for a day without a record and for a student the user can not see", async () => {
      const { date } = await submitAna();

      expect(
        (
          await history(
            classIds.a!,
            date,
            studentIds.zed!,
            await signIn(homeroom),
          )
        ).status,
      ).toBe(404);
      await save(
        classIds.a!,
        {
          date,
          expected_version: (
            await getDay(classIds.a!, date, await signIn(homeroom))
          ).body.data!.version,
          records: [present("zed")],
        },
        await signIn(homeroom),
      );
      expect(
        (
          await history(
            classIds.a!,
            date,
            studentIds.zed!,
            await signIn(seTeacher),
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await history(
            classIds.a!,
            date,
            studentIds.ana!,
            await signIn(seTeacher),
          )
        ).status,
      ).toBe(200);
    });
  });
});
