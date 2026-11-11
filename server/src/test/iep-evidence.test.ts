import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { AuthErrorMessage } from "../constants/auth";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { CacheKey, cacheKey } from "../constants/cache";
import { IepErrorMessage, IepEvidenceState } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { IepAction, IepGoalStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { IepEvidenceResponse, IepEvidenceWeeksResponse } from "../model/iep-evidence-model";
import type { IepDesignResponse } from "../model/iep-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { SupportSyncService } from "../service/support-sync-service";
import { addDays, mondayOf, parseIsoDate, todayIn } from "../utils/date";
import { centralId } from "./academic-fixtures";
import { centralClass, deleteAllTestData, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralSpecialEducation, centralStudent, centralSupport } from "./student-fixtures";
import { createPersonTracker, TEST_RUN_ID, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const teacherOne = people.create("ev-teacher-1");
const teacherTwo = people.create("ev-teacher-2");
const coordinator = people.create("ev-coordinator");
const reader = people.create("ev-reader");

const UNIT = centralId("primary");
const READER = [Permission.USE, Permission.IEP_READ];
const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const MANAGER = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];

const THIS_MONDAY = mondayOf(todayIn(SCHOOL_TIME_ZONE));
const LAST_MONDAY = addDays(THIS_MONDAY, -7);
const EARLIER_MONDAY = addDays(THIS_MONDAY, -14);

let ids: Record<string, string> = {};

async function signIn(person: TestPerson, permissions: Permission[]) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  FakeCentral.employeeUnit(person.sub, UNIT);
  return hubCookie(person);
}

