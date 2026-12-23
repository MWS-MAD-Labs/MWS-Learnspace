import { setSystemTime } from "bun:test";
import type { HubSessionClaims } from "mws-central-auth/server";
import { web } from "../application/web";
import { CacheKey, cacheKey } from "../constants/cache";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import { makePlanReady, reviseHandGoal, writeHandGoals, type HandGoal } from "./iep-hand-goals";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepDesignResponse } from "../model/iep-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { IepAction, IepGoalReviewStatus, type Prisma } from "../generated/prisma/client";
import { parseIsoDate } from "../utils/date";
import type { PlanPeriod } from "../service/iep-plan-automation-service";
import { StudentSyncService } from "../service/student-sync-service";
import { UserService } from "../service/user-service";
import { SupportSyncService } from "../service/support-sync-service";
import { addDays, mondayOf } from "../utils/date";
import { weekEndOf } from "../utils/iep-plan-period";
import { centralId } from "./academic-fixtures";
import { centralClass, deleteAllTestData, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralSpecialEducation, centralStudent, centralSupport } from "./student-fixtures";
import { emptySections } from "../model/iep-program-model";
import { createPersonTracker, seedAuthorId, type TestPerson } from "./test-utils";

export const PRIMARY = centralId("primary");
export const SECONDARY = centralId("secondary");
export const READER = [Permission.USE, Permission.IEP_READ];
export const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
export const MANAGER = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
export const WIDE = [...MANAGER, Permission.SCOPE_ORGANIZATION];
export const DIRECTOR = [Permission.USE, Permission.IEP_READ, Permission.IEP_APPROVE];

// The Mondays the tests build plans on, relative to today so that they never overlap by accident.
export const WEEK_NOTES = { strengths: "Warm and eager", challenges: "A reminder at the door", special_note: null, home_school_points: ["Practise at home"] };
// The IEP tests run on a fixed day inside the first semester of the test year, so they do not depend on the day they run.
export const TEST_TODAY = "2026-11-03";
export const THIS_MONDAY = mondayOf(TEST_TODAY);

// The clock starts on that day and goes on from there: a frozen clock would give every row the same time and order nothing.
let clock: ReturnType<typeof setInterval> | null = null;
function startTestClock() {
  stopTestClock();
  const start = Date.parse(`${TEST_TODAY}T05:00:00Z`);
  const began = performance.now();
  const set = () => setSystemTime(new Date(start + (performance.now() - began)));
  set();
  clock = setInterval(set, 1);
}
function stopTestClock() {
  if (clock) clearInterval(clock);
  clock = null;
  setSystemTime();
}
export const monday = (weeksFromNow: number) => addDays(THIS_MONDAY, 7 * weeksFromNow);

export type Result<T> = { status: number; body: { data?: T; errors?: string } };

export const goal = (overrides: Partial<HandGoal> = {}): HandGoal => ({
  goal_points: ["Greets a classmate by name"],
  strategy_points: ["Picture cards at the door"],
  ...overrides,
});

// People, students and support teachers of the IEP tests: Ana is supported by teacher one, Dee and Bo by teacher two, Cy by nobody.
// The coordinator approving goals, as the review does: the goal is approved and its latest words are the ones in force.
export async function approveGoals(where: Prisma.IepGoalWhereInput): Promise<void> {
  const goals = await prismaClient.iepGoal.findMany({ where, select: { id: true, versions: { orderBy: { version: "desc" }, take: 1, select: { id: true } } } });
  await prismaClient.iepGoal.updateMany({ where: { id: { in: goals.map((goal) => goal.id) } }, data: { review_status: IepGoalReviewStatus.APPROVED } });
  await prismaClient.iepGoalVersion.updateMany({ where: { id: { in: goals.map((goal) => goal.versions[0]!.id) } }, data: { approved_at: new Date() } });
}

// Plans of a week or a month, as the system made them before the plan of the year, for the tests of what carries from one plan to the next.
// They belong to no academic year, so a student may have many of them; with a year a student has one plan (unique index of iep_plans).
// Like the job, a stretch a plan already covers is left out.
export async function prepareLegacyPlans(studentId: string, periods: PlanPeriod[]): Promise<number> {
  const plans = await prismaClient.iepPlan.findMany({ where: { student_id: studentId }, select: { period_start: true, period_end: true } });
  const missing = periods.filter((period) => !plans.some((plan) => plan.period_start <= parseIsoDate(period.end) && plan.period_end >= parseIsoDate(period.start)));
  const made = await prismaClient.iepPlan.createManyAndReturn({
    data: missing.map((period) => ({ student_id: studentId, period_start: parseIsoDate(period.start), period_end: parseIsoDate(period.end), weeks: period.weeks ?? 1 })),
    select: { id: true },
  });
  await prismaClient.iepChange.createMany({ data: made.map((plan) => ({ plan_id: plan.id, action: IepAction.PLAN_CREATED, changed_by_id: null })) });
  return made.length;
}

