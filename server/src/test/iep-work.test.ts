import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { prismaClient } from "../lib/prisma";
import type { IepWorkResponse } from "../service/iep-work-service";
import { addDays } from "../utils/date";
import { iepWorld, MANAGER, monday, READER, THIS_MONDAY, WEEK_NOTES, WRITER } from "./iep-world";
import { TEST_RUN_ID, seedPhoto } from "./test-utils";

const world = iepWorld("wk2");
const { api, signIn, call } = world;

beforeAll(() => world.setup());
afterAll(async () => {
  await prismaClient.schoolHoliday.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
  await world.teardown();
});
beforeEach(async () => {
  await world.reset();
  await prismaClient.schoolHoliday.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
});

const work = async (who = world.teacherOne, permissions = WRITER) => call<IepWorkResponse>("GET", "/api/iep/work", await signIn(who, permissions));
const entry = (goalId: string) => ({
  goal_id: goalId,
  expected_goal_lifecycle_version: 1,
  score: 3,
  achievement_confirmed: false,
  strategy_support: "Cards",
  response_outcome: "Greeted a classmate"
});

describe("the weekly work of an SE teacher", () => {
  it("lists the students whose plan of this week is ready, with a goal to write and no evidence yet", async () => {
    const ready = await api.readyPlan("ana", world.teacherOne, { period_start: THIS_MONDAY });

    const res = await work();

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ total: 1, attention: true });
    expect(res.body.data!.items[0]).toMatchObject({ student: { full_name: "Ana" }, state: "NOT_STARTED", goal_count: 1, plan: { id: ready.planId, period_start: THIS_MONDAY } });
  });

  it("says a draft of evidence is a draft, and drops the student once the week is submitted", async () => {
    const ready = await api.readyPlan("ana", world.teacherOne, { period_start: THIS_MONDAY });
    const cookie = await signIn(world.teacherOne, WRITER);
    const body = { week_starting: THIS_MONDAY, expected_version: 0, entries: [entry(ready.design.goals[0]!.id)], ...WEEK_NOTES };
    await call("PUT", `/api/iep/plans/${ready.planId}/evidence`, cookie, body);

    expect((await work()).body.data!.items[0]).toMatchObject({ state: "DRAFT" });

    await signIn(world.teacherOne, WRITER);
    await seedPhoto(ready.planId, body.week_starting);
    expect((await call("POST", `/api/iep/plans/${ready.planId}/evidence/submit`, cookie, { ...body, expected_version: 1 })).status).toBe(200);
    expect((await work()).body.data).toEqual({ items: [], total: 0, revisions: 0, attention: false });
  });

  it("leaves out a plan that is not ready, one of another week, and a week with no school", async () => {
    await api.draftPlan("ana", world.teacherOne, { period_start: THIS_MONDAY });
    expect((await work()).body.data!.total).toBe(0);

    await world.reset();
    await api.readyPlan("ana", world.teacherOne, { period_start: monday(-2) });
    await api.readyPlan("dee", world.teacherTwo, { period_start: THIS_MONDAY });
    expect((await work()).body.data!.total).toBe(0);

    await world.reset();
    await api.readyPlan("ana", world.teacherOne, { period_start: THIS_MONDAY });
    const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } });
    await prismaClient.schoolHoliday.create({ data: { name: `${TEST_RUN_ID}-break`, start_date: new Date(`${THIS_MONDAY}T00:00:00Z`), end_date: new Date(`${addDays(THIS_MONDAY, 6)}T00:00:00Z`), created_by_id: user.id } });
    expect((await work()).body.data!.total).toBe(0);
  });

  it("is the work of the teacher of the student only, one list each", async () => {
    await api.readyPlan("ana", world.teacherOne, { period_start: THIS_MONDAY });
    await api.readyPlan("dee", world.teacherTwo, { period_start: THIS_MONDAY });

    expect((await work(world.teacherOne)).body.data!.items.map((item) => item.student.full_name)).toEqual(["Ana"]);
    expect((await work(world.teacherTwo)).body.data!.items.map((item) => item.student.full_name)).toEqual(["Dee"]);
  });

  it("is for the SE teacher: the coordinator, a reader and someone with no access are refused", async () => {
    expect((await work(world.coordinator, MANAGER)).status).toBe(403);
    expect((await work(world.teacherOne, READER)).status).toBe(403);
    expect((await call("GET", "/api/iep/work", "")).status).toBe(401);
  });
});
