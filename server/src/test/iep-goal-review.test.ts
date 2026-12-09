import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepGoalDecision, IepGoalReviewStatus } from "../constants/iep-yearly";
import { prismaClient } from "../lib/prisma";
import type { IepDesignResponse } from "../model/iep-model";
import { addDays, parseIsoDate } from "../utils/date";
import { goal, iepWorld, MANAGER, monday, WRITER } from "./iep-world";

const world = iepWorld("iepgr");
const { api, signIn, call } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

const WEEK_ONE = monday(0);
const WEEK_TWO = addDays(monday(0), 7);

// A plan of two weeks that is ready, as the plan of a year is once the coordinator approved it.
async function readyPlan() {
  const teacher = await signIn(world.teacherOne, WRITER);
  await api.createPlan("ana", teacher, { period_start: WEEK_ONE });
  const plan = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana"), period_start: parseIsoDate(WEEK_ONE) } });
  await prismaClient.iepPlan.update({ where: { id: plan.id }, data: { weeks: 2, period_end: parseIsoDate(addDays(WEEK_ONE, 13)), readiness: "READY" } });
  return { planId: plan.id, teacher };
}

const reviewOf = async (goalId: string) => (await prismaClient.iepGoal.findUniqueOrThrow({ where: { id: goalId }, select: { review_status: true } })).review_status;
const review = (goalId: string, cookie: string, body: Record<string, unknown>) => call<IepDesignResponse>("PUT", `/api/iep/goals/${goalId}/review`, cookie, body);

describe("the review of a goal", () => {
  it("starts a goal of a plan that is not ready as a draft, and approves it when the plan is marked ready", async () => {
    const draft = await api.draftPlan("ana", world.teacherOne);
    const goalId = draft.design.goals[0]!.id;
    expect(draft.design.goals[0]!.review_status).toBe(IepGoalReviewStatus.DRAFT);
    const ready = await api.readiness(draft.planId, await signIn(world.coordinator, MANAGER), { expected_version: draft.design.version, readiness: "READY" });
    expect(ready.status).toBe(200);
    expect(ready.body.data!.goals[0]!.review_status).toBe(IepGoalReviewStatus.APPROVED);
    expect(await reviewOf(goalId)).toBe(IepGoalReviewStatus.APPROVED);
  });

  it("makes a goal written in a ready plan wait for the coordinator, and approves it", async () => {
    const { planId, teacher } = await readyPlan();
    const added = await api.addGoal(planId, teacher, goal({ week_starting: WEEK_TWO }));
    expect(added.status).toBe(201);
    const row = added.body.data!.goals[0]!;
    expect(row.review_status).toBe(IepGoalReviewStatus.PENDING_REVIEW);

    const manager = await signIn(world.coordinator, MANAGER);
    const approved = await review(row.id, manager, { expected_lifecycle_version: row.lifecycle_version, decision: IepGoalDecision.APPROVE });
    expect(approved.status).toBe(200);
    expect(approved.body.data!.goals[0]!.review_status).toBe(IepGoalReviewStatus.APPROVED);
    expect(await prismaClient.iepChange.count({ where: { goal_id: row.id, action: "GOAL_APPROVED" } })).toBe(1);
  });

  it("sends a goal back with a note, and asks for review again when its words change", async () => {
    const { planId, teacher } = await readyPlan();
    const row = (await api.addGoal(planId, teacher, goal({ week_starting: WEEK_TWO }))).body.data!.goals[0]!;
    const manager = await signIn(world.coordinator, MANAGER);

    expect((await review(row.id, manager, { expected_lifecycle_version: row.lifecycle_version, decision: IepGoalDecision.REQUEST_REVISION })).status).toBe(400);
    const back = await review(row.id, manager, { expected_lifecycle_version: row.lifecycle_version, decision: IepGoalDecision.REQUEST_REVISION, comment: "Make it measurable" });
    expect(back.status).toBe(200);
    expect(back.body.data!.goals[0]!.review_status).toBe(IepGoalReviewStatus.DRAFT);
    expect(back.body.data!.notes.map((note) => note.text)).toEqual(["Make it measurable"]);
    expect(back.body.data!.notes[0]!.goal_id).toBe(row.id);

    // Only a goal waiting for review can be decided.
    expect((await review(row.id, manager, { expected_lifecycle_version: row.lifecycle_version, decision: IepGoalDecision.APPROVE })).status).toBe(409);

    const revised = await api.reviseGoal(row.id, teacher, goal({ expected_lifecycle_version: row.lifecycle_version, week_starting: WEEK_TWO, goal_points: ["Greets two classmates by name"] }));
    expect(revised.status).toBe(200);
    expect(revised.body.data!.goals[0]!.review_status).toBe(IepGoalReviewStatus.PENDING_REVIEW);
  });

  it("refuses a decision from a teacher, on an old version, on a missing goal, and with a field it does not know", async () => {
    const { planId, teacher } = await readyPlan();
    const row = (await api.addGoal(planId, teacher, goal({ week_starting: WEEK_TWO }))).body.data!.goals[0]!;
    const manager = await signIn(world.coordinator, MANAGER);
    const body = { expected_lifecycle_version: row.lifecycle_version, decision: IepGoalDecision.APPROVE };

    expect((await review(row.id, teacher, body)).status).toBe(403);
    expect((await review(row.id, manager, { ...body, expected_lifecycle_version: row.lifecycle_version + 1 })).status).toBe(409);
    expect((await review("11111111-1111-4111-8111-111111111111", manager, body)).status).toBe(404);
    expect((await review(row.id, manager, { ...body, extra: 1 })).status).toBe(400);
    expect((await review(row.id, manager, { ...body, comment: "Fine" })).status).toBe(400);
    expect(await reviewOf(row.id)).toBe(IepGoalReviewStatus.PENDING_REVIEW);
  });
});

describe("the baseline of a goal", () => {
  it("is optional and is kept in the version of the goal", async () => {
    const { planId, teacher } = await readyPlan();
    const plain = (await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }))).body.data!.goals[0]!;
    expect(plain.current.baseline_score).toBeNull();
    expect(plain.current.baseline_response).toBeNull();

    const based = await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE, baseline_score: 2, baseline_response: "Greets with a prompt." }));
    expect(based.status).toBe(201);
    const withBaseline = based.body.data!.goals.find((row) => row.id !== plain.id)!;
    expect(withBaseline.current.baseline_score).toBe(2);
    expect(withBaseline.current.baseline_response).toBe("Greets with a prompt.");

    const revised = await api.reviseGoal(withBaseline.id, teacher, goal({ expected_lifecycle_version: withBaseline.lifecycle_version, week_starting: WEEK_ONE, baseline_score: 3 }));
    expect(revised.status).toBe(200);
    expect(revised.body.data!.goals.find((row) => row.id === withBaseline.id)!.current.baseline_score).toBe(3);
  });

  it("is a whole number from 1 to 5", async () => {
    const { planId, teacher } = await readyPlan();
    for (const baseline_score of [0, 6, 2.5, "3"]) expect((await api.addGoal(planId, teacher, goal({ baseline_score }))).status).toBe(400);
    expect((await api.addGoal(planId, teacher, goal({ baseline_response: "x".repeat(2001) }))).status).toBe(400);
  });
});