// The weekly work of a semester waits for the Plan IEP of the student to be approved: the IEP tests of the weekly work start with one
// approved for every semester, as the school would have done.
export async function approvePrograms(studentIds: string[]): Promise<void> {
  const author = await seedAuthorId();
  const semesters = await prismaClient.semester.findMany({ select: { id: true, start_date: true } });
  for (const student_id of studentIds) {
    for (const semester of semesters) {
      if ((await prismaClient.iepProgram.count({ where: { student_id, semester_id: semester.id } })) > 0) continue;
      await prismaClient.iepProgram.create({
        data: {
          student_id,
          semester_id: semester.id,
          status: "APPROVED",
          content: emptySections() as unknown as Prisma.InputJsonValue,
          created_by_id: author,
          // Approved as the semester began, so every week of it asks for evidence.
          approved_at: semester.start_date,
          changes: { create: { action: "APPROVED", changed_by_id: author, created_at: semester.start_date } },
        },
      });
    }
  }
}

// A test that writes the Plan IEP of a semester itself: the approved one of the fixture goes, and `approveProgram` marks the new one approved.
export async function clearProgram(studentId: string, semesterId: string): Promise<void> {
  await prismaClient.iepProgram.deleteMany({ where: { student_id: studentId, semester_id: semesterId } });
}

export async function approveProgram(programId: string): Promise<void> {
  const author = await seedAuthorId();
  await prismaClient.iepProgram.update({ where: { id: programId }, data: { status: "APPROVED", approved_at: new Date(), changes: { create: { action: "APPROVED", changed_by_id: author } } } });
}

