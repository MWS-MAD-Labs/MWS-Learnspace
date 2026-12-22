import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepProgramSection } from "../constants/iep-program";
import { prismaClient } from "../lib/prisma";
import type { IepProgramResponse } from "../model/iep-program-model";
import { IepService } from "../service/iep-service";
import { serializable } from "../utils/iep-transaction";
import { weekEndOf } from "../utils/iep-plan-period";
import { approveProgram, clearProgram, goal, iepWorld, monday, WRITER, prepareLegacyPlans } from "./iep-world";

const world = iepWorld("sg");
const { api, call, signIn } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

const prepare = (student: string, start: string) => prepareLegacyPlans(world.id(student), [{ start, end: weekEndOf(start) }]);
const carry = async (student: string, start: string) => {
  const plan = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id(student), period_start: new Date(`${start}T00:00:00Z`) }, select: { id: true } });
  const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } });
  expect(await serializable((tx) => IepService.fillFromPrevious(tx, plan.id, { user }))).toBe(true);
  return plan.id;
};

// The IEP of the semester of a student with one long term goal and two short term goals, written by the SE teacher.
async function programOf(student: string, teacher: typeof world.teacherOne) {
  const cookie = await signIn(teacher, WRITER);
  const semester = await prismaClient.semester.findFirstOrThrow({ orderBy: { position: "asc" } });
  await clearProgram(world.id(student), semester.id);
  const created = await call<IepProgramResponse>("POST", `/api/iep/students/${world.id(student)}/programs`, cookie, { semester_id: semester.id });
  const saved = await call<IepProgramResponse>("PUT", `/api/iep/programs/${created.body.data!.id}/sections/${IepProgramSection.GOALS}`, cookie, {
    expected_version: 1,
    data: { goals: [{ area: "Area Membaca", statement: "Reads a text alone", short_goals: [{ statement: "Reads a page alone", strategies: [] }, { statement: "Reads two pages alone", strategies: [] }] }], learning: [] },
  });
  await approveProgram(created.body.data!.id);
  return saved.body.data!.content[IepProgramSection.GOALS].goals[0]!.short_goals;
}

const long = (letters: number) => "a".repeat(letters);

describe("the words of a goal", () => {
  it("take a point of a thousand letters and refuse one letter more", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const plan = await api.createPlan("ana", cookie, { period_start: monday(0) });
    const planId = plan.body.data!.plan!.id;

    expect((await api.addGoal(planId, cookie, goal({ goal_points: [long(1000)], strategy_points: [long(1000)] }))).status).toBe(201);
    expect((await api.addGoal(planId, cookie, goal({ goal_points: [long(1001)] }))).status).toBe(400);
  });

  it("are refused when the points of the goal, or of the strategy, together are more than the column holds", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const planId = (await api.createPlan("ana", cookie, { period_start: monday(0) })).body.data!.plan!.id;

    const goalTooLong = await api.addGoal(planId, cookie, goal({ goal_points: [long(1000), long(1000), long(100)] }));
    const strategyTooLong = await api.addGoal(planId, cookie, goal({ strategy_points: [long(1000), long(1000), long(100)] }));

    expect(goalTooLong.status).toBe(400);
    expect(strategyTooLong.status).toBe(400);
    expect((await api.addGoal(planId, cookie, goal({ goal_points: [long(1000), long(999)] }))).status).toBe(201);
  });
});

