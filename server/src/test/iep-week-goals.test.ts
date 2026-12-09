import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepErrorMessage } from "../constants/iep";
import { IepYearlyErrorMessage } from "../constants/iep-yearly";
import { IepEvidenceStatus, IepGoalReviewStatus, IepGoalStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { IepWeekGoalsResponse } from "../model/iep-week-goal-model";
import { addDays, parseIsoDate } from "../utils/date";
import { goal, iepWorld, MANAGER, monday, WRITER, approveGoals } from "./iep-world";

const world = iepWorld("iepwg");
const { api, signIn, call } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

// Two weeks that have started, so goals can be picked for both.
const WEEK_ONE = monday(-2);
const WEEK_TWO = addDays(WEEK_ONE, 7);

const weekGoals = (planId: string, week: string, cookie: string) => call<IepWeekGoalsResponse>("GET", `/api/iep/plans/${planId}/weeks/${week}/goals`, cookie);
const pick = (planId: string, week: string, cookie: string, body: unknown) => call<IepWeekGoalsResponse>("POST", `/api/iep/plans/${planId}/weeks/${week}/goals`, cookie, body);

// A plan of two weeks with three goals: two approved and one that waits for the coordinator.
async function plan() {
  const teacher = await signIn(world.teacherOne, WRITER);
  await api.createPlan("ana", teacher, { period_start: WEEK_ONE });
  const row = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana"), period_start: parseIsoDate(WEEK_ONE) } });
  await prismaClient.iepPlan.update({ where: { id: row.id }, data: { weeks: 2, period_end: parseIsoDate(addDays(WEEK_ONE, 13)) } });
  for (const text of ["Greets a classmate", "Asks for help", "Waits a turn"]) {
    expect((await api.addGoal(row.id, teacher, goal({ week_starting: WEEK_ONE, goal_points: [text] }))).status).toBe(201);
  }
  const goals = await prismaClient.iepGoal.findMany({ where: { plan_id: row.id }, orderBy: { created_at: "asc" }, select: { id: true } });
  const [a, b, c] = goals.map((entry) => entry.id) as [string, string, string];
  await approveGoals({ id: { in: [a, b] } });
  await prismaClient.iepGoal.update({ where: { id: c }, data: { review_status: IepGoalReviewStatus.PENDING_REVIEW } });
  return { planId: row.id, teacher, a, b, c, studentId: row.student_id };
}

// The week was sent: nothing else of the evidence matters to the goals of the next week.
const send = async (planId: string, studentId: string, week: string, authorId: string) =>
  prismaClient.iepWeeklyEvidence.create({ data: { plan_id: planId, student_id: studentId, week_starting: parseIsoDate(week), author_id: authorId, status: IepEvidenceStatus.SUBMITTED, submitted_at: new Date() } });
const authorOf = async (planId: string) => (await prismaClient.iepGoalVersion.findFirstOrThrow({ where: { goal: { plan_id: planId } }, select: { created_by_id: true } })).created_by_id;

describe("the goals of a week", () => {
  it("keeps the approved words in force while a new version waits for review, and takes the new words once they are approved", async () => {
    const { planId, teacher, a } = await plan();
    const coordinator = await signIn(world.coordinator, MANAGER);
    const revised = await api.reviseGoal(a, teacher, { ...goal({ week_starting: WEEK_ONE, goal_points: ["Greets two classmates"] }), expected_lifecycle_version: 1 });
    expect(revised.status).toBe(200);

    // The goal waits for review with its new words, but is still there to pick, with the words that were approved.
    const waiting = (await weekGoals(planId, WEEK_ONE, teacher)).body.data!;
    const item = waiting.available.find((entry) => entry.id === a)!;
    expect(item.review_status).toBe(IepGoalReviewStatus.PENDING_REVIEW);
    expect(item.goal_points).toEqual(["Greets a classmate"]);

    const lifecycle = (await prismaClient.iepGoal.findUniqueOrThrow({ where: { id: a }, select: { lifecycle_version: true } })).lifecycle_version;
    expect((await call("PUT", `/api/iep/goals/${a}/review`, coordinator, { decision: "APPROVE", expected_lifecycle_version: lifecycle })).status).toBe(200);
    const approved = (await weekGoals(planId, WEEK_ONE, teacher)).body.data!;
    expect(approved.available.find((entry) => entry.id === a)!.goal_points).toEqual(["Greets two classmates"]);
  });

  it("lists the approved goals to pick from, and counts those still waiting for review", async () => {
    const { planId, teacher, a, b } = await plan();
    const read = (await weekGoals(planId, WEEK_ONE, teacher)).body.data!;
    expect(read.goals).toEqual([]);
    expect(read.available.map((entry) => entry.id).sort()).toEqual([a, b].sort());
    expect(read.pending_review).toBe(1);
    expect(read.can_write).toBe(true);
    expect(read.state).toBe("NOT_STARTED");
  });

  it("puts the goals picked in the week, once each, and keeps those already there", async () => {
    const { planId, teacher, a, b } = await plan();
    const picked = await pick(planId, WEEK_ONE, teacher, { goal_ids: [a] });
    expect(picked.status).toBe(200);
    expect(picked.body.data!.goals.map((entry) => [entry.id, entry.source])).toEqual([[a, "PICKED"]]);
    expect(picked.body.data!.available.map((entry) => entry.id)).toEqual([b]);

    const again = await pick(planId, WEEK_ONE, teacher, { goal_ids: [a, b] });
    expect(again.body.data!.goals.map((entry) => entry.id).sort()).toEqual([a, b].sort());
    expect(await prismaClient.iepWeekGoal.count({ where: { plan_id: planId, week_starting: parseIsoDate(WEEK_ONE) } })).toBe(2);
    expect(await prismaClient.iepChange.count({ where: { plan_id: planId, action: "WEEK_GOALS_PICKED" } })).toBe(2);
  });

  it("refuses a goal that is not approved, not in the plan, or not active, and a week that is not the plan's", async () => {
    const { planId, teacher, a, c } = await plan();
    const manager = await signIn(world.coordinator, MANAGER);
    expect((await pick(planId, WEEK_ONE, teacher, { goal_ids: [c] })).body.errors).toBe(IepYearlyErrorMessage.GOAL_NOT_APPROVED);
    expect((await pick(planId, WEEK_ONE, teacher, { goal_ids: ["11111111-1111-4111-8111-111111111111"] })).status).toBe(404);
    expect((await pick(planId, addDays(WEEK_ONE, 21), teacher, { goal_ids: [a] })).body.errors).toBe(IepErrorMessage.EVIDENCE_WEEK_OUTSIDE_PLAN);
    expect((await pick(planId, WEEK_ONE, teacher, { goal_ids: [] })).status).toBe(400);
    expect((await pick(planId, WEEK_ONE, teacher, { goal_ids: [a], source: "CARRIED" })).status).toBe(400);
    expect((await pick(planId, WEEK_ONE, manager, { goal_ids: [a] })).status).toBe(403);
    expect((await weekGoals(planId, WEEK_ONE, manager)).status).toBe(200);
    await prismaClient.iepGoal.update({ where: { id: a }, data: { status: IepGoalStatus.ACHIEVED } });
    expect((await pick(planId, WEEK_ONE, teacher, { goal_ids: [a] })).body.errors).toBe(IepErrorMessage.GOAL_NOT_ACTIVE);
  });

  it("locks the goals of a week once it is sent", async () => {
    const { planId, teacher, a, b, studentId } = await plan();
    await pick(planId, WEEK_ONE, teacher, { goal_ids: [a] });
    await send(planId, studentId, WEEK_ONE, await authorOf(planId));
    expect((await pick(planId, WEEK_ONE, teacher, { goal_ids: [b] })).body.errors).toBe(IepErrorMessage.EVIDENCE_LOCKED);
    expect((await weekGoals(planId, WEEK_ONE, teacher)).body.data!.can_write).toBe(false);
  });

  it("carries a goal that is not achieved into the next week, and not one that is", async () => {
    const { planId, teacher, a, b, studentId } = await plan();
    await pick(planId, WEEK_ONE, teacher, { goal_ids: [a, b] });

    // The week before has to be sent first.
    const waiting = await weekGoals(planId, WEEK_TWO, teacher);
    expect(waiting.body.data!.goals).toEqual([]);
    expect(waiting.body.data!.previous_week_to_send).toBe(WEEK_ONE);
    expect((await pick(planId, WEEK_TWO, teacher, { goal_ids: [a] })).body.errors).toBe(IepYearlyErrorMessage.PREVIOUS_WEEK_NOT_SUBMITTED);

    await send(planId, studentId, WEEK_ONE, await authorOf(planId));
    await prismaClient.iepGoal.update({ where: { id: b }, data: { status: IepGoalStatus.ACHIEVED } });
    const next = (await weekGoals(planId, WEEK_TWO, teacher)).body.data!;
    expect(next.goals.map((entry) => [entry.id, entry.source])).toEqual([[a, "CARRIED"]]);
    expect(next.available).toEqual([]);

    // Picking in the next week keeps what was carried.
    const [d] = [await prismaClient.iepGoal.findFirstOrThrow({ where: { plan_id: planId, id: { notIn: [a, b] } } })];
    await approveGoals({ id: d.id });
    const picked = await pick(planId, WEEK_TWO, teacher, { goal_ids: [d.id] });
    expect(picked.body.data!.goals.map((entry) => entry.source).sort()).toEqual(["CARRIED", "PICKED"]);
    expect(await prismaClient.iepWeekGoal.count({ where: { plan_id: planId, week_starting: parseIsoDate(WEEK_TWO) } })).toBe(2);
  });
});