async function call<T>(method: string, path: string, cookie: string, body: unknown = {}) {
  const res = await web.request(path, {
    method,
    headers: { cookie, ...(method === "GET" ? {} : { "content-type": "application/json" }) },
    ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const evidencePath = (student: string) => `/api/iep/students/${ids[student]}/evidence`;
const getWeek = (student: string, cookie: string, week = LAST_MONDAY) => call<IepEvidenceResponse>("GET", `${evidencePath(student)}?week_starting=${week}`, cookie);
const saveWeek = (student: string, cookie: string, body: Record<string, unknown>) => call<IepEvidenceResponse>("PUT", evidencePath(student), cookie, body);
const submitWeek = (student: string, cookie: string, body: Record<string, unknown>) => call<IepEvidenceResponse>("POST", `${evidencePath(student)}/submit`, cookie, body);
const reopenWeek = (student: string, cookie: string, body: Record<string, unknown>) => call<IepEvidenceResponse>("POST", `${evidencePath(student)}/reopen`, cookie, body);
const weeks = (student: string, cookie: string, query = "") => call<IepEvidenceWeeksResponse>("GET", `${evidencePath(student)}/weeks${query}`, cookie);

const entry = (goalId: string, over: Record<string, unknown> = {}) => ({
  goal_id: goalId,
  expected_goal_lifecycle_version: 1,
  score: 3,
  achievement_confirmed: false,
  strategy_support: "Picture cards",
  response_outcome: "Greeted two classmates with a prompt",
  strengths: "Warm and eager",
  support_needs: "A reminder at the door",
  home_school_connection: "Practise names at dinner",
  ...over,
});

const week = (entries: unknown[], over: Record<string, unknown> = {}) => ({ week_starting: LAST_MONDAY, expected_version: 0, entries, ...over });

// A ready plan with one goal for each owner, null for a goal nobody is responsible for. Returns the goal ids in order.
let goalNumber = 0;
async function readyPlan(student: string, owners: (TestPerson | null)[]): Promise<string[]> {
  const manager = await signIn(coordinator, MANAGER);
  for (const index of owners.keys()) {
    const res = await call<IepDesignResponse>("POST", `/api/iep/students/${ids[student]}/goals`, manager, {
      goal_points: [`Goal ${index + 1} (${++goalNumber})`],
      strategy_points: ["Visual schedule"],
      criteria_points: ["Four days of five"],
      effective_from: "2026-08-01",
      effective_to: "2027-12-31",
    });
    expect(res.status).toBe(201);
  }
  // Goals are given to the SE teacher of the student when they are made; a test that needs another owner, or none, sets it here.
  const made = await prismaClient.iepGoal.findMany({ where: { plan: { student_id: ids[student] } }, orderBy: { created_at: "asc" }, select: { versions: { select: { id: true } } } });
  for (const [index, owner] of owners.entries()) {
    const versionId = made[index]!.versions[0]!.id;
    await prismaClient.iepGoalOwner.deleteMany({ where: { version_id: versionId } });
    if (owner) await prismaClient.iepGoalOwner.create({ data: { version_id: versionId, member_person_id: owner.sub, member_name: "Teacher", member_email: owner.email } });
  }
  const design = await call<IepDesignResponse>("GET", `/api/iep/students/${ids[student]}`, manager);
  const ready = await call<IepDesignResponse>("PUT", `/api/iep/students/${ids[student]}/readiness`, manager, { expected_version: design.body.data!.version, readiness: "READY" });
  expect(ready.status).toBe(200);
  return ready.body.data!.goals.map((goal) => goal.id);
}

describe("IEP weekly evidence", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a")]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([centralStudent("ana", { full_name: "Ana" }), centralStudent("dee", { full_name: "Dee" })]);
    FakeCentral.specialEducation([centralSpecialEducation("ana", { need_types: ["LEARNING"] }), centralSpecialEducation("dee", { need_types: ["SENSORY"] })]);
    await StudentSyncService.syncStudents();
    const supportBy = (student: string, teacher: TestPerson) =>
      centralSupport(student, `ev-${student}`, {
        workforce_member: { ...centralSupport(student, `ev-${student}`).workforce_member, person_id: teacher.sub, email: teacher.email },
      });
    // One SE teacher each: teacher one for Ana, teacher two for Dee.
    FakeCentral.supports([supportBy("ana", teacherOne), supportBy("dee", teacherTwo)]);
    await SupportSyncService.syncSupports();
    const students = await prismaClient.student.findMany({ where: { central_id: { in: ["ana", "dee"].map((label) => centralId(label)) } } });
    ids = Object.fromEntries(students.map((student) => [student.nick_name, student.id]));
  });

  beforeEach(async () => {
    await prismaClient.iepWeeklyEvidence.deleteMany({ where: { student_id: { in: Object.values(ids) } } });
    await prismaClient.iepPlan.deleteMany({ where: { student_id: { in: Object.values(ids) } } });
    await prismaClient.iepChange.deleteMany({ where: { plan_id: null } });
  });

  afterAll(async () => {
    FakeCentral.resetStudents();
    FakeCentral.specialEducation([]);
    FakeCentral.resetSupports();
    FakeCentral.resetClasses();
    await prismaClient.iepWeeklyEvidence.deleteMany({ where: { student_id: { in: Object.values(ids) } } });
    await prismaClient.iepPlan.deleteMany({ where: { student_id: { in: Object.values(ids) } } });
    await prismaClient.iepChange.deleteMany({ where: { plan_id: null } });
    await deleteAllTestData();
    await people.cleanup();
  });

  describe("reading a week", () => {
    it("says a week is not started, with the active goals to write against", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);

      const res = await getWeek("ana", await signIn(teacherOne, WRITER));

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ state: IepEvidenceState.NOT_STARTED, version: 0, entries: [], can_write: true, can_manage: false, week_starting: LAST_MONDAY });
      expect(res.body.data!.goals).toMatchObject([{ id: goalId, lifecycle_version: 1, can_write: true }]);
    });

    it("lets a reader see a week but not write it", async () => {
      await readyPlan("ana", [teacherOne]);

      const res = await getWeek("ana", await signIn(teacherOne, READER));

      expect(res.status).toBe(200);
      expect(res.body.data!.can_write).toBe(false);
      expect(res.body.data!.goals[0]!.can_write).toBe(false);
    });

    it("refuses a student out of reach, and says 404 for one that does not exist", async () => {
      expect((await getWeek("dee", await signIn(teacherOne, READER))).status).toBe(403);
      const res = await call("GET", `/api/iep/students/${crypto.randomUUID()}/evidence?week_starting=${LAST_MONDAY}`, await signIn(teacherOne, READER));
      expect(res.status).toBe(404);
    });

    it("refuses a week that is not a Monday, or is missing", async () => {
      const cookie = await signIn(teacherOne, READER);
      expect((await getWeek("ana", cookie, addDays(LAST_MONDAY, 1))).status).toBe(400);
      expect((await call("GET", evidencePath("ana"), cookie)).status).toBe(400);
    });
  });

  describe("saving a draft", () => {
    it("saves entries and returns them with the goal they were written against", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);

      const res = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(goalId!, { activity: "Morning circle", setting: "Classroom" })]));

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ state: IepEvidenceState.DRAFT, version: 1, submitted_at: null });
      expect(res.body.data!.entries).toMatchObject([{ goal_id: goalId, goal_version: 1, goal_lifecycle_version: 1, score: 3, activity: "Morning circle", setting: "Classroom", frequency: null, author: teacherOne.email }]);
    });

    it("replaces the entries on the next save and raises the version", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));

      const res = await saveWeek("ana", cookie, week([entry(goalId!, { score: 4 })], { expected_version: 1 }));

      expect(res.body.data).toMatchObject({ version: 2 });
      expect(res.body.data!.entries.map((item) => item.score)).toEqual([4]);
    });

    it("refuses a stale version", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));

      const res = await saveWeek("ana", cookie, week([entry(goalId!)], { expected_version: 0 }));

      expect(res.status).toBe(409);
      expect(res.body.errors).toBe(IepErrorMessage.VERSION_CONFLICT);
    });

    it("needs a ready IEP", async () => {
      const manager = await signIn(coordinator, MANAGER);
      const added = await call<IepDesignResponse>("POST", `/api/iep/students/${ids.ana}/goals`, manager, {
        goal_points: ["G"], strategy_points: ["S"], criteria_points: ["C"], effective_from: "2026-08-01", effective_to: "2027-12-31",
      });
      const goalId = added.body.data!.goals[0]!.id;

      const res = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(goalId)]));

      expect(res.status).toBe(409);
      expect(res.body.errors).toBe(IepErrorMessage.EVIDENCE_NEEDS_READY_PLAN);
    });

    it("refuses a week that has not started yet", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);

      const res = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(goalId!)], { week_starting: addDays(THIS_MONDAY, 7) }));

      expect(res.status).toBe(400);
      expect(res.body.errors).toBe(IepErrorMessage.WEEK_IN_FUTURE);
    });

    describe("the period of a goal", () => {
      const setPeriod = (goalId: string, from: string, to: string | null) =>
        prismaClient.iepGoalVersion.updateMany({ where: { goal_id: goalId }, data: { effective_from: new Date(`${from}T00:00:00Z`), effective_to: to ? new Date(`${to}T00:00:00Z`) : null } });

      it("refuses a week before the goal was in effect, and accepts the week it starts in", async () => {
        const [goalId] = await readyPlan("ana", [teacherOne]);
        const cookie = await signIn(teacherOne, WRITER);
        const startsMidWeek = addDays(EARLIER_MONDAY, 3);
        await setPeriod(goalId!, startsMidWeek, null);

        const before = await saveWeek("ana", cookie, week([entry(goalId!)], { week_starting: addDays(EARLIER_MONDAY, -7) }));
        const during = await saveWeek("ana", cookie, week([entry(goalId!)], { week_starting: EARLIER_MONDAY }));

        expect(before.status).toBe(400);
        expect(before.body.errors).toBe(IepErrorMessage.EVIDENCE_GOAL_OUT_OF_PERIOD);
        expect(during.status).toBe(200);
      });

      it("refuses a week after the goal ended, and accepts the week it ends in", async () => {
        const [goalId] = await readyPlan("ana", [teacherOne]);
        const cookie = await signIn(teacherOne, WRITER);
        await setPeriod(goalId!, "2026-08-01", addDays(EARLIER_MONDAY, 2));

        const after = await saveWeek("ana", cookie, week([entry(goalId!)], { week_starting: LAST_MONDAY }));
        const during = await saveWeek("ana", cookie, week([entry(goalId!)], { week_starting: EARLIER_MONDAY }));

        expect(after.status).toBe(400);
        expect(during.status).toBe(200);
      });

      it("says per goal whether it is in effect in the week", async () => {
        const [first, second] = await readyPlan("ana", [teacherOne, teacherOne]);
        await setPeriod(second!, THIS_MONDAY, null);

        const res = await getWeek("ana", await signIn(teacherOne, WRITER), EARLIER_MONDAY);

        expect(res.body.data!.goals.map((goal) => [goal.id, goal.in_effect])).toEqual([[first!, true], [second!, false]]);
      });
    });

    it("refuses a goal that is not an active goal of this student", async () => {
      await readyPlan("ana", [teacherOne]);
      const res = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(crypto.randomUUID())]));
      expect(res.status).toBe(400);
      expect(res.body.errors).toBe(IepErrorMessage.EVIDENCE_GOAL_UNKNOWN);
    });

    it("refuses an entry written against an older version of the goal", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const res = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(goalId!, { expected_goal_lifecycle_version: 7 })]));
      expect(res.status).toBe(409);
      expect(res.body.errors).toBe(IepErrorMessage.EVIDENCE_GOAL_STALE);
    });

    it("lets a teacher write only the goals they are responsible for", async () => {
      const [mine, theirs] = await readyPlan("ana", [teacherOne, null]);

      const res = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(theirs!)]));
      const own = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(mine!)]));

      expect(res.status).toBe(403);
      expect(res.body.errors).toBe(IepErrorMessage.EVIDENCE_GOAL_NOT_YOURS);
      expect(own.status).toBe(200);
    });

    it("keeps the entries of goals the teacher does not own when the teacher saves their own", async () => {
      const [mine, theirs] = await readyPlan("ana", [teacherOne, null]);
      await saveWeek("ana", await signIn(coordinator, MANAGER), week([entry(theirs!, { score: 2 })]));

      const res = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(mine!, { score: 5 })], { expected_version: 1 }));

      expect(res.body.data!.entries.map((item) => [item.goal_id, item.score, item.author])).toEqual([
        [theirs!, 2, coordinator.email],
        [mine!, 5, teacherOne.email],
      ]);
    });

    it("lets a manager write any goal of the unit's students", async () => {
      const [mine, theirs] = await readyPlan("ana", [teacherOne, null]);
      const res = await saveWeek("ana", await signIn(coordinator, MANAGER), week([entry(mine!), entry(theirs!)]));
      expect(res.status).toBe(200);
      expect(res.body.data!.entries).toHaveLength(2);
    });

    it("refuses a reader, and a teacher who does not support the student", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      expect((await saveWeek("ana", await signIn(reader, READER), week([entry(goalId!)]))).status).toBe(403);
      expect((await saveWeek("ana", await signIn(teacherTwo, WRITER), week([entry(goalId!)]))).status).toBe(403);
    });

    describe("validation", () => {
      const rejects = async (over: Record<string, unknown>, entries?: unknown[]) => {
        const [goalId] = await readyPlan("ana", [teacherOne]);
        const res = await saveWeek("ana", await signIn(teacherOne, WRITER), entries ? week(entries) : week([entry(goalId!, over)]));
        expect(res.status).toBe(400);
        return res.body.errors;
      };

      it("keeps the score from 1 to 5", async () => {
        expect(await rejects({ score: 0 })).toContain(IepErrorMessage.INVALID_SCORE);
        expect(await rejects({ score: 6 })).toContain(IepErrorMessage.INVALID_SCORE);
        expect(await rejects({ score: 2.5 })).toContain(IepErrorMessage.INVALID_SCORE);
      });

      it("lets only a score of 4 or 5 confirm an achievement", async () => {
        expect(await rejects({ score: 3, achievement_confirmed: true })).toContain(IepErrorMessage.ACHIEVEMENT_SCORE);
      });

      it("needs each text, and keeps it within its limit", async () => {
        expect(await rejects({ strategy_support: "  " })).toBeDefined();
        expect(await rejects({ response_outcome: "x".repeat(LIMITS.IEP_EVIDENCE_OUTCOME_MAX + 1) })).toBeDefined();
        expect(await rejects({ strengths: "x".repeat(LIMITS.IEP_EVIDENCE_TEXT_MAX + 1) })).toBeDefined();
        expect(await rejects({ activity: "x".repeat(LIMITS.IEP_EVIDENCE_CONTEXT_MAX + 1) })).toBeDefined();
      });

      it("accepts the texts at exactly their limit", async () => {
        const [goalId] = await readyPlan("ana", [teacherOne]);
        const res = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(goalId!, {
          response_outcome: "x".repeat(LIMITS.IEP_EVIDENCE_OUTCOME_MAX),
          strengths: "y".repeat(LIMITS.IEP_EVIDENCE_TEXT_MAX),
          activity: "z".repeat(LIMITS.IEP_EVIDENCE_CONTEXT_MAX),
        })]));
        expect(res.status).toBe(200);
      });

      it("refuses the same goal twice, an unknown field, and a Sunday", async () => {
        const [goalId] = await readyPlan("ana", [teacherOne]);
        const cookie = await signIn(teacherOne, WRITER);
        expect((await saveWeek("ana", cookie, week([entry(goalId!), entry(goalId!)]))).body.errors).toContain(IepErrorMessage.DUPLICATE_GOAL_ENTRY);
        expect((await saveWeek("ana", cookie, week([entry(goalId!, { surprise: true })]))).status).toBe(400);
        expect((await saveWeek("ana", cookie, week([entry(goalId!)], { week_starting: addDays(LAST_MONDAY, -1) }))).status).toBe(400);
      });
    });
  });

  describe("submitting", () => {
    it("locks the week and records it", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));

      const res = await submitWeek("ana", cookie, week([entry(goalId!, { score: 4 })], { expected_version: 1 }));

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ state: IepEvidenceState.SUBMITTED, version: 2, can_write: false });
      expect(res.body.data!.submitted_at).not.toBeNull();
      expect(res.body.data!.entries[0]!.score).toBe(4);
      const changes = await prismaClient.iepChange.findMany({ where: { action: IepAction.EVIDENCE_SUBMITTED, plan: { student_id: ids.ana } } });
      expect(changes).toHaveLength(1);
      expect(changes[0]!.evidence_id).not.toBeNull();
    });

    it("refuses a save or another submit once submitted", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }));

      const save = await saveWeek("ana", cookie, week([entry(goalId!)], { expected_version: 2 }));
      const again = await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 2 }));

      expect(save.status).toBe(409);
      expect(save.body.errors).toBe(IepErrorMessage.EVIDENCE_LOCKED);
      expect(again.status).toBe(409);
    });

    it("needs a saved draft, and at least one goal", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);

      const none = await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }));
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      const empty = await submitWeek("ana", cookie, week([], { expected_version: 1 }));

      expect(none.status).toBe(404);
      expect(none.body.errors).toBe(IepErrorMessage.EVIDENCE_NOT_FOUND);
      expect(empty.status).toBe(400);
      expect(empty.body.errors).toContain(IepErrorMessage.EVIDENCE_NEEDS_ENTRY);
    });

    it("refuses a stale version", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      expect((await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 5 }))).status).toBe(409);
    });

    describe("a confirmed achievement", () => {
      it("turns the goal into achieved, raises its version and the plan's, and logs it", async () => {
        const [goalId] = await readyPlan("ana", [teacherOne]);
        const cookie = await signIn(teacherOne, WRITER);
        const planBefore = await prismaClient.iepPlan.findUniqueOrThrow({ where: { student_id: ids.ana! } });
        await saveWeek("ana", cookie, week([entry(goalId!, { score: 5, achievement_confirmed: true })]));

        const res = await submitWeek("ana", cookie, week([entry(goalId!, { score: 5, achievement_confirmed: true })], { expected_version: 1 }));

        expect(res.status).toBe(200);
        const stored = await prismaClient.iepGoal.findUniqueOrThrow({ where: { id: goalId! } });
        expect(stored).toMatchObject({ status: IepGoalStatus.ACHIEVED, lifecycle_version: 2 });
        expect(stored.achieved_at).not.toBeNull();
        const planAfter = await prismaClient.iepPlan.findUniqueOrThrow({ where: { student_id: ids.ana! } });
        expect(planAfter.version).toBe(planBefore.version + 1);
        expect(await prismaClient.iepChange.count({ where: { action: IepAction.GOAL_ACHIEVED, goal_id: goalId! } })).toBe(1);
        expect(res.body.data!.goals).toEqual([]);
        expect(res.body.data!.entries[0]!.goal_lifecycle_version).toBe(1);
      });

      it("counts an achievement a manager saved in the draft for a goal the teacher does not own", async () => {
        const [mine, theirs] = await readyPlan("ana", [teacherOne, null]);
        await saveWeek("ana", await signIn(coordinator, MANAGER), week([entry(theirs!, { score: 5, achievement_confirmed: true })]));

        await submitWeek("ana", await signIn(teacherOne, WRITER), week([entry(mine!)], { expected_version: 1 }));

        expect((await prismaClient.iepGoal.findUniqueOrThrow({ where: { id: theirs! } })).status).toBe(IepGoalStatus.ACHIEVED);
        expect((await prismaClient.iepGoal.findUniqueOrThrow({ where: { id: mine! } })).status).toBe(IepGoalStatus.ACTIVE);
      });

      it("changes nothing when the submit is refused", async () => {
        const [goalId] = await readyPlan("ana", [teacherOne]);
        const cookie = await signIn(teacherOne, WRITER);
        await saveWeek("ana", cookie, week([entry(goalId!, { score: 5, achievement_confirmed: true })]));
        await prismaClient.iepGoal.update({ where: { id: goalId! }, data: { lifecycle_version: { increment: 1 } } });

        const res = await submitWeek("ana", cookie, week([entry(goalId!, { score: 5, achievement_confirmed: true })], { expected_version: 1 }));

        expect(res.status).toBe(409);
        expect((await prismaClient.iepWeeklyEvidence.findFirstOrThrow({ where: { student_id: ids.ana! } })).status).toBe("DRAFT");
        expect((await prismaClient.iepGoal.findUniqueOrThrow({ where: { id: goalId! } })).status).toBe(IepGoalStatus.ACTIVE);
      });
    });
  });

  describe("discarding a draft", () => {
    const discard = (student: string, cookie: string, version: number | string = 1, week_starting = LAST_MONDAY) =>
      call<IepEvidenceResponse>("DELETE", `${evidencePath(student)}?week_starting=${week_starting}&expected_version=${version}`, cookie);
    async function drafted() {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      return { goalId: goalId!, cookie };
    }

    it("throws away a draft started by mistake, and leaves a note in the plan", async () => {
      const { cookie } = await drafted();

      const res = await discard("ana", cookie);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ state: IepEvidenceState.NOT_STARTED, version: 0, entries: [] });
      expect(await prismaClient.iepWeeklyEvidence.count({ where: { student_id: ids.ana! } })).toBe(0);
      const note = await prismaClient.iepChange.findFirstOrThrow({ where: { action: IepAction.EVIDENCE_DISCARDED } });
      expect(note.reason).toBe(`Week of ${LAST_MONDAY}`);
    });

    it("lets a manager discard it too, and the week can be written again", async () => {
      const { goalId, cookie } = await drafted();

      expect((await discard("ana", await signIn(coordinator, MANAGER))).status).toBe(200);
      expect((await saveWeek("ana", cookie, week([entry(goalId)]))).status).toBe(200);
    });

    it("refuses a submitted week, which is reopened instead", async () => {
      const { goalId, cookie } = await drafted();
      await submitWeek("ana", cookie, week([entry(goalId)], { expected_version: 1 }));

      const res = await discard("ana", cookie, 2);

      expect(res).toEqual({ status: 409, body: { errors: IepErrorMessage.EVIDENCE_NOT_DRAFT } });
      expect(await prismaClient.iepWeeklyEvidence.count({ where: { student_id: ids.ana! } })).toBe(1);
    });

    it("refuses a week with no draft, an older version, and bad input", async () => {
      const { cookie } = await drafted();

      expect((await discard("ana", cookie, 1, "2026-10-05")).status).toBe(404);
      expect((await discard("ana", cookie, 9)).status).toBe(409);
      expect((await discard("ana", cookie, "x")).status).toBe(400);
      expect((await discard("ana", cookie, 1, "2026-10-06")).status).toBe(400);
    });

    it("is for someone who writes the student's goals, not a reader or a teacher of another student", async () => {
      await drafted();

      expect((await discard("ana", await signIn(teacherOne, READER))).status).toBe(403);
      expect((await discard("ana", await signIn(teacherTwo, WRITER))).status).toBe(403);
    });
  });

  describe("reopening", () => {
    async function submitted() {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }));
      return goalId!;
    }
    const reopenBody = (over: Record<string, unknown> = {}) => ({ week_starting: LAST_MONDAY, expected_version: 2, reason: "A score was wrong", confirmed: true, ...over });

    it("lets a manager open a submitted week again, with the reason in the log", async () => {
      await submitted();

      const res = await reopenWeek("ana", await signIn(coordinator, MANAGER), reopenBody());

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ state: IepEvidenceState.DRAFT, version: 3, submitted_at: null });
      const log = await prismaClient.iepChange.findFirstOrThrow({ where: { action: IepAction.EVIDENCE_REOPENED } });
      expect(log.reason).toBe("A score was wrong");
    });

    it("lets the teacher write the week again after it is reopened", async () => {
      const goalId = await submitted();
      await reopenWeek("ana", await signIn(coordinator, MANAGER), reopenBody());

      const res = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(goalId, { score: 2 })], { expected_version: 3 }));

      expect(res.status).toBe(200);
    });

    it("refuses a teacher, because reopening is for managers", async () => {
      await submitted();
      const res = await reopenWeek("ana", await signIn(teacherOne, WRITER), reopenBody());
      expect(res.status).toBe(403);
      expect(res.body.errors).toBe(AuthErrorMessage.ACCESS_DENIED);
    });

    it("needs a reason and a confirmation", async () => {
      await submitted();
      const cookie = await signIn(coordinator, MANAGER);
      expect((await reopenWeek("ana", cookie, reopenBody({ reason: "  " }))).body.errors).toContain(IepErrorMessage.REASON_REQUIRED);
      expect((await reopenWeek("ana", cookie, reopenBody({ confirmed: false }))).body.errors).toContain(IepErrorMessage.CONFIRM_REQUIRED);
    });

    it("refuses a week that is still a draft, and a stale version", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(goalId!)]));
      const cookie = await signIn(coordinator, MANAGER);

      const draft = await reopenWeek("ana", cookie, reopenBody({ expected_version: 1 }));
      const stale = await reopenWeek("ana", cookie, reopenBody({ expected_version: 9 }));

      expect(draft.status).toBe(409);
      expect(draft.body.errors).toBe(IepErrorMessage.EVIDENCE_NOT_SUBMITTED);
      expect(stale.status).toBe(409);
    });

    it("is refused while the week's confirmed achievement still stands, and allowed after the goal is reopened", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      const achieving = entry(goalId!, { score: 5, achievement_confirmed: true });
      await saveWeek("ana", cookie, week([achieving]));
      await submitWeek("ana", cookie, week([achieving], { expected_version: 1 }));
      const manager = await signIn(coordinator, MANAGER);

      const blocked = await reopenWeek("ana", manager, reopenBody());
      await call("POST", `/api/iep/goals/${goalId}/reopen`, manager, { expected_lifecycle_version: 2, reason: "Slipped back", confirmed: true });
      const allowed = await reopenWeek("ana", manager, reopenBody());

      expect(blocked.status).toBe(409);
      expect(blocked.body.errors).toBe(IepErrorMessage.EVIDENCE_REOPEN_ACHIEVED);
      expect(allowed.status).toBe(200);
    });
  });

  describe("the weeks of a student", () => {
    it("names the recent weeks that have no school, so a picker can say so", async () => {
      const cookie = await signIn(teacherOne, READER);
      const holiday = await prismaClient.schoolHoliday.create({
        data: { name: `${TEST_RUN_ID}-picker`, start_date: parseIsoDate(EARLIER_MONDAY), end_date: parseIsoDate(addDays(EARLIER_MONDAY, 4)), created_by_id: (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: teacherOne.sub } })).id },
      });
      try {
        const res = await weeks("ana", cookie);
        expect(res.body.data!.no_school_weeks).toEqual([EARLIER_MONDAY]);
      } finally {
        await prismaClient.schoolHoliday.delete({ where: { id: holiday.id } });
      }
    });

    it("lists the weeks newest first, with their state and how many goals were written", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)], { week_starting: EARLIER_MONDAY }));
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }));

      const res = await weeks("ana", cookie);

      expect(res.body.data!.items.map((item) => [item.week_starting, item.state, item.entry_count])).toEqual([
        [LAST_MONDAY, IepEvidenceState.SUBMITTED, 1],
        [EARLIER_MONDAY, IepEvidenceState.DRAFT, 1],
      ]);
      expect(res.body.data!.paging).toEqual({ page: 1, size: LIMITS.IEP_WEEKS_SIZE_DEFAULT, total: 2, total_pages: 1 });
    });

    it("pages the list, and refuses a size beyond the limit", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)], { week_starting: EARLIER_MONDAY }));
      await saveWeek("ana", cookie, week([entry(goalId!)]));

      const second = await weeks("ana", cookie, "?page=2&size=1");

      expect(second.body.data!.items.map((item) => item.week_starting)).toEqual([EARLIER_MONDAY]);
      expect((await weeks("ana", cookie, `?size=${LIMITS.IEP_WEEKS_SIZE_MAX + 1}`)).status).toBe(400);
    });

    it("refuses a student out of reach", async () => {
      expect((await weeks("dee", await signIn(teacherOne, READER))).status).toBe(403);
    });
  });
});
