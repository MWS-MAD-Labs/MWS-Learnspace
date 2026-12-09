import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepErrorMessage, IepEvidenceState } from "../constants/iep";
import { IepYearlyErrorMessage } from "../constants/iep-yearly";
import { IepGoalReviewStatus, IepGoalStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { IepEvidenceResponse } from "../model/iep-evidence-model";
import type { IepWeekGoalsResponse } from "../model/iep-week-goal-model";
import { addDays, parseIsoDate } from "../utils/date";
import { goal, iepWorld, monday, WEEK_NOTES, WRITER } from "./iep-world";
import { seedPhoto } from "./test-utils";

const world = iepWorld("iepep");
const { api, signIn, call } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

const WEEK_ONE = monday(-2);
const WEEK_TWO = addDays(WEEK_ONE, 7);

const entry = (goalId: string, over: Record<string, unknown> = {}) => ({
  goal_id: goalId,
  expected_goal_lifecycle_version: 1,
  score: 3,
  achievement_confirmed: false,
  strategy_support: "Picture cards",
  response_outcome: "Greeted two classmates with a prompt",
  ...over,
});
const body = (week: string, entries: unknown[], version = 0) => ({ week_starting: week, expected_version: version, entries, ...WEEK_NOTES });

// A plan of two weeks that have started, with two approved goals; nothing is picked yet and no week of the plan is approved.
async function plan() {
  const teacher = await signIn(world.teacherOne, WRITER);
  await api.createPlan("ana", teacher, { period_start: WEEK_ONE });
  const row = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana"), period_start: parseIsoDate(WEEK_ONE) } });
  await prismaClient.iepPlan.update({ where: { id: row.id }, data: { weeks: 2, period_end: parseIsoDate(addDays(WEEK_ONE, 13)) } });
  for (const text of ["Greets a classmate", "Asks for help"]) expect((await api.addGoal(row.id, teacher, goal({ week_starting: WEEK_ONE, goal_points: [text] }))).status).toBe(201);
  await prismaClient.iepGoal.updateMany({ where: { plan_id: row.id }, data: { review_status: IepGoalReviewStatus.APPROVED } });
  const [a, b] = (await prismaClient.iepGoal.findMany({ where: { plan_id: row.id }, orderBy: { created_at: "asc" }, select: { id: true } })).map((item) => item.id) as [string, string];
  const pick = (week: string, ids: string[]) => call<IepWeekGoalsResponse>("POST", `/api/iep/plans/${row.id}/weeks/${week}/goals`, teacher, { goal_ids: ids });
  const save = (payload: unknown) => call<IepEvidenceResponse>("PUT", `/api/iep/plans/${row.id}/evidence`, teacher, payload);
  const submit = async (payload: Record<string, unknown>) => {
    await seedPhoto(row.id, String(payload.week_starting), false);
    return call<IepEvidenceResponse>("POST", `/api/iep/plans/${row.id}/evidence/submit`, teacher, payload);
  };
  const read = (week: string) => call<IepEvidenceResponse>("GET", `/api/iep/plans/${row.id}/evidence?week_starting=${week}`, teacher);
  return { planId: row.id, teacher, a, b, pick, save, submit, read };
}

describe("the evidence of a week with picked goals", () => {
  it("says which week is the last of the month, the one that also asks for the notes of the month", async () => {
    const { read } = await plan();
    expect((await read(WEEK_ONE)).body.data!.last_week_of_month).toBe(false);
    expect((await read(WEEK_TWO)).body.data!.last_week_of_month).toBe(true);
  });

  it("lists only the picked goals and takes entries for them, without the week of the plan being approved", async () => {
    const { a, b, pick, save, read } = await plan();
    expect((await pick(WEEK_ONE, [a])).status).toBe(200);

    const week = (await read(WEEK_ONE)).body.data!;
    expect(week.goals.map((item) => item.id)).toEqual([a]);
    expect(week.can_write).toBe(true);

    expect((await save(body(WEEK_ONE, [entry(b)]))).body.errors).toBe(IepYearlyErrorMessage.GOAL_NOT_PICKED);
    const saved = await save(body(WEEK_ONE, [entry(a)]));
    expect(saved.status).toBe(200);
    expect(saved.body.data!.entries.map((item) => item.goal_id)).toEqual([a]);
  });

  it("has no evidence for a week that has no goal", async () => {
    const { a, pick, save } = await plan();
    await pick(WEEK_ONE, [a]);
    expect((await save(body(WEEK_TWO, [entry(a)]))).body.errors).toBe(IepYearlyErrorMessage.WEEK_HAS_NO_GOALS);
  });

  it("is sent only when every goal of the week is scored", async () => {
    const { a, b, pick, save, submit } = await plan();
    await pick(WEEK_ONE, [a, b]);
    expect((await save(body(WEEK_ONE, [entry(a)]))).status).toBe(200);
    expect((await submit(body(WEEK_ONE, [entry(a)], 1))).body.errors).toBe(IepYearlyErrorMessage.GOAL_UNSCORED);
    const sent = await submit(body(WEEK_ONE, [entry(a), entry(b)], 1));
    expect(sent.status).toBe(200);
    expect(sent.body.data!.state).toBe(IepEvidenceState.SUBMITTED);
  });

  it("brings the goal that is not achieved to the next week, and leaves the one that is", async () => {
    const { planId, teacher, a, b, pick, save, submit } = await plan();
    await pick(WEEK_ONE, [a, b]);
    await save(body(WEEK_ONE, [entry(a, { score: 5, achievement_confirmed: true }), entry(b)]));
    expect((await submit(body(WEEK_ONE, [entry(a, { score: 5, achievement_confirmed: true }), entry(b)], 1))).status).toBe(200);
    expect((await prismaClient.iepGoal.findUniqueOrThrow({ where: { id: a } })).status).toBe(IepGoalStatus.ACHIEVED);

    const next = (await call<IepWeekGoalsResponse>("GET", `/api/iep/plans/${planId}/weeks/${WEEK_TWO}/goals`, teacher)).body.data!;
    expect(next.goals.map((item) => [item.id, item.source])).toEqual([[b, "CARRIED"]]);
    expect(next.available).toEqual([]);
    expect((await pick(WEEK_TWO, [a])).body.errors).toBe(IepErrorMessage.GOAL_NOT_ACTIVE);
  });
});
