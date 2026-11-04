import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { AuthErrorMessage } from "../constants/auth";
import { CacheKey, cacheKey } from "../constants/cache";
import { LIMITS } from "../constants/limits";
import { ObservationStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { DefinitionResponse, ObservationSummaryResponse } from "../model/observation-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { SupportSyncService } from "../service/support-sync-service";
import { centralId } from "./academic-fixtures";
import { weekStartOf } from "../utils/date";
import { addDays, today } from "./attendance-fixtures";
import { centralClass, deleteAllTestData, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralStudent, centralSupport } from "./student-fixtures";
import { createPersonTracker, testLabel, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const coordinator = people.create("osum-coordinator");
const coordinatorSecondary = people.create("osum-coordinator-b");
const coordinatorWide = people.create("osum-coordinator-wide");
const teacherOne = people.create("osum-teacher-1");
const teacherTwo = people.create("osum-teacher-2");
const teacherOther = people.create("osum-teacher-3");
const recorder = people.create("osum-recorder");

const PRIMARY = centralId("primary");
const SECONDARY = centralId("secondary");
const MANAGE = [Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_MANAGE];
const RECORD = [Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_RECORD];
const BODY = { milestones: [{ id: 1, title: "M", items: [{ id: "a", number: "1", text: "A" }] }] };

let ids: Record<string, string> = {};
let definitionId = "";
let assignerId = "";

async function signIn(person: TestPerson, permissions: Permission[], unit: string | null = PRIMARY) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  if (unit) FakeCentral.employeeUnit(person.sub, unit);
  return hubCookie(person);
}

async function call<T>(path: string, cookie: string, init: RequestInit = {}) {
  const res = await web.request(path, { ...init, headers: { cookie, origin: "http://localhost:5181", ...(init.headers ?? {}) } });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const summary = (cookie: string, query = "") => call<ObservationSummaryResponse>(`/api/observation-summary${query}`, cookie);

// Assignments are written straight to the table: the summary only reads them, and some states (overdue, completed)
// can not be reached through the API in one step.
async function assignment(student: string, teacher: TestPerson, status: ObservationStatus, due: string, completedAt = new Date()) {
  await prismaClient.observationAssignment.create({
    data: {
      student_id: ids[student]!,
      definition_id: definitionId,
      assigned_to_person_id: teacher.sub,
      assigned_to_name: `Name ${teacher.sub.slice(-4)}`,
      assigned_to_email: teacher.email,
      assigned_by_id: assignerId,
      due_date: new Date(`${due}T00:00:00.000Z`),
      status,
      ...(status === ObservationStatus.COMPLETED ? { completed_at: completedAt } : {}),
      ...(status === ObservationStatus.CANCELLED ? { cancelled_at: new Date(), cancellation_reason: "Mistake" } : {}),
    },
  });
}

describe("GET /api/observation-summary", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([
      centralClass("a"),
      centralClass("b", { unit_id: SECONDARY, unit_name: "Secondary", grade_id: centralId("grade-7"), grade_name: "Grade 7" }),
    ]);
    await ClassSyncService.syncClasses();
    const inB = { current_class_id: centralId("b"), current_class: "Class b" };
    FakeCentral.students([
      centralStudent("zara"),
      centralStudent("cy"),
      centralStudent("dan"),
      centralStudent("eli"),
      centralStudent("fay"),
      centralStudent("gus"),
      centralStudent("bima", inB),
    ]);
    await StudentSyncService.syncStudents();
    const supportBy = (student: string, teacher: TestPerson) => {
      const member = { ...centralSupport(student, `osum-${student}`).workforce_member, person_id: teacher.sub, email: teacher.email };
      return centralSupport(student, `osum-${student}`, { workforce_member: member });
    };
    // gus has no support teacher, so he never counts as waiting for an observation.
    FakeCentral.supports([
      supportBy("zara", teacherOne),
      supportBy("cy", teacherOne),
      supportBy("dan", teacherTwo),
      supportBy("eli", teacherTwo),
      supportBy("fay", teacherTwo),
      supportBy("bima", teacherOther),
    ]);
    await SupportSyncService.syncSupports();
    const students = await prismaClient.student.findMany({ where: { central_id: { in: ["zara", "cy", "dan", "eli", "fay", "gus", "bima"].map((label) => centralId(label)) } } });
    ids = Object.fromEntries(students.map((student) => [student.nick_name, student.id]));

    const cookie = await signIn(coordinator, MANAGE);
    const key = testLabel("summary-fedc");
    definitionId = (await call<DefinitionResponse>("/api/observation-definitions", cookie, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key, type: "FEDC", title: "FEDC", body: BODY }),
    })).body.data!.id;

    // The first request of the coordinator creates their user.
    assignerId = (await prismaClient.user.findUniqueOrThrow({ where: { central_person_id: coordinator.sub } })).id;
    const now = today();
    // zara: waiting, due today (not late yet). cy: in progress and a day late. dan: completed long ago.
    // eli: only a cancelled one. bima: another unit.
    await assignment("zara", teacherOne, ObservationStatus.PENDING, now);
    await assignment("cy", teacherOne, ObservationStatus.IN_PROGRESS, addDays(now, -1));
    await assignment("dan", teacherTwo, ObservationStatus.COMPLETED, addDays(now, -30));
    await assignment("eli", teacherTwo, ObservationStatus.CANCELLED, addDays(now, -3));
    await assignment("bima", teacherOther, ObservationStatus.PENDING, addDays(now, 20));
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.resetSupports();
    FakeCentral.resetClasses();
    if (definitionId) await prismaClient.observationAssignment.deleteMany({ where: { definition_id: definitionId } });
    await deleteAllTestData();
    await people.cleanup();
  });

  it("counts each status in the unit of the coordinator", async () => {
    const res = await summary(await signIn(coordinator, MANAGE));

    expect(res.status).toBe(200);
    expect(res.body.data!.by_status).toEqual({ PENDING: 1, IN_PROGRESS: 1, COMPLETED: 1, CANCELLED: 1 });
  });

  it("counts an open observation as late only once its due date is before today", async () => {
    const data = (await summary(await signIn(coordinator, MANAGE))).body.data!;

    expect(data.overdue).toBe(1);
  });

  it("counts open observations due from today up to a week ahead, and not the late or the finished ones", async () => {
    const data = (await summary(await signIn(coordinator, MANAGE))).body.data!;

    expect(data.due_this_week).toBe(1);
  });

  it("counts students with a support teacher who have no observation except a cancelled one", async () => {
    const data = (await summary(await signIn(coordinator, MANAGE))).body.data!;

    // eli (cancelled only) and fay (none). zara, cy and dan have one; gus has no support teacher; bima is in another unit.
    expect(data.students_without_assignment).toBe(2);
  });

  it("lists the teachers with their own counts, the busiest first", async () => {
    const data = (await summary(await signIn(coordinator, MANAGE))).body.data!;
    const own = data.teachers.filter((teacher) => [teacherOne.sub, teacherTwo.sub].includes(teacher.person_id));

    expect(own.map((teacher) => teacher.person_id)).toEqual([teacherOne.sub, teacherTwo.sub]);
    expect(own[0]).toMatchObject({ email: teacherOne.email, pending: 1, in_progress: 1, overdue: 1, completed: 0 });
    expect(own[1]).toMatchObject({ pending: 0, in_progress: 0, overdue: 0, completed: 1 });
    expect(data.truncated).toBe(false);
  });

  it("leaves out teachers whose observations are all in another unit", async () => {
    const data = (await summary(await signIn(coordinator, MANAGE))).body.data!;

    expect(data.teachers.some((teacher) => teacher.person_id === teacherOther.sub)).toBe(false);
  });

  it("shows another unit only its own observations", async () => {
    const data = (await summary(await signIn(coordinatorSecondary, MANAGE, SECONDARY))).body.data!;

    expect(data.by_status).toEqual({ PENDING: 1, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0 });
    expect(data.overdue).toBe(0);
    expect(data.students_without_assignment).toBe(0);
    expect(data.teachers.map((teacher) => teacher.person_id)).toEqual([teacherOther.sub]);
  });

  it("shows every unit with scope.organization", async () => {
    const data = (await summary(await signIn(coordinatorWide, [...MANAGE, Permission.SCOPE_ORGANIZATION], null))).body.data!;

    expect(data.by_status).toEqual({ PENDING: 2, IN_PROGRESS: 1, COMPLETED: 1, CANCELLED: 1 });
    expect(data.students_without_assignment).toBe(2);
  });

  describe("completed per week", () => {
    const JAKARTA = (iso: string, time: string) => new Date(`${iso}T${time}+07:00`);
    const weeks = async (cookie: string) => (await summary(cookie)).body.data!.completed_per_week;

    it("gives the last eight weeks, oldest first, each starting on a Monday, the last being this week", async () => {
      const list = await weeks(await signIn(coordinator, MANAGE));

      expect(list).toHaveLength(LIMITS.OBSERVATION_TREND_WEEKS);
      expect(list.at(-1)!.week_start).toBe(weekStartOf(today()));
      for (const [index, week] of list.entries()) {
        expect(weekStartOf(week.week_start)).toBe(week.week_start);
        if (index > 0) expect(week.week_start).toBe(addDays(list[index - 1]!.week_start, 7));
      }
    });

    it("counts a completion in the week of its Jakarta day, with Monday morning in the new week and Sunday night in the old", async () => {
      const thisMonday = weekStartOf(today());
      const added = [
        JAKARTA(thisMonday, "00:00:00"),
        JAKARTA(addDays(thisMonday, -1), "23:59:59"),
        JAKARTA(addDays(thisMonday, -7), "09:00:00"),
        JAKARTA(addDays(thisMonday, -49), "00:00:00"),
        JAKARTA(addDays(thisMonday, -50), "23:59:59"),
      ];
      for (const when of added) await assignment("zara", teacherOne, ObservationStatus.COMPLETED, addDays(today(), -60), when);
      try {
        const list = await weeks(await signIn(coordinator, MANAGE));
        const at = (offsetWeeks: number) => list.find((week) => week.week_start === addDays(thisMonday, offsetWeeks * 7))!.completed;

        // dan's own completion is in this week too.
        expect([at(0), at(-1), at(-7)]).toEqual([2, 2, 1]);
        expect(list.reduce((sum, week) => sum + week.completed, 0)).toBe(1 + added.length - 1);
      } finally {
        await prismaClient.observationAssignment.deleteMany({ where: { student_id: ids.zara, status: ObservationStatus.COMPLETED } });
      }
    });

    it("counts only the unit of the coordinator, and every unit with scope.organization", async () => {
      await assignment("bima", teacherOther, ObservationStatus.COMPLETED, addDays(today(), -5));
      try {
        const own = await weeks(await signIn(coordinator, MANAGE));
        const secondary = await weeks(await signIn(coordinatorSecondary, MANAGE, SECONDARY));
        const wide = await weeks(await signIn(coordinatorWide, [...MANAGE, Permission.SCOPE_ORGANIZATION], null));
        const total = (list: typeof own) => list.reduce((sum, week) => sum + week.completed, 0);

        expect([total(own), total(secondary), total(wide)]).toEqual([1, 1, 2]);
      } finally {
        await prismaClient.observationAssignment.deleteMany({ where: { student_id: ids.bima, status: ObservationStatus.COMPLETED } });
      }
    });

    it("ignores observations that are not completed", async () => {
      const list = await weeks(await signIn(coordinator, MANAGE));

      // zara waiting, cy in progress, eli cancelled: only dan counts.
      expect(list.reduce((sum, week) => sum + week.completed, 0)).toBe(1);
    });
  });

  it("is limited to the teachers that fit, and says when some were left out", async () => {
    const cookie = await signIn(coordinator, MANAGE);
    const extra = Array.from({ length: LIMITS.OBSERVATION_SUMMARY_TEACHERS_MAX }, (_, index) => people.create(`osum-extra-${index}`));
    for (const [index, teacher] of extra.entries()) await assignment(index % 2 === 0 ? "zara" : "cy", teacher, ObservationStatus.PENDING, addDays(today(), 3));

    const data = (await summary(cookie)).body.data!;

    expect(data.teachers).toHaveLength(LIMITS.OBSERVATION_SUMMARY_TEACHERS_MAX);
    expect(data.truncated).toBe(true);
    await prismaClient.observationAssignment.deleteMany({ where: { assigned_to_person_id: { in: extra.map((teacher) => teacher.sub) } } });
  });

  it("is refused without observation.manage, and without a cookie", async () => {
    expect(await summary(await signIn(recorder, RECORD))).toEqual({ status: 403, body: { errors: AuthErrorMessage.ACCESS_DENIED } });
    expect(await summary("")).toEqual({ status: 401, body: { errors: AuthErrorMessage.UNAUTHORIZED } });
  });

  it("refuses a query it does not know", async () => {
    expect((await summary(await signIn(coordinator, MANAGE), "?status=PENDING")).status).toBe(400);
  });
});