// `programs: false` leaves the Plan IEP to the test, for the tests of the Plan IEP itself and of the weekly work waiting for it.
export function iepWorld(label: string, options: { programs?: boolean } = {}) {
  const programs = options.programs ?? true;
  const people = createPersonTracker();
  const person = {
    teacherOne: people.create(`${label}-teacher-1`),
    teacherTwo: people.create(`${label}-teacher-2`),
    coordinator: people.create(`${label}-coordinator`),
    coordinatorTwo: people.create(`${label}-coordinator-2`),
    coordinatorSecondary: people.create(`${label}-coordinator-b`),
    coordinatorWide: people.create(`${label}-coordinator-wide`),
    director: people.create(`${label}-director`),
    noIep: people.create(`${label}-none`),
  };
  let ids: Record<string, string> = {};

  async function signIn(who: TestPerson, permissions: Permission[], unit: string | null = PRIMARY) {
    await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, who.sub));
    FakeCentral.grant(who.sub, { permissions });
    if (unit) FakeCentral.employeeUnit(who.sub, unit);
    return hubCookie(who);
  }

  // A person for calling a service straight: a user of Learnspace with no Hub cookie.
  async function principal(who: TestPerson, permissions: Permission[]): Promise<AuthPrincipal> {
    await signIn(who, permissions);
    const user = await UserService.upsertFromHub({ personId: who.sub, email: who.email, fullName: who.email, role: "Staff", permissions, entitlementVersion: 1, unitCentralId: PRIMARY });
    const claims = { iss: "mws-hub", aud: "mws-apps", sub: who.sub, email: who.email, source: "employee", tags: [], sid: who.sub, jti: who.sub, iat: 0, exp: 0 } satisfies HubSessionClaims;
    return { user, claims };
  }

  async function call<T>(method: string, path: string, cookie: string, body: unknown = {}): Promise<Result<T>> {
    const res = await web.request(path, {
      method,
      headers: { cookie, ...(method === "GET" ? {} : { "content-type": "application/json" }) },
      ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
    });
    return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
  }

  const readPlan = (planId: string, cookie: string, week?: string) => call<IepDesignResponse>("GET", `/api/iep/plans/${planId}${week ? `?week=${week}` : ""}`, cookie);

  const api = {
    // Plans are prepared by the system, not made by a person: this prepares the week that starts on `period_start` for the
    // student, as the job does, and reads its design as the person of the cookie.
    createPlan: async (student: string, cookie: string, over: { period_start?: string } = {}) => {
      const start = over.period_start ?? monday(0);
      await prepareLegacyPlans(ids[student]!, [{ start, end: weekEndOf(start) }]);
      const plan = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: ids[student], period_start: new Date(`${start}T00:00:00Z`) }, select: { id: true } });
      return call<IepDesignResponse>("GET", `/api/iep/plans/${plan.id}`, cookie);
    },
    // A goal written by hand, as before the Plan IEP held them, then the plan as the person of the cookie reads it.
    addGoal: async (planId: string, cookie: string, body: HandGoal = goal()) => {
      await writeHandGoals(planId, [body], await seedAuthorId());
      return readPlan(planId, cookie, body.week_starting);
    },
    reviseGoal: async (goalId: string, cookie: string, body: HandGoal) => readPlan(await reviseHandGoal(goalId, body, await seedAuthorId()), cookie, body.week_starting),
    reopenGoal: (goalId: string, cookie: string, body: Record<string, unknown>) => call<IepDesignResponse>("POST", `/api/iep/goals/${goalId}/reopen`, cookie, body),
    deleteGoal: (goalId: string, cookie: string, version: number | string = 1) => call<IepDesignResponse>("DELETE", `/api/iep/goals/${goalId}?expected_lifecycle_version=${version}`, cookie),
    // The plan ready with its goals approved, as the approval of the Plan IEP leaves it.
    markReady: async (planId: string, cookie: string) => {
      await makePlanReady(planId);
      return readPlan(planId, cookie);
    },
    student: (student: string, cookie: string) => call<IepDesignResponse>("GET", `/api/iep/students/${ids[student]}`, cookie),
    plan: (planId: string, cookie: string) => readPlan(planId, cookie),
    // A plan with one goal for the student, written by their SE teacher. Returns the plan id and the design.
    draftPlan: async (student: string, teacher: TestPerson, over: Record<string, unknown> = {}) => {
      const cookie = await signIn(teacher, WRITER);
      const created = await api.createPlan(student, cookie, over);
      const added = await api.addGoal(created.body.data!.plan!.id, cookie);
      return { planId: created.body.data!.plan!.id, design: added.body.data! };
    },
    // The same, ready.
    readyPlan: async (student: string, teacher: TestPerson, over: Record<string, unknown> = {}) => {
      const draft = await api.draftPlan(student, teacher, over);
      const ready = await api.markReady(draft.planId, await signIn(person.coordinator, MANAGER));
      return { planId: draft.planId, design: ready.body.data! };
    },
  };

  return {
    ...person,
    people,
    api,
    signIn,
    principal,
    call,
    ids: () => ids,
    id: (student: string) => ids[student]!,
    async setup() {
      // Noon at the school, so the day is the same in every time zone the school may use.
      startTestClock();
      await deleteAllTestData();
      await syncTestYear();
      FakeCentral.classes([
        centralClass("a"),
        centralClass("b", { unit_id: SECONDARY, unit_name: "Secondary", grade_id: centralId("grade-7"), grade_name: "Grade 7" }),
      ]);
      await ClassSyncService.syncClasses();
      const inB = { current_class_id: centralId("b"), current_class: "Class b" };
      FakeCentral.students([
        centralStudent("ana", { full_name: "Ana" }),
        centralStudent("cy", { full_name: "Cy" }),
        centralStudent("dee", { full_name: "Dee" }),
        centralStudent("bo", { full_name: "Bo", ...inB }),
      ]);
      FakeCentral.specialEducation([
        centralSpecialEducation("ana", { need_types: ["LEARNING"], learning_support_summary: "Uses visual prompts.", accommodations: "Additional processing time." }),
        centralSpecialEducation("cy", { need_types: ["COMMUNICATION"], learning_support_summary: "Needs short instructions." }),
        centralSpecialEducation("dee", { need_types: ["SENSORY"] }),
        centralSpecialEducation("bo", { need_types: ["PHYSICAL"], current_class_id: centralId("b"), current_class: "Class b" }),
      ]);
      await StudentSyncService.syncStudents();
      const supportBy = (student: string, teacher: TestPerson) =>
        centralSupport(student, `${label}-${student}`, { workforce_member: { ...centralSupport(student, `${label}-${student}`).workforce_member, person_id: teacher.sub, email: teacher.email } });
      // Cy is eligible but has no support teacher yet.
      FakeCentral.supports([supportBy("ana", person.teacherOne), supportBy("dee", person.teacherTwo), supportBy("bo", person.teacherTwo)]);
      await SupportSyncService.syncSupports();
      const students = await prismaClient.student.findMany({ where: { central_id: { in: ["ana", "cy", "dee", "bo"].map((name) => centralId(name)) } } });
      ids = Object.fromEntries(students.map((student) => [student.nick_name, student.id]));
      if (programs) await approvePrograms(Object.values(ids));
    },
    async reset(approve = programs) {
      const studentIds = { in: Object.values(ids) };
      await prismaClient.iepProgram.deleteMany({ where: { student_id: studentIds } });
      await prismaClient.iepReportPublication.deleteMany({ where: { report: { student_id: studentIds } } });
      await prismaClient.iepReport.deleteMany({ where: { student_id: studentIds } });
      await prismaClient.iepWeeklyEvidence.deleteMany({ where: { student_id: studentIds } });
      await prismaClient.iepPlan.deleteMany({ where: { student_id: studentIds } });
      await prismaClient.iepChange.deleteMany({ where: { plan_id: null } });
      if (approve) await approvePrograms(Object.values(ids));
    },
    async teardown() {
      stopTestClock();
      FakeCentral.resetStudents();
      FakeCentral.specialEducation([]);
      FakeCentral.resetSupports();
      FakeCentral.resetClasses();
      await this.reset(false);
      await deleteAllTestData();
      await people.cleanup();
    },
  };
}
