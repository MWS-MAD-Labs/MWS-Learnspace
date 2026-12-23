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

describe("a goal that follows a short term goal of the IEP of the semester", () => {
  it("keeps the link and tells its number, and a goal written without one has none", async () => {
    const shorts = await programOf("ana", world.teacherOne);
    const cookie = await signIn(world.teacherOne, WRITER);
    const planId = (await api.createPlan("ana", cookie, { period_start: monday(0) })).body.data!.plan!.id;

    await api.addGoal(planId, cookie, goal({ goal_points: ["Reads a page alone"], short_goal_id: shorts[1]!.id }));
    const free = await api.addGoal(planId, cookie, goal({ goal_points: ["Greets a classmate"] }));

    const goals = free.body.data!.goals;
    expect(goals.find((item) => item.current.goal_points[0] === "Reads a page alone")!.current.short_goal).toEqual({ id: shorts[1]!.id, number: "1.2" });
    expect(goals.find((item) => item.current.goal_points[0] === "Greets a classmate")!.current.short_goal).toBeNull();
  });

  it("is kept by a new version that names it, can be let go by one that does not, and is carried to the next week", async () => {
    const shorts = await programOf("ana", world.teacherOne);
    const cookie = await signIn(world.teacherOne, WRITER);
    const firstPlan = (await api.createPlan("ana", cookie, { period_start: monday(-2) })).body.data!.plan!.id;
    await api.addGoal(firstPlan, cookie, goal({ goal_points: ["Reads a page alone"], short_goal_id: shorts[0]!.id }));
    await prepare("ana", monday(-1));

    const next = await carry("ana", monday(-1));
    const carried = (await api.plan(next, cookie)).body.data!.goals.find((item) => item.current.goal_points[0] === "Reads a page alone")!;
    expect(carried.current.short_goal).toEqual({ id: shorts[0]!.id, number: "1.1" });

    const revised = await api.reviseGoal(carried.id, cookie, { ...goal({ goal_points: ["Reads two pages alone"], short_goal_id: shorts[1]!.id }) });
    expect(revised.body.data!.goals.find((item) => item.id === carried.id)!.current.short_goal).toEqual({ id: shorts[1]!.id, number: "1.2" });

    const freed = await api.reviseGoal(carried.id, cookie, { ...goal({ goal_points: ["Reads on his own"] }) });
    expect(freed.body.data!.goals.find((item) => item.id === carried.id)!.current.short_goal).toBeNull();
  });
});
