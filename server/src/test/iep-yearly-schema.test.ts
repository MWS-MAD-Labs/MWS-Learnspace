import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepGoalReviewStatus, IepWeekGoalSource } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { parseIsoDate } from "../utils/date";
import { goal, iepWorld, monday, WRITER } from "./iep-world";

const world = iepWorld("iepyr");
const { api, signIn } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

const WEEK = monday(0);

async function planWithGoal() {
  const teacher = await signIn(world.teacherOne, WRITER);
  await api.createPlan("ana", teacher, { period_start: WEEK });
  const plan = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana"), period_start: parseIsoDate(WEEK) } });
  expect((await api.addGoal(plan.id, teacher, goal())).status).toBe(201);
  const row = await prismaClient.iepGoal.findFirstOrThrow({ where: { plan_id: plan.id }, include: { versions: true } });
  return { plan, row };
}

describe("the plan of a year in the schema", () => {
  it("starts a goal as a draft, with no baseline", async () => {
    const { row } = await planWithGoal();
    expect(row.review_status).toBe(IepGoalReviewStatus.DRAFT);
    expect(row.versions[0]!.baseline_score).toBeNull();
    expect(row.versions[0]!.baseline_response).toBeNull();
  });

  it("keeps a goal once in a week, and drops the weeks with the plan", async () => {
    const { plan, row } = await planWithGoal();
    const data = { plan_id: plan.id, week_starting: parseIsoDate(WEEK), goal_id: row.id, source: IepWeekGoalSource.PICKED };
    await prismaClient.iepWeekGoal.create({ data });
    await expect((async () => prismaClient.iepWeekGoal.create({ data: { ...data, source: IepWeekGoalSource.CARRIED } }))()).rejects.toThrow();
    await prismaClient.iepWeekGoal.create({ data: { ...data, week_starting: parseIsoDate(monday(1)), source: IepWeekGoalSource.CARRIED } });
    expect(await prismaClient.iepWeekGoal.count({ where: { plan_id: plan.id } })).toBe(2);
    await prismaClient.iepPlan.delete({ where: { id: plan.id } });
    expect(await prismaClient.iepWeekGoal.count({ where: { plan_id: plan.id } })).toBe(0);
  });
});
