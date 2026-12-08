import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { AuthErrorMessage } from "../constants/auth";
import { IepErrorMessage, IepEvidenceState } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { IepAction, IepGoalStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { IepEvidenceResponse, IepEvidenceWeeksResponse } from "../model/iep-evidence-model";
import { addDays, parseIsoDate } from "../utils/date";
import { weekEndOf } from "../utils/iep-plan-period";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { goal as goalBody, iepWorld, MANAGER, monday, READER, THIS_MONDAY, WEEK_NOTES, WRITER } from "./iep-world";
import { TEST_RUN_ID, type TestPerson, seedPhoto } from "./test-utils";

const world = iepWorld("ev");
const { api, signIn, call, teacherOne, teacherTwo, coordinator } = world;
const reader = world.noIep;

const LAST_MONDAY = monday(-1);
// The plans of these tests are of last week.
const PLAN_START = LAST_MONDAY;

// The plan each student works in, set when the test makes it ready.
const planOf: Record<string, string> = {};

const evidencePath = (student: string) => `/api/iep/plans/${planOf[student]}/evidence`;
const getWeek = (student: string, cookie: string, week = LAST_MONDAY) => call<IepEvidenceResponse>("GET", `${evidencePath(student)}?week_starting=${week}`, cookie);
const saveWeek = (student: string, cookie: string, body: Record<string, unknown>) => call<IepEvidenceResponse>("PUT", evidencePath(student), cookie, body);
const submitWeek = async (student: string, cookie: string, body: Record<string, unknown>, photo = true) => {
  if (photo) await seedPhoto(planOf[student]!, String(body.week_starting));
  return call<IepEvidenceResponse>("POST", `${evidencePath(student)}/submit`, cookie, body);
};
const reopenWeek = (student: string, cookie: string, body: Record<string, unknown>) => call<IepEvidenceResponse>("POST", `${evidencePath(student)}/reopen`, cookie, body);
const weeks = (student: string, cookie: string) => call<IepEvidenceWeeksResponse>("GET", `${evidencePath(student)}/weeks`, cookie);

const entry = (goalId: string, over: Record<string, unknown> = {}) => ({
  goal_id: goalId,
  expected_goal_lifecycle_version: 1,
  score: 3,
  achievement_confirmed: false,
  strategy_support: "Picture cards",
  response_outcome: "Greeted two classmates with a prompt",
  ...over,
});

const week = (entries: unknown[], over: Record<string, unknown> = {}) => ({ week_starting: LAST_MONDAY, expected_version: 0, entries, ...WEEK_NOTES, ...over });

// A ready plan with one goal for each owner, null for a goal nobody is responsible for. Returns the goal ids in order.
let goalNumber = 0;
async function readyPlan(student: string, owners: (TestPerson | null)[], start = PLAN_START): Promise<string[]> {
  const manager = await signIn(coordinator, MANAGER);
  const author = await signIn(student === "dee" ? teacherTwo : teacherOne, WRITER);
  const created = await api.createPlan(student, author, { period_start: start });
  expect(created.status).toBe(200);
  const planId = created.body.data!.plan!.id;
  planOf[student] = planId;
  for (const index of owners.keys()) {
    const res = await api.addGoal(planId, author, goalBody({ goal_points: [`Goal ${index + 1} (${++goalNumber})`] }));
    expect(res.status).toBe(201);
  }
  // Goals are given to the SE teacher of the student when they are made; a test that needs another owner, or none, sets it here.
  const made = await prismaClient.iepGoal.findMany({ where: { plan_id: planId }, orderBy: { created_at: "asc" }, select: { versions: { select: { id: true } } } });
  for (const [index, owner] of owners.entries()) {
    const versionId = made[index]!.versions[0]!.id;
    await prismaClient.iepGoalOwner.deleteMany({ where: { version_id: versionId } });
    if (owner) await prismaClient.iepGoalOwner.create({ data: { version_id: versionId, member_person_id: owner.sub, member_name: "Teacher", member_email: owner.email } });
  }
  const design = await api.plan(planId, manager);
  const ready = await api.readiness(planId, manager, { expected_version: design.body.data!.version, readiness: "READY" });
  expect(ready.status).toBe(200);
  return ready.body.data!.goals.map((goal) => goal.id);
}

describe("IEP weekly evidence", () => {
  beforeAll(() => world.setup());
  afterAll(() => world.teardown());
  beforeEach(() => world.reset());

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

    it("refuses a student out of reach, and says 404 for a plan that does not exist", async () => {
      await readyPlan("dee", [teacherTwo]);
      expect((await getWeek("dee", await signIn(teacherOne, READER))).status).toBe(403);
      const res = await call("GET", `/api/iep/plans/${crypto.randomUUID()}/evidence?week_starting=${LAST_MONDAY}`, await signIn(teacherOne, READER));
      expect(res.status).toBe(404);
    });

    it("takes the week of the plan whatever day it starts on, and refuses one that is missing, not a date, or not a week of the plan", async () => {
      await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, READER);
      expect((await getWeek("ana", cookie, LAST_MONDAY)).status).toBe(200);
      expect(await getWeek("ana", cookie, addDays(LAST_MONDAY, 1))).toEqual({ status: 400, body: { errors: IepErrorMessage.EVIDENCE_WEEK_OUTSIDE_PLAN } });
      expect(await getWeek("ana", cookie, "next-monday")).toEqual({ status: 400, body: { errors: IepErrorMessage.INVALID_WEEK } });
      expect((await call("GET", evidencePath("ana"), cookie)).status).toBe(400);
      expect(await getWeek("ana", cookie, addDays(PLAN_START, -7))).toEqual({ status: 400, body: { errors: IepErrorMessage.EVIDENCE_WEEK_OUTSIDE_PLAN } });
      expect((await getWeek("ana", cookie, addDays(PLAN_START, 7))).status).toBe(400);
    });
  });

  describe("saving a draft", () => {
    it("saves entries and returns them with the goal they were written against", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);

      const res = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(goalId!)], { special_note: "Math was heavy this week" }));

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ state: IepEvidenceState.DRAFT, version: 1, submitted_at: null });
      expect(res.body.data!.entries).toMatchObject([{ goal_id: goalId, goal_version: 1, goal_lifecycle_version: 1, score: 3, author: teacherOne.email }]);
      expect(res.body.data).toMatchObject({ strengths: WEEK_NOTES.strengths, challenges: WEEK_NOTES.challenges, special_note: "Math was heavy this week", home_school_points: WEEK_NOTES.home_school_points });
    });

    it("keeps the notes of the week once for the week, empty in a draft that has none, and the special note only when written", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);

      const empty = await saveWeek("ana", cookie, { week_starting: LAST_MONDAY, expected_version: 0, entries: [entry(goalId!)] });

      expect(empty.status).toBe(200);
      expect(empty.body.data).toMatchObject({ strengths: "", challenges: "", special_note: null, home_school_points: [] });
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

    it("needs the plan of the week approved", async () => {
      const draft = await api.draftPlan("ana", teacherOne, { period_start: PLAN_START });
      planOf.ana = draft.planId;

      const res = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(draft.design.goals[0]!.id)]));

      expect(res.status).toBe(409);
      expect(res.body.errors).toBe(IepErrorMessage.EVIDENCE_NEEDS_APPROVED_WEEK);
    });

    it("refuses a week that has not started yet", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne], monday(1));

      const res = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(goalId!)], { week_starting: monday(1) }));

      expect(res.status).toBe(400);
      expect(res.body.errors).toBe(IepErrorMessage.WEEK_IN_FUTURE);
    });

    it("refuses a week outside the plan, before or after it, and accepts the first and the last week", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);

      const before = await saveWeek("ana", cookie, week([entry(goalId!)], { week_starting: addDays(PLAN_START, -7) }));
      const first = await saveWeek("ana", cookie, week([entry(goalId!)], { week_starting: PLAN_START }));

      expect(before).toEqual({ status: 400, body: { errors: IepErrorMessage.EVIDENCE_WEEK_OUTSIDE_PLAN } });
      expect(first.status).toBe(200);
      expect(first.body.data!.plan_id).toBe(planOf.ana!);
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

    it("keeps the coordinator from writing evidence, who guides and reviews", async () => {
      const [mine] = await readyPlan("ana", [teacherOne]);

      const res = await saveWeek("ana", await signIn(coordinator, MANAGER), week([entry(mine!)]));

      expect(res.status).toBe(403);
      expect((await getWeek("ana", await signIn(coordinator, MANAGER))).body.data).toMatchObject({ can_write: false, can_manage: true });
      expect(await prismaClient.iepWeeklyEvidence.count({ where: { student_id: world.id("ana") } })).toBe(0);
    });

    it("refuses a reader, and a teacher who does not support the student", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      expect((await saveWeek("ana", await signIn(reader, READER), week([entry(goalId!)]))).status).toBe(403);
      expect((await saveWeek("ana", await signIn(teacherTwo, WRITER), week([entry(goalId!)]))).status).toBe(403);
    });

    describe("validation", () => {
      const rejects = async (over: Record<string, unknown>, entries?: unknown[]) => {
        await world.reset();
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
      });

      it("keeps the notes of the week within their limits, with the points of the home to one line each and no more than eight", async () => {
        const [goalId] = await readyPlan("ana", [teacherOne]);
        const cookie = await signIn(teacherOne, WRITER);
        const refused = async (over: Record<string, unknown>) => (await saveWeek("ana", cookie, week([entry(goalId!)], over))).status;

        expect(await refused({ strengths: "x".repeat(LIMITS.IEP_EVIDENCE_TEXT_MAX + 1) })).toBe(400);
        expect(await refused({ challenges: "x".repeat(LIMITS.IEP_EVIDENCE_TEXT_MAX + 1) })).toBe(400);
        expect(await refused({ special_note: "x".repeat(LIMITS.IEP_EVIDENCE_TEXT_MAX + 1) })).toBe(400);
        expect(await refused({ home_school_points: Array.from({ length: LIMITS.IEP_POINTS_MAX + 1 }, (_, index) => `Point ${index}`) })).toBe(400);
        expect(await refused({ home_school_points: ["x".repeat(LIMITS.IEP_HOME_POINT_MAX + 1)] })).toBe(400);
        expect(await refused({ home_school_points: ["two\nlines"] })).toBe(400);
      });

      it("no longer takes the notes of each goal", async () => {
        const [goalId] = await readyPlan("ana", [teacherOne]);
        const cookie = await signIn(teacherOne, WRITER);

        expect((await saveWeek("ana", cookie, week([entry(goalId!, { strengths: "per goal" })]))).status).toBe(400);
        expect((await saveWeek("ana", cookie, week([entry(goalId!, { activity: "Morning circle" })]))).status).toBe(400);
      });

      it("accepts the texts at exactly their limit", async () => {
        const [goalId] = await readyPlan("ana", [teacherOne]);
        const res = await saveWeek("ana", await signIn(teacherOne, WRITER), week([entry(goalId!, {
          response_outcome: "x".repeat(LIMITS.IEP_EVIDENCE_OUTCOME_MAX),
        })], { strengths: "y".repeat(LIMITS.IEP_EVIDENCE_TEXT_MAX), challenges: "z".repeat(LIMITS.IEP_EVIDENCE_TEXT_MAX), special_note: "n".repeat(LIMITS.IEP_EVIDENCE_TEXT_MAX), home_school_points: Array.from({ length: LIMITS.IEP_POINTS_MAX }, () => "p".repeat(LIMITS.IEP_HOME_POINT_MAX)) }));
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
    it("needs at least one photo of the week", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));

      const without = await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }), false);
      expect(without.status).toBe(409);
      expect(without.body.errors).toBe(IepErrorMessage.EVIDENCE_PHOTO_REQUIRED);

      expect((await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }))).status).toBe(200);
    });

    it("needs the observation and the recommendations of the month in the last week of it", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      await seedPhoto(planOf.ana!, LAST_MONDAY, false);

      const without = await call<IepEvidenceResponse>("POST", `${evidencePath("ana")}/submit`, cookie, week([entry(goalId!)], { expected_version: 1 }));
      expect(without.status).toBe(409);
      expect(without.body.errors).toBe(IepErrorMessage.MONTH_NOTES_REQUIRED);

      expect((await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }))).status).toBe(200);
    });

    it("locks the week and records it", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));

      const res = await submitWeek("ana", cookie, week([entry(goalId!, { score: 4 })], { expected_version: 1 }));

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ state: IepEvidenceState.SUBMITTED, version: 2, can_write: false });
      expect(res.body.data!.submitted_at).not.toBeNull();
      expect(res.body.data!.entries[0]!.score).toBe(4);
      const changes = await prismaClient.iepChange.findMany({ where: { action: IepAction.EVIDENCE_SUBMITTED, plan: { student_id: world.id("ana") } } });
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

    it("needs the strengths, the challenges and a point for the home, and takes the special note or leaves it out", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      const submit = (over: Record<string, unknown>) => submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1, ...over }));

      for (const over of [{ strengths: "  " }, { challenges: "" }, { home_school_points: [] }]) {
        const res = await submit(over);
        expect(res.status).toBe(400);
        expect(res.body.errors).toContain(IepErrorMessage.EVIDENCE_NEEDS_WEEK_NOTES);
      }
      expect((await submit({ special_note: null })).status).toBe(200);
    });

    it("tells in the plans of the student where the evidence of each week stands", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      const stateOf = async () => (await call<{ items: { period_start: string; evidence_state: string }[] }>("GET", `/api/iep/students/${world.id("ana")}/plans`, cookie)).body.data!.items.find((item) => item.period_start === LAST_MONDAY)?.evidence_state;

      expect(await stateOf()).toBe(IepEvidenceState.NOT_STARTED);
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      expect(await stateOf()).toBe(IepEvidenceState.DRAFT);
      await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }));
      expect(await stateOf()).toBe(IepEvidenceState.SUBMITTED);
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
        const planBefore = await prismaClient.iepPlan.findUniqueOrThrow({ where: { id: planOf.ana! } });
        await saveWeek("ana", cookie, week([entry(goalId!, { score: 5, achievement_confirmed: true })]));

        const res = await submitWeek("ana", cookie, week([entry(goalId!, { score: 5, achievement_confirmed: true })], { expected_version: 1 }));

        expect(res.status).toBe(200);
        const stored = await prismaClient.iepGoal.findUniqueOrThrow({ where: { id: goalId! } });
        expect(stored).toMatchObject({ status: IepGoalStatus.ACHIEVED, lifecycle_version: 2 });
        expect(stored.achieved_at).not.toBeNull();
        const planAfter = await prismaClient.iepPlan.findUniqueOrThrow({ where: { id: planOf.ana! } });
        expect(planAfter.version).toBe(planBefore.version + 1);
        expect(await prismaClient.iepChange.count({ where: { action: IepAction.GOAL_ACHIEVED, goal_id: goalId! } })).toBe(1);
        expect(res.body.data!.goals).toEqual([]);
        expect(res.body.data!.entries[0]!.goal_lifecycle_version).toBe(1);
      });

      it("changes nothing when the submit is refused", async () => {
        const [goalId] = await readyPlan("ana", [teacherOne]);
        const cookie = await signIn(teacherOne, WRITER);
        await saveWeek("ana", cookie, week([entry(goalId!, { score: 5, achievement_confirmed: true })]));
        await prismaClient.iepGoal.update({ where: { id: goalId! }, data: { lifecycle_version: { increment: 1 } } });

        const res = await submitWeek("ana", cookie, week([entry(goalId!, { score: 5, achievement_confirmed: true })], { expected_version: 1 }));

        expect(res.status).toBe(409);
        expect((await prismaClient.iepWeeklyEvidence.findFirstOrThrow({ where: { student_id: world.id("ana") } })).status).toBe("DRAFT");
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
      expect(await prismaClient.iepWeeklyEvidence.count({ where: { student_id: world.id("ana") } })).toBe(0);
      const note = await prismaClient.iepChange.findFirstOrThrow({ where: { action: IepAction.EVIDENCE_DISCARDED } });
      expect(note.reason).toBe(`Week of ${LAST_MONDAY}`);
    });

    it("keeps the coordinator from discarding a draft", async () => {
      await drafted();

      expect((await discard("ana", await signIn(coordinator, MANAGER))).status).toBe(403);
      expect(await prismaClient.iepWeeklyEvidence.count({ where: { student_id: world.id("ana") } })).toBe(1);
    });

    it("refuses a submitted week, which is reopened instead", async () => {
      const { goalId, cookie } = await drafted();
      await submitWeek("ana", cookie, week([entry(goalId)], { expected_version: 1 }));

      const res = await discard("ana", cookie, 2);

      expect(res).toEqual({ status: 409, body: { errors: IepErrorMessage.EVIDENCE_NOT_DRAFT } });
      expect(await prismaClient.iepWeeklyEvidence.count({ where: { student_id: world.id("ana") } })).toBe(1);
    });

    it("refuses a week with no draft, an older version, and bad input", async () => {
      const { cookie } = await drafted();

      expect((await discard("ana", cookie, 1, THIS_MONDAY)).status).toBe(404);
      expect((await discard("ana", cookie, 9)).status).toBe(409);
      expect((await discard("ana", cookie, "x")).status).toBe(400);
      expect((await discard("ana", cookie, 1, "not-a-date")).status).toBe(400);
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

  describe("the weeks of a plan", () => {
    it("names the weeks that have no school, so a picker can say so", async () => {
      await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, READER);
      const holiday = await prismaClient.schoolHoliday.create({
        data: { name: `${TEST_RUN_ID}-picker`, start_date: parseIsoDate(LAST_MONDAY), end_date: parseIsoDate(addDays(LAST_MONDAY, 4)), created_by_id: (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: teacherOne.sub } })).id },
      });
      try {
        const res = await weeks("ana", cookie);
        expect(res.body.data!.no_school_weeks).toEqual([LAST_MONDAY]);
      } finally {
        await prismaClient.schoolHoliday.delete({ where: { id: holiday.id } });
      }
    });

    it("lists the week of the plan with its state and how many goals were written", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));

      const res = await weeks("ana", cookie);

      expect(res.body.data!.items.map((item) => [item.week_starting, item.state, item.entry_count])).toEqual([[LAST_MONDAY, IepEvidenceState.DRAFT, 1]]);
      await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }));
      expect((await weeks("ana", cookie)).body.data!.items[0]!.state).toBe(IepEvidenceState.SUBMITTED);
    });

    it("refuses a student out of reach", async () => {
      await readyPlan("dee", [teacherTwo]);
      expect((await weeks("dee", await signIn(teacherOne, READER))).status).toBe(403);
    });
  });

  describe("a closed plan", () => {
    it("takes no new week, and takes a week the coordinator reopened", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }));
      await prismaClient.iepPlan.update({ where: { id: planOf.ana! }, data: { closed_at: new Date() } });

      expect((await saveWeek("ana", cookie, week([entry(goalId!)], { expected_version: 2 }))).status).toBe(409);
      expect((await reopenWeek("ana", await signIn(coordinator, MANAGER), { week_starting: LAST_MONDAY, expected_version: 2, reason: "A score was wrong", confirmed: true })).status).toBe(200);
      expect((await saveWeek("ana", cookie, week([entry(goalId!, { score: 2 })], { expected_version: 3 }))).status).toBe(200);
    });
  });

  describe("the plan of the week after", () => {
    const prepare = (start = THIS_MONDAY) => IepPlanAutomationService.prepare(world.id("ana"), [{ start, end: weekEndOf(start) }]);
    const planAfter = (start = THIS_MONDAY) => prismaClient.iepPlan.findFirst({ where: { student_id: world.id("ana"), period_start: parseIsoDate(start) }, include: { goals: { include: { versions: { include: { owners: true } } } } } });

    it("gets the goals still active when the week is submitted, with the teacher responsible", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      await prepare();
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      expect((await planAfter())!.goals).toHaveLength(0);

      await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }));

      const next = (await planAfter())!;
      expect(next).toMatchObject({ readiness: "DRAFT", weeks: 1, copied_from_id: planOf.ana });
      expect(next.goals).toHaveLength(1);
      expect(next.goals[0]!.versions[0]!.owners.map((owner) => owner.member_email)).toEqual([teacherOne.email]);
      expect(next.version).toBe(2);
    });

    it("makes no plan of its own: a week with no prepared plan stays without one", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }));

      expect(await planAfter()).toBeNull();
    });

    it("leaves out a goal achieved that week, and carries nothing when none is left", async () => {
      const [first, second] = await readyPlan("ana", [teacherOne, teacherOne]);
      await prepare();
      const cookie = await signIn(teacherOne, WRITER);
      const done = week([entry(first!, { score: 5, achievement_confirmed: true }), entry(second!)], { expected_version: 0 });
      await saveWeek("ana", cookie, done);
      await submitWeek("ana", cookie, { ...done, expected_version: 1 });
      expect((await planAfter())!.goals).toHaveLength(1);

      await world.reset();
      const [only] = await readyPlan("ana", [teacherOne]);
      await prepare();
      const single = week([entry(only!, { score: 5, achievement_confirmed: true })]);
      await saveWeek("ana", cookie, single);
      await submitWeek("ana", cookie, { ...single, expected_version: 1 });
      const empty = (await planAfter())!;
      expect(empty.copied_from_id).toBeNull();
      expect(empty.goals).toHaveLength(0);
    });

    it("is not touched when it has goals of its own or is ready already", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      await prepare();
      const cookie = await signIn(teacherOne, WRITER);
      const own = (await planAfter())!;
      await api.addGoal(own.id, cookie, goalBody({ goal_points: ["Its own goal"] }));
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }));

      expect((await planAfter())!.goals.map((item) => item.versions[0]!.goal_text)).toEqual(["Its own goal"]);
    });

    it("goes to the next plan there is, when a week with no school has none", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      await prepare(monday(2));
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }));

      expect((await planAfter(monday(2)))!.goals).toHaveLength(1);
    });
  });
  describe("the versions of a week", () => {
    const versionsPath = (student: string, week = LAST_MONDAY) => `${evidencePath(student)}/versions?week_starting=${week}`;
    const versionPath = (student: string, n: number, week = LAST_MONDAY) => `${evidencePath(student)}/versions/${n}?week_starting=${week}`;
    const restore = (student: string, cookie: string, n: number, expected: number) => call<IepEvidenceResponse>("POST", `${evidencePath(student)}/versions/${n}/restore`, cookie, { week_starting: LAST_MONDAY, expected_version: expected });
    const listed = async (student: string, cookie: string) => (await call<{ items: { version_number: number; action: string; author: string; entry_count: number }[] }>("GET", versionsPath(student), cookie)).body.data!.items;

    it("keeps a version at each save and at the submit, the newest first, with the goal as it was worded", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      expect(await listed("ana", cookie)).toEqual([]);
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      await saveWeek("ana", cookie, week([entry(goalId!, { response_outcome: "Greeted three classmates" })], { expected_version: 1 }));
      await submitWeek("ana", cookie, week([entry(goalId!, { response_outcome: "Greeted three classmates" })], { expected_version: 2 }));

      const items = await listed("ana", cookie);

      expect(items.map((item) => [item.version_number, item.action, item.entry_count])).toEqual([[3, "SUBMITTED", 1], [2, "SAVED", 1], [1, "SAVED", 1]]);
      expect(items[0]!.author).toBe(teacherOne.email);
      const one = (await call<{ snapshot: { entries: { goal_text: string; response_outcome: string }[]; strengths: string } }>("GET", versionPath("ana", 1), cookie)).body.data!;
      expect(one.snapshot.entries[0]).toMatchObject({ goal_text: expect.stringContaining("Goal 1"), response_outcome: "Greeted two classmates with a prompt" });
      expect(one.snapshot.strengths).toBe(WEEK_NOTES.strengths);
    });

    it("says 404 for a version that is not there, and lists nothing for a week with no evidence", async () => {
      await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, READER);

      expect((await call("GET", versionPath("ana", 7), cookie)).status).toBe(404);
      expect((await call<{ items: unknown[] }>("GET", versionsPath("ana"), cookie)).body.data!.items).toEqual([]);
    });

    it("writes an older version again as a new one, and loses nothing of the history", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)], { strengths: "First words" }));
      await saveWeek("ana", cookie, week([entry(goalId!, { response_outcome: "Changed my mind" })], { expected_version: 1, strengths: "Second words" }));

      const back = await restore("ana", cookie, 1, 2);

      expect(back.status).toBe(200);
      expect(back.body.data).toMatchObject({ version: 3, state: IepEvidenceState.DRAFT, strengths: "First words" });
      expect(back.body.data!.entries[0]).toMatchObject({ response_outcome: "Greeted two classmates with a prompt" });
      expect((await listed("ana", cookie)).map((item) => [item.version_number, item.action])).toEqual([[3, "RESTORED"], [2, "SAVED"], [1, "SAVED"]]);
      const second = (await call<{ snapshot: { strengths: string } }>("GET", versionPath("ana", 2), cookie)).body.data!;
      expect(second.snapshot.strengths).toBe("Second words");
    });

    it("refuses to restore a version of a week that was submitted, with an old version of the week, or one that is not there, and for a reader", async () => {
      const [goalId] = await readyPlan("ana", [teacherOne]);
      const cookie = await signIn(teacherOne, WRITER);
      await saveWeek("ana", cookie, week([entry(goalId!)]));
      await saveWeek("ana", cookie, week([entry(goalId!)], { expected_version: 1 }));

      expect((await restore("ana", cookie, 1, 1)).status).toBe(409);
      expect((await restore("ana", cookie, 9, 2)).status).toBe(404);
      await submitWeek("ana", cookie, week([entry(goalId!)], { expected_version: 2 }));
      expect(await restore("ana", cookie, 1, 3)).toEqual({ status: 409, body: { errors: IepErrorMessage.EVIDENCE_LOCKED } });
      expect((await restore("ana", await signIn(teacherOne, READER), 1, 3)).status).toBe(403);
    });
  });
});
