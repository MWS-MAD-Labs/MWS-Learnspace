import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepYearlyErrorMessage } from "../constants/iep-yearly";
import { IepGoalReviewStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { IepScoreBoard } from "../service/iep-score-service";
import { goal, iepWorld, monday, WRITER } from "./iep-world";

const world = iepWorld("iepwb");
const { api, signIn, call } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

const WEEK = monday(-1);

// A plan of one week that has started, with two approved goals; the first is picked for the week when asked.
async function plan(pickFirst: boolean) {
  const teacher = await signIn(world.teacherOne, WRITER);
  await api.createPlan("ana", teacher, { period_start: WEEK });
  const row = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana") } });
  for (const text of ["Greets a classmate", "Asks for help"]) await api.addGoal(row.id, teacher, goal({ week_starting: WEEK, goal_points: [text] }));
  await prismaClient.iepGoal.updateMany({ where: { plan_id: row.id }, data: { review_status: IepGoalReviewStatus.APPROVED } });
  const [a, b] = (await prismaClient.iepGoal.findMany({ where: { plan_id: row.id }, orderBy: { created_at: "asc" }, select: { id: true } })).map((item) => item.id) as [string, string];
  if (pickFirst) await call("POST", `/api/iep/plans/${row.id}/weeks/${WEEK}/goals`, teacher, { goal_ids: [a] });
  return { teacher, a, b };
}

describe("the board of scores of a week with picked goals", () => {
  it("lists the picked goals only", async () => {
    const { teacher, a } = await plan(true);
    const board = (await call<IepScoreBoard>("GET", `/api/iep/week-scores?week_starting=${WEEK}`, teacher)).body.data!;
    expect(board.groups.flatMap((group) => group.items.map((item) => item.goal_id))).toEqual([a]);
  });

  it("takes a score for a picked goal and refuses one for a goal that was not picked", async () => {
    const { teacher, a, b } = await plan(true);
    expect((await call("PUT", "/api/iep/week-scores", teacher, { week_starting: WEEK, scores: [{ goal_id: a, score: 3 }] })).status).toBe(200);
    const refused = await call("PUT", "/api/iep/week-scores", teacher, { week_starting: WEEK, scores: [{ goal_id: b, score: 3 }] });
    expect(refused).toEqual({ status: 400, body: { errors: IepYearlyErrorMessage.GOAL_NOT_PICKED } });
  });

  it("keeps the way plans were scored for a plan with no goal picked in any week", async () => {
    const { teacher } = await plan(false);
    const board = (await call<IepScoreBoard>("GET", `/api/iep/week-scores?week_starting=${WEEK}`, teacher)).body.data!;
    expect(board.groups.flatMap((group) => group.items)).toHaveLength(2);
  });
});
