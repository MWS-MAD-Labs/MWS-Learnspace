import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { AttendanceErrorMessage } from "../constants/attendance";
import { CacheKey, cacheKey } from "../constants/cache";
import { AttendanceStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { AttendanceRecapResponse } from "../model/attendance-recap-model";
import { NOT_RECORDED } from "../model/attendance-recap-model";
import type { AttendanceDayResponse } from "../model/attendance-model";
import { Permission } from "../permissions";
import { AcademicSyncValidationError } from "../service/central-sync-fetch";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { addDays, formatIsoDate, parseIsoDate } from "../utils/date";
import { centralId } from "./academic-fixtures";
import { syncYearAroundToday, today } from "./attendance-fixtures";
import { centralClass, deleteAllTestData, findTestClasses } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { APPROVER, correct } from "./correction-fixtures";
import { centralStudent } from "./student-fixtures";
import { createPersonTracker } from "./test-utils";

const people = createPersonTracker();
const manager = people.create("history-manager");
const approver = people.create("history-approver");
const MANAGE = [Permission.USE, Permission.SCOPE_ORGANIZATION, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE];

// A Monday a month back, well inside the active year, so these days have no holiday and no other test's records.
function mondayOnOrAfter(isoDate: string) {
  let date = isoDate;
  while (parseIsoDate(date).getUTCDay() !== 1) date = addDays(date, 1);
  return date;
}
const MONDAY = () => mondayOnOrAfter(addDays(today(), -35));
const day = (offset: number) => addDays(MONDAY(), offset);

let classIds: Record<string, string> = {};
const classId = (label: string) => classIds[label]!;
let studentIds: Record<string, string> = {};

async function cookie() {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, manager.sub));
  FakeCentral.grant(manager.sub, { permissions: MANAGE });
  return hubCookie(manager);
}

const origin = (process.env.CORS_ORIGINS ?? "http://localhost:5181").split(",")[0]!.trim();