describe("a goal that follows a short term goal of the IEP of the semester", () => {
  it("keeps the link and tells its number, and a goal written without one has none", async () => {
    const shorts = await programOf("ana", world.teacherOne);
    const cookie = await signIn(world.teacherOne, WRITER);
    const planId = (await api.createPlan("ana", cookie, { period_start: monday(0) })).body.data!.plan!.id;

    const linked = await api.addGoal(planId, cookie, goal({ goal_points: ["Reads a page alone"], short_goal_id: shorts[1]!.id }));
    const free = await api.addGoal(planId, cookie, goal({ goal_points: ["Greets a classmate"] }));

    expect(linked.status).toBe(201);
    const goals = free.body.data!.goals;
    expect(goals.find((item) => item.current.goal_points[0] === "Reads a page alone")!.current.short_goal).toEqual({ id: shorts[1]!.id, number: "1.2" });
    expect(goals.find((item) => item.current.goal_points[0] === "Greets a classmate")!.current.short_goal).toBeNull();
  });

  it("is refused for a short term goal that is not in the student's own IEP", async () => {
    const others = await programOf("dee", world.teacherTwo);
    const cookie = await signIn(world.teacherOne, WRITER);
    const planId = (await api.createPlan("ana", cookie, { period_start: monday(0) })).body.data!.plan!.id;

    expect((await api.addGoal(planId, cookie, goal({ short_goal_id: others[0]!.id }))).status).toBe(400);
    expect((await api.addGoal(planId, cookie, goal({ short_goal_id: "5d2c0000-0000-4000-8000-000000000099" }))).status).toBe(400);
  });

  it("is kept by a new version that names it, can be let go by one that does not, and is carried to the next week", async () => {
    const shorts = await programOf("ana", world.teacherOne);
    const cookie = await signIn(world.teacherOne, WRITER);
    const firstPlan = (await api.createPlan("ana", cookie, { period_start: monday(-2) })).body.data!.plan!.id;
    const added = await api.addGoal(firstPlan, cookie, goal({ goal_points: ["Reads a page alone"], short_goal_id: shorts[0]!.id }));
    expect(added.status).toBe(201);
    await prepare("ana", monday(-1));

    const next = await carry("ana", monday(-1));
    const carried = (await api.plan(next, cookie)).body.data!.goals.find((item) => item.current.goal_points[0] === "Reads a page alone")!;
    expect(carried.current.short_goal).toEqual({ id: shorts[0]!.id, number: "1.1" });

    const revised = await api.reviseGoal(carried.id, cookie, { ...goal({ goal_points: ["Reads two pages alone"], short_goal_id: shorts[1]!.id }), expected_lifecycle_version: carried.lifecycle_version });
    expect(revised.body.data!.goals.find((item) => item.id === carried.id)!.current.short_goal).toEqual({ id: shorts[1]!.id, number: "1.2" });

    const freed = await api.reviseGoal(carried.id, cookie, { ...goal({ goal_points: ["Reads on his own"] }), expected_lifecycle_version: carried.lifecycle_version + 1 });
    expect(freed.body.data!.goals.find((item) => item.id === carried.id)!.current.short_goal).toBeNull();
  });
});

describe("goals written at once", () => {
  const batch = (planId: string, cookie: string, goals: unknown[]) => call<{ goals: { current: { goal_points: string[]; short_goal: { number: string } | null } }[] }>("POST", `/api/iep/plans/${planId}/goals/batch`, cookie, { goals });

  it("are made together, each with its link, and the plan counts them as one change", async () => {
    const shorts = await programOf("ana", world.teacherOne);
    const cookie = await signIn(world.teacherOne, WRITER);
    const planId = (await api.createPlan("ana", cookie, { period_start: monday(0) })).body.data!.plan!.id;

    const made = await batch(planId, cookie, [goal({ goal_points: ["Reads a page alone"], short_goal_id: shorts[0]!.id }), goal({ goal_points: ["Reads two pages alone"], short_goal_id: shorts[1]!.id }), goal({ goal_points: ["Greets a classmate"] })]);

    expect(made.status).toBe(201);
    expect(made.body.data!.goals.map((item) => [item.current.goal_points[0], item.current.short_goal?.number ?? null])).toEqual([["Reads a page alone", "1.1"], ["Reads two pages alone", "1.2"], ["Greets a classmate", null]]);
  });

  it("are none when one cannot be made", async () => {
    const shorts = await programOf("ana", world.teacherOne);
    const cookie = await signIn(world.teacherOne, WRITER);
    const planId = (await api.createPlan("ana", cookie, { period_start: monday(0) })).body.data!.plan!.id;

    const refused = await batch(planId, cookie, [goal({ goal_points: ["Reads a page alone"], short_goal_id: shorts[0]!.id }), goal({ goal_points: ["Lost"], short_goal_id: "5d2c0000-0000-4000-8000-000000000099" })]);

    expect(refused.status).toBe(400);
    expect(await prismaClient.iepGoal.count({ where: { plan_id: planId } })).toBe(0);
  });

  it("refuse the same short term goal twice, none at all, and more than the most", async () => {
    const shorts = await programOf("ana", world.teacherOne);
    const cookie = await signIn(world.teacherOne, WRITER);
    const planId = (await api.createPlan("ana", cookie, { period_start: monday(0) })).body.data!.plan!.id;

    expect((await batch(planId, cookie, [goal({ short_goal_id: shorts[0]!.id }), goal({ short_goal_id: shorts[0]!.id })])).status).toBe(400);
    expect((await batch(planId, cookie, [])).status).toBe(400);
    expect((await batch(planId, cookie, Array.from({ length: 7 }, () => goal()))).status).toBe(400);
    expect((await batch(planId, cookie, Array.from({ length: 6 }, () => goal()))).status).toBe(201);
  });

  it("are for the SE teacher of the student", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const planId = (await api.createPlan("ana", cookie, { period_start: monday(0) })).body.data!.plan!.id;

    expect((await batch(planId, await signIn(world.teacherTwo, WRITER), [goal()])).status).toBe(403);
  });
});
