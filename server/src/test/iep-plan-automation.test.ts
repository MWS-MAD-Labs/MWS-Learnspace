import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepAction, IepGoalStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { addDays, parseIsoDate } from "../utils/date";
import { goal, iepWorld, MANAGER, monday, THIS_MONDAY, WRITER } from "./iep-world";
import { TEST_RUN_ID } from "./test-utils";

const world = iepWorld("pa");
const { api, signIn } = world;

beforeAll(() => world.setup());
afterAll(async () => {
  await world.reset();
  await clearHolidays();
  await world.teardown();
});
beforeEach(async () => {
  await world.reset();
  await clearHolidays();
});

const clearHolidays = () => prismaClient.schoolHoliday.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
const planOf = (student: string, start: string) =>
  prismaClient.iepPlan.findFirst({
    where: { student_id: world.id(student), period_start: parseIsoDate(start) },
    include: { goals: { orderBy: { created_at: "asc" }, include: { versions: { include: { owners: true } } } } },
  });
const countPlans = (student: string) => prismaClient.iepPlan.count({ where: { student_id: world.id(student) } });

describe("the plan of the week, made on Monday", () => {
  it("makes a draft for this week from the goals still active in the last plan, for the teacher of the student", async () => {
    const { planId } = await api.draftPlan("ana", world.teacherOne, { period_start: monday(-1) });

    expect(await IepPlanAutomationService.run(THIS_MONDAY)).toBe(1);

    const made = (await planOf("ana", THIS_MONDAY))!;
    expect(made).toMatchObject({ readiness: "DRAFT", weeks: 1, copied_from_id: planId });
    expect(made.period_end).toEqual(parseIsoDate(addDays(THIS_MONDAY, 6)));
    expect(made.goals).toHaveLength(1);
    expect(made.goals[0]!.versions[0]!.owners.map((owner) => owner.member_email)).toEqual([world.teacherOne.email]);
    const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } });
    expect((await prismaClient.iepChange.findFirstOrThrow({ where: { plan_id: made.id, action: IepAction.PLAN_CREATED } })).changed_by_id).toBe(user.id);
  });

  it("works from any day of the week, makes nothing twice, and leaves other students alone", async () => {
    await api.draftPlan("ana", world.teacherOne, { period_start: monday(-1) });

    expect(await IepPlanAutomationService.run(addDays(THIS_MONDAY, 3))).toBe(1);
    expect(await IepPlanAutomationService.run(addDays(THIS_MONDAY, 3))).toBe(0);
    expect(await countPlans("ana")).toBe(2);
    expect(await countPlans("dee")).toBe(0);
  });

  it("carries only the goals that are still active, and nothing when none is", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const created = await api.createPlan("ana", cookie, { period_start: monday(-1) });
    const planId = created.body.data!.plan!.id;
    await api.addGoal(planId, cookie, goal({ goal_points: ["Stays"] }));
    const second = (await api.addGoal(planId, cookie, goal({ goal_points: ["Done"] }))).body.data!.goals[1]!;
    await prismaClient.iepGoal.update({ where: { id: second.id }, data: { status: IepGoalStatus.ACHIEVED, achieved_at: new Date() } });

    await IepPlanAutomationService.run(THIS_MONDAY);

    const made = (await planOf("ana", THIS_MONDAY))!;
    expect(made.goals.map((item) => item.versions[0]!.goal_text)).toEqual(["Stays"]);

    await world.reset();
    const done = await api.draftPlan("ana", world.teacherOne, { period_start: monday(-1) });
    await prismaClient.iepGoal.updateMany({ where: { plan_id: done.planId }, data: { status: IepGoalStatus.ACHIEVED, achieved_at: new Date() } });
    expect(await IepPlanAutomationService.run(THIS_MONDAY)).toBe(0);
    expect(await planOf("ana", THIS_MONDAY)).toBeNull();
  });

  it("leaves a week that has a plan as it is, and a student whose first plan is yet to come", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    await api.draftPlan("ana", world.teacherOne, { period_start: monday(-1) });
    await api.createPlan("ana", cookie, { period_start: THIS_MONDAY });

    expect(await IepPlanAutomationService.run(THIS_MONDAY)).toBe(0);
    expect((await planOf("ana", THIS_MONDAY))!.goals).toHaveLength(0);

    await world.reset();
    await api.createPlan("ana", cookie, { period_start: monday(1) });
    expect(await IepPlanAutomationService.run(THIS_MONDAY)).toBe(0);
  });

  it("makes nothing for a week with no school", async () => {
    await api.draftPlan("ana", world.teacherOne, { period_start: monday(-1) });
    const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } });
    await prismaClient.schoolHoliday.create({ data: { name: `${TEST_RUN_ID}-break`, start_date: parseIsoDate(THIS_MONDAY), end_date: parseIsoDate(addDays(THIS_MONDAY, 4)), created_by_id: user.id } });

    expect(await IepPlanAutomationService.run(THIS_MONDAY)).toBe(0);
    expect(await planOf("ana", THIS_MONDAY)).toBeNull();
  });

  it("does not make again a draft that the teacher deleted this week", async () => {
    await api.draftPlan("ana", world.teacherOne, { period_start: monday(-1) });
    await IepPlanAutomationService.run(THIS_MONDAY);
    const cookie = await signIn(world.teacherOne, WRITER);
    const draft = (await planOf("ana", THIS_MONDAY))!;
    expect((await api.deletePlan(draft.id, cookie, draft.version)).status).toBe(200);

    expect(await IepPlanAutomationService.run(THIS_MONDAY)).toBe(0);
    expect(await planOf("ana", THIS_MONDAY)).toBeNull();
  });

  it("makes one plan for this week when the last plan is weeks old, without filling the weeks between", async () => {
    await api.draftPlan("ana", world.teacherOne, { period_start: monday(-4) });

    expect(await IepPlanAutomationService.run(THIS_MONDAY)).toBe(1);

    expect(await countPlans("ana")).toBe(2);
    expect(await planOf("ana", monday(-2))).toBeNull();
    expect((await planOf("ana", THIS_MONDAY))!.goals).toHaveLength(1);
  });

  it("lets the coordinator mark the made draft ready like any other", async () => {
    await api.draftPlan("ana", world.teacherOne, { period_start: monday(-1) });
    await IepPlanAutomationService.run(THIS_MONDAY);
    const draft = (await planOf("ana", THIS_MONDAY))!;

    const res = await api.readiness(draft.id, await signIn(world.coordinator, MANAGER), { expected_version: draft.version, readiness: "READY" });

    expect(res.status).toBe(200);
  });
});