async function call<T>(method: string, path: string, body?: unknown) {
  const res = await web.request(path, {
    method,
    headers: { origin, cookie: await cookie(), ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const getDay = (label: string, date: string) => call<AttendanceDayResponse>("GET", `/api/classes/${classIds[label]}/attendance?date=${date}`);
const names = async (label: string, date: string) => (await getDay(label, date)).body.data!.records.map((row) => row.student.nick_name);
const recap = (label: string, from: string, to: string) =>
  call<AttendanceRecapResponse>("GET", `/api/classes/${classIds[label]}/attendance/recap?from=${from}&to=${to}`);

async function save(label: string, date: string, labels: string[]) {
  const current = await getDay(label, date);
  return call("PUT", `/api/classes/${classIds[label]}/attendance`, {
    date,
    expected_version: current.body.data?.version ?? "0",
    records: labels.map((student) => ({ student_id: studentIds[student], status: AttendanceStatus.PRESENT })),
  });
}

type Period = { class: string; from: string | null; to: string | null };

// Replaces a student's periods, so a test says exactly where they were and when.
async function setPeriods(student: string, periods: Period[]) {
  await prismaClient.studentClassPeriod.deleteMany({ where: { student_id: studentIds[student] } });
  for (const period of periods) {
    await prismaClient.studentClassPeriod.create({
      data: {
        student_id: studentIds[student]!,
        class_id: classIds[period.class]!,
        from_date: period.from ? parseIsoDate(period.from) : null,
        to_date: period.to ? parseIsoDate(period.to) : null,
      },
    });
  }
}

const resetRecords = () => prismaClient.attendanceRecord.deleteMany({ where: { class_id: { in: Object.values(classIds) } } });

describe("class history", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncYearAroundToday();
    FakeCentral.classes([centralClass("a"), centralClass("b")]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([
      centralStudent("ana"),
      centralStudent("zed"),
      centralStudent("bo"),
      centralStudent("cy", { current_class_id: centralId("b"), current_class: "Class b" }),
    ]);
    await StudentSyncService.syncStudents();
    classIds = Object.fromEntries((await findTestClasses()).map((klass) => [klass.name.slice(-1), klass.id]));
    studentIds = Object.fromEntries((await prismaClient.student.findMany({ where: { central_id: { in: ["ana", "zed", "bo", "cy"].map(centralId) } } })).map((student) => [student.nick_name, student.id]));
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  beforeEach(async () => {
    await resetRecords();
    for (const student of ["ana", "zed", "bo"]) await setPeriods(student, [{ class: "a", from: null, to: null }]);
    await setPeriods("cy", [{ class: "b", from: null, to: null }]);
  });

  describe("who is on the list of a day", () => {
    it("lists the students of the class, and only them", async () => {
      expect(await names("a", day(1))).toEqual(["ana", "bo", "zed"]);
      expect(await names("b", day(1))).toEqual(["cy"]);
    });

    it("leaves out a student before they joined, and has them from the day they did", async () => {
      await setPeriods("ana", [{ class: "a", from: day(2), to: null }]);

      expect(await names("a", day(1))).toEqual(["bo", "zed"]);
      expect(await names("a", day(2))).toEqual(["ana", "bo", "zed"]);
    });

    it("has a student who left for the days before, and not after", async () => {
      await setPeriods("bo", [{ class: "a", from: null, to: day(1) }]);

      expect(await names("a", day(1))).toContain("bo");
      expect(await names("a", day(2))).not.toContain("bo");
    });

    it("puts a student who moved in the old class before the move and in the new class after", async () => {
      await setPeriods("zed", [
        { class: "a", from: null, to: day(1) },
        { class: "b", from: day(2), to: null },
      ]);

      expect(await names("a", day(1))).toContain("zed");
      expect(await names("b", day(1))).not.toContain("zed");
      expect(await names("a", day(2))).not.toContain("zed");
      expect(await names("b", day(2))).toContain("zed");
    });

    it("keeps a student who has a record in the class that day, even if they were not there on paper", async () => {
      expect((await save("a", day(1), ["bo"])).status).toBe(200);
      await setPeriods("bo", [{ class: "b", from: day(0), to: null }]);

      const row = (await getDay("a", day(1))).body.data!.records.find((item) => item.student.nick_name === "bo");

      expect(row).toMatchObject({ status: AttendanceStatus.PRESENT, submitted: true });
      expect(await names("a", day(2))).not.toContain("bo");
    });

    it("counts a student on the days of each period when they came back", async () => {
      await setPeriods("zed", [
        { class: "a", from: null, to: day(0) },
        { class: "a", from: day(3), to: null },
      ]);

      expect(await names("a", day(0))).toContain("zed");
      expect(await names("a", day(1))).not.toContain("zed");
      expect(await names("a", day(3))).toContain("zed");
    });
  });

  describe("saving", () => {
    it("refuses a student who was not in the class that day", async () => {
      await setPeriods("ana", [{ class: "a", from: day(2), to: null }]);

      expect(await save("a", day(1), ["ana"])).toEqual({ status: 400, body: { errors: AttendanceErrorMessage.STUDENT_NOT_IN_CLASS } });
      expect((await save("a", day(2), ["ana"])).status).toBe(200);
    });

    it("lets a correction request change the record of a student who has since moved away", async () => {
      expect((await save("a", day(1), ["zed"])).status).toBe(200);
      await setPeriods("zed", [
        { class: "a", from: null, to: day(1) },
        { class: "b", from: day(2), to: null },
      ]);
      await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, approver.sub));
      FakeCentral.grant(approver.sub, { permissions: APPROVER });

      const done = await correct(
        classId("a"),
        { date: day(1), student_id: studentIds.zed!, status: AttendanceStatus.SICK, notes: "Flu", reason: "Parent called" },
        await cookie(),
        await hubCookie(approver),
      );

      expect(done.status).toBe("APPROVED");
      expect((await getDay("a", day(1))).body.data!.records.find((row) => row.student.id === studentIds.zed)).toMatchObject({ status: AttendanceStatus.SICK, corrected: true });
    });

    it("refuses a student of another class", async () => {
      expect((await save("a", day(1), ["cy"])).status).toBe(400);
    });
  });

  describe("recap and overview", () => {
    it("expects a record only on the days a student was in the class", async () => {
      await setPeriods("ana", [{ class: "a", from: day(2), to: null }]);

      const row = (await recap("a", day(0), day(4))).body.data!.students.find((item) => item.student.nis !== undefined && item.student.full_name === "Student ana")!;

      expect(row.totals[NOT_RECORDED]).toBe(3);
      expect(row.days).toEqual([null, null, null, null, null]);
      expect(row.attendance_rate).toBeNull();
    });

    it("does not count days before joining against the rate", async () => {
      await setPeriods("ana", [{ class: "a", from: day(2), to: null }]);
      expect((await save("a", day(2), ["ana"])).status).toBe(200);

      const row = (await recap("a", day(0), day(4))).body.data!.students.find((item) => item.student.full_name === "Student ana")!;

      expect(row.totals).toMatchObject({ [AttendanceStatus.PRESENT]: 1, [NOT_RECORDED]: 2 });
      expect(row.attendance_rate).toBe(100);
    });

    it("lists a student who left in the recap of their old class, for the days there", async () => {
      await setPeriods("bo", [{ class: "a", from: null, to: day(1) }]);

      const rows = (await recap("a", day(0), day(4))).body.data!.students;
      const bo = rows.find((item) => item.student.full_name === "Student bo")!;

      expect(bo.totals[NOT_RECORDED]).toBe(2);
    });

    it("leaves a student out of a recap of days they were never in the class", async () => {
      await setPeriods("bo", [{ class: "a", from: null, to: day(-3) }]);

      const rows = (await recap("a", day(0), day(4))).body.data!.students;

      expect(rows.some((item) => item.student.full_name === "Student bo")).toBe(false);
    });

    it("keeps a student who moved in the recaps of both classes, each for its days", async () => {
      await setPeriods("zed", [
        { class: "a", from: null, to: day(1) },
        { class: "b", from: day(2), to: null },
      ]);

      const inA = (await recap("a", day(0), day(4))).body.data!.students.find((item) => item.student.full_name === "Student zed")!;
      const inB = (await recap("b", day(0), day(4))).body.data!.students.find((item) => item.student.full_name === "Student zed")!;

      expect(inA.totals[NOT_RECORDED]).toBe(2);
      expect(inB.totals[NOT_RECORDED]).toBe(3);
    });

    it("counts the same student in the overview of each class, for the days spent there", async () => {
      await setPeriods("zed", [
        { class: "a", from: null, to: day(1) },
        { class: "b", from: day(2), to: null },
      ]);

      const res = await call<{ classes: { class: { id: string }; student_count: number; totals: Record<string, number> }[] }>(
        "GET",
        `/api/attendance/overview?from=${day(0)}&to=${day(4)}`,
      );

      const row = (label: string) => res.body.data!.classes.find((item) => item.class.id === classIds[label])!;
      // Class a: ana and bo for 5 days, zed for 2. Class b: cy for 5 days, zed for 3.
      expect([row("a").student_count, row("a").totals[NOT_RECORDED]]).toEqual([3, 12]);
      expect([row("b").student_count, row("b").totals[NOT_RECORDED]]).toEqual([2, 8]);
    });
  });
});

describe("keeping the days of each student", () => {
  const open = (student: string) => prismaClient.studentClassPeriod.findMany({ where: { student_id: studentIds[student], to_date: null } });
  const all = (student: string) =>
    prismaClient.studentClassPeriod.findMany({ where: { student_id: studentIds[student] }, orderBy: [{ created_at: "asc" }] });
  const yesterday = () => addDays(today(), -1);
  const centralFor = (moves: Record<string, "a" | "b" | null>, leave: string[] = []) =>
    ["ana", "zed", "bo", "cy"]
      .filter((label) => !leave.includes(label))
      .map((label) => {
        const klass = label in moves ? (moves[label] as "a" | "b" | null) : label === "cy" ? "b" : "a";
        return centralStudent(label, klass === null ? { current_class_id: null, current_class: null } : { current_class_id: centralId(klass), current_class: `Class ${klass}` });
      });
  const syncWith = async (students: unknown[]) => {
    FakeCentral.students(students);
    await StudentSyncService.syncStudents();
  };

  beforeAll(async () => {
    await deleteAllTestData();
    await syncYearAroundToday();
    FakeCentral.classes([centralClass("a"), centralClass("b")]);
    await ClassSyncService.syncClasses();
    classIds = Object.fromEntries((await findTestClasses()).map((klass) => [klass.name.slice(-1), klass.id]));
  });

  beforeEach(async () => {
    await prismaClient.studentClassPeriod.deleteMany({ where: { class_id: { in: Object.values(classIds) } } });
    await prismaClient.student.deleteMany({ where: { central_id: { in: ["ana", "zed", "bo", "cy"].map(centralId) } } });
    await syncWith(centralFor({}));
    studentIds = Object.fromEntries((await prismaClient.student.findMany({ where: { central_id: { in: ["ana", "zed", "bo", "cy"].map(centralId) } } })).map((student) => [student.nick_name, student.id]));
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
    await deleteAllTestData();
  });

  it("gives a new student one open period without a start", async () => {
    expect((await all("ana")).map((period) => [period.class_id, period.from_date, period.to_date])).toEqual([[classId("a"), null, null]]);
    expect((await open("cy"))[0]!.class_id).toBe(classId("b"));
  });

  it("changes nothing when nothing changed", async () => {
    await syncWith(centralFor({}));
    await syncWith(centralFor({}));

    expect(await all("ana")).toHaveLength(1);
  });

  it("closes the old class at yesterday and opens the new one today when a student moves", async () => {
    await syncWith(centralFor({ zed: "b" }));

    const periods = await all("zed");
    expect(periods).toHaveLength(2);
    expect([periods[0]!.class_id, formatIsoDate(periods[0]!.to_date!)]).toEqual([classId("a"), yesterday()]);
    expect([periods[1]!.class_id, formatIsoDate(periods[1]!.from_date!), periods[1]!.to_date]).toEqual([classId("b"), today(), null]);
  });

  it("leaves no trace of a move that is undone the same day", async () => {
    await syncWith(centralFor({ zed: "b" }));
    await syncWith(centralFor({ zed: "a" }));

    const periods = await all("zed");
    expect(periods.map((period) => period.class_id)).toEqual([classId("a"), classId("a")]);
    expect((await open("zed"))).toHaveLength(1);
    expect(formatIsoDate((await open("zed"))[0]!.from_date!)).toBe(today());
  });

  it("closes the class when a student leaves, and opens a new period when they come back", async () => {
    await syncWith(centralFor({}, ["bo"]));
    expect(await open("bo")).toHaveLength(0);
    expect(formatIsoDate((await all("bo"))[0]!.to_date!)).toBe(yesterday());

    await syncWith(centralFor({}));

    expect(await all("bo")).toHaveLength(2);
    expect(formatIsoDate((await open("bo"))[0]!.from_date!)).toBe(today());
  });

  it("closes the class of a student who has no class any more", async () => {
    await syncWith(centralFor({ ana: null }));

    expect(await open("ana")).toHaveLength(0);
    expect((await all("ana"))).toHaveLength(1);
  });

  it("gives a student without a class no period until they get one", async () => {
    await prismaClient.student.deleteMany({ where: { central_id: centralId("zed") } });
    await syncWith(centralFor({ zed: null }));
    const zed = (await prismaClient.student.findFirstOrThrow({ where: { central_id: centralId("zed") } })).id;
    expect(await prismaClient.studentClassPeriod.count({ where: { student_id: zed } })).toBe(0);

    await syncWith(centralFor({ zed: "b" }));

    const periods = await prismaClient.studentClassPeriod.findMany({ where: { student_id: zed } });
    expect(periods.map((period) => [period.class_id, period.from_date])).toEqual([[classId("b"), null]]);
  });

  it("writes nothing on a dry run", async () => {
    FakeCentral.students(centralFor({ zed: "b" }));

    await StudentSyncService.syncStudents({ dryRun: true });

    expect(await all("zed")).toHaveLength(1);
  });
});

describe("Central's start date", () => {
  const first = (student: string) => prismaClient.studentClassPeriod.findMany({ where: { student_id: studentIds[student] }, orderBy: [{ created_at: "asc" }] });
  const startOf = async (student: string) => {
    const [period] = await first(student);
    return period?.from_date ? formatIsoDate(period.from_date) : null;
  };
  const withStart = (start: string | null | undefined, class_: "a" | "b" = "a") => [
    centralStudent("ana", { current_class_id: centralId(class_), current_class: `Class ${class_}`, ...(start === undefined ? {} : { enrollment_start_date: start }) }),
    centralStudent("zed"),
  ];
  const syncWith = async (students: unknown[]) => {
    FakeCentral.students(students);
    await StudentSyncService.syncStudents();
  };
  const reload = async () => {
    studentIds = Object.fromEntries((await prismaClient.student.findMany({ where: { central_id: { in: ["ana", "zed"].map(centralId) } } })).map((student) => [student.nick_name, student.id]));
  };

  beforeAll(async () => {
    await deleteAllTestData();
    await syncYearAroundToday();
    FakeCentral.classes([centralClass("a"), centralClass("b")]);
    await ClassSyncService.syncClasses();
    classIds = Object.fromEntries((await findTestClasses()).map((klass) => [klass.name.slice(-1), klass.id]));
  });

  beforeEach(async () => {
    await prismaClient.student.deleteMany({ where: { central_id: { in: ["ana", "zed"].map(centralId) } } });
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
    await deleteAllTestData();
  });

  it("dates the first period of a new student", async () => {
    await syncWith(withStart("2026-08-03T00:00:00.000Z"));
    await reload();

    expect(await startOf("ana")).toBe("2026-08-03");
    expect(await startOf("zed")).toBeNull();
  });

  it("reads the instant as a day in the school's time zone", async () => {
    await syncWith(withStart("2026-08-02T18:00:00.000Z"));
    await reload();

    expect(await startOf("ana")).toBe("2026-08-03");
  });

  it("dates a student who was already there, even when nothing else about them changed", async () => {
    await syncWith(withStart(undefined));
    await reload();
    expect(await startOf("ana")).toBeNull();

    await syncWith(withStart("2026-09-07T00:00:00.000Z"));

    expect(await startOf("ana")).toBe("2026-09-07");
    expect(await first("ana")).toHaveLength(1);
  });

  it("follows a date Central changes, clears one it drops, and keeps one it does not mention", async () => {
    await syncWith(withStart("2026-09-07T00:00:00.000Z"));
    await reload();

    await syncWith(withStart("2026-09-14T00:00:00.000Z"));
    expect(await startOf("ana")).toBe("2026-09-14");

    await syncWith(withStart(undefined));
    expect(await startOf("ana")).toBe("2026-09-14");

    await syncWith(withStart(null));
    expect(await startOf("ana")).toBeNull();
  });

  it("leaves a student alone who has been in more than one class", async () => {
    await syncWith(withStart("2026-08-03T00:00:00.000Z"));
    await reload();
    await syncWith(withStart("2026-08-03T00:00:00.000Z", "b"));
    const before = (await first("ana")).map((period) => [period.from_date?.getTime() ?? null, period.to_date?.getTime() ?? null]);

    await syncWith(withStart("2026-10-05T00:00:00.000Z", "b"));

    expect((await first("ana")).map((period) => [period.from_date?.getTime() ?? null, period.to_date?.getTime() ?? null])).toEqual(before);
  });

  it("refuses a start date that is not a date, without writing anything", async () => {
    await syncWith(withStart("2026-08-03T00:00:00.000Z"));
    FakeCentral.students(withStart("soon"));

    await expect(StudentSyncService.syncStudents()).rejects.toBeInstanceOf(AcademicSyncValidationError);
    await reload();
    expect(await startOf("ana")).toBe("2026-08-03");
  });

  it("keeps a student off the list of the days before they began", async () => {
    await syncWith(withStart(`${day(2)}T00:00:00.000Z`));
    await reload();

    expect(await names("a", day(1))).not.toContain("ana");
    expect(await names("a", day(2))).toContain("ana");
    expect(await names("a", day(1))).toContain("zed");
  });
});

