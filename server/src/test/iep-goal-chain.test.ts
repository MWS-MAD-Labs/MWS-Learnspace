import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { prismaClient } from "../lib/prisma";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { goalNumberOf } from "../service/iep-goal-number";
import { IepService } from "../service/iep-service";
import { serializable } from "../utils/iep-transaction";
import { weekEndOf } from "../utils/iep-plan-period";
import { goal, iepWorld, monday, WRITER } from "./iep-world";

const world = iepWorld("gc");
const { api, signIn } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

const prepare = (start: string) => IepPlanAutomationService.prepare(world.id("ana"), [{ start, end: weekEndOf(start) }]);
const planAt = (start: string) => prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana"), period_start: new Date(`${start}T00:00:00Z`) }, select: { id: true } });
const carry = async (start: string) => {
  const plan = await planAt(start);
  const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } });
  expect(await serializable((tx) => IepService.fillFromPrevious(tx, plan.id, { user }))).toBe(true);
  return plan.id;
};
const goalsOf = (planId: string) => prismaClient.iepGoal.findMany({ where: { plan_id: planId }, select: { id: true, origin_goal_id: true } });

describe("a goal carried into the next weeks", () => {
  it("is the same goal: every copy points to the first goal of its chain", async () => {
    const first = await api.readyPlan("ana", world.teacherOne, { period_start: monday(-3) });
    const firstGoal = first.design.goals[0]!.id;
    await prepare(monday(-2));
    await prepare(monday(-1));

    const second = await carry(monday(-2));
    const third = await carry(monday(-1));

    expect((await goalsOf(second))[0]!.origin_goal_id).toBe(firstGoal);
    expect((await goalsOf(third))[0]!.origin_goal_id).toBe(firstGoal);
    expect((await goalsOf(first.planId))[0]!.origin_goal_id).toBeNull();
  });

  it("shows the versions of the whole chain, numbered on from the first goal, without repeating a copy", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const first = await api.readyPlan("ana", world.teacherOne, { period_start: monday(-3) });
    await prepare(monday(-2));
    await prepare(monday(-1));
    const second = await carry(monday(-2));
    const secondGoal = (await api.plan(second, cookie)).body.data!.goals[0]!;
    const revised = await api.reviseGoal(secondGoal.id, cookie, { ...goal({ goal_points: ["Greets two classmates"] }), expected_lifecycle_version: secondGoal.lifecycle_version });
    expect(revised.status).toBe(200);

    const third = await carry(monday(-1));
    const design = (await api.plan(third, cookie)).body.data!;

    const carried = design.goals[0]!;
    expect(carried.current).toMatchObject({ version: 2, goal_points: ["Greets two classmates"] });
    expect(carried.history.map((item) => [item.version, item.goal_points])).toEqual([[1, first.design.goals[0]!.current.goal_points]]);
  });

  it("keeps the chain apart from a goal that was added anew in a later week", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const first = await api.readyPlan("ana", world.teacherOne, { period_start: monday(-2) });
    await prepare(monday(-1));
    const next = await carry(monday(-1));
    const added = await api.addGoal(next, cookie, goal({ goal_points: ["A new goal"] }));
    expect(added.status).toBe(201);

    const goals = await goalsOf(next);
    const fresh = added.body.data!.goals.find((item) => item.current.goal_points[0] === "A new goal")!;
    expect(goals.find((item) => item.id === fresh.id)!.origin_goal_id).toBeNull();
    expect(goals.filter((item) => item.origin_goal_id === first.design.goals[0]!.id)).toHaveLength(1);
  });
});

describe("the number of a goal", () => {
  it("is the same in every week it is carried to, and a goal added later is the next number", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const first = await api.readyPlan("ana", world.teacherOne, { period_start: monday(-2) });
    expect(first.design.goals.map((item) => item.number)).toEqual([1]);
    await prepare(monday(-1));
    const next = await carry(monday(-1));
    const added = await api.addGoal(next, cookie, goal({ goal_points: ["A new goal"] }));
    expect(added.status).toBe(201);

    const numbers = (await api.plan(next, cookie)).body.data!.goals.map((item) => [item.current.goal_points[0], item.number]);

    expect(numbers).toContainEqual(["A new goal", 2]);
    expect(numbers.filter(([, number]) => number === 1)).toHaveLength(1);
  });

  it("is that of the first goal of its chain, for a copy as for the first", () => {
    const numbers = new Map([["root-a", 1], ["root-b", 2]]);

    expect(goalNumberOf(numbers, { id: "root-b", origin_goal_id: null })).toBe(2);
    expect(goalNumberOf(numbers, { id: "copy", origin_goal_id: "root-b" })).toBe(2);
    expect(goalNumberOf(numbers, { id: "alone", origin_goal_id: "gone" })).toBe(1);
  });
});

describe("goals made before the chains", () => {
  it("are chained by the migration from the words they were copied with", async () => {
    const first = await api.readyPlan("ana", world.teacherOne, { period_start: monday(-3) });
    await prepare(monday(-2));
    await prepare(monday(-1));
    const second = await carry(monday(-2));
    const third = await carry(monday(-1));
    await prismaClient.iepGoal.updateMany({ where: { plan_id: { in: [second, third] } }, data: { origin_goal_id: null } });

    const migration = readFileSync(new URL("../../prisma/migrations/20261122090000_iep_goal_chain/migration.sql", import.meta.url), "utf8");
    await prismaClient.$executeRawUnsafe(migration.slice(migration.indexOf("DO $$")));

    const origin = first.design.goals[0]!.id;
    expect((await goalsOf(second))[0]!.origin_goal_id).toBe(origin);
    expect((await goalsOf(third))[0]!.origin_goal_id).toBe(origin);
  });
});
