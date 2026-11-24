import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepAction, IepGoalStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { IepService } from "../service/iep-service";
import { serializable } from "../utils/iep-transaction";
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
const startsOf = async (student: string) => (await prismaClient.iepPlan.findMany({ where: { student_id: world.id(student) }, orderBy: { period_start: "asc" }, select: { period_start: true } })).map((plan) => plan.period_start.toISOString().slice(0, 10));
const planOf = (student: string, start: string) =>
  prismaClient.iepPlan.findFirst({
    where: { student_id: world.id(student), period_start: { lte: parseIsoDate(start) }, period_end: { gte: parseIsoDate(start) } },
    include: { goals: { orderBy: { created_at: "asc" }, include: { versions: { include: { owners: true } } } } },
  });
const fill = async (planId: string) => {
  const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } });
  return serializable((tx) => IepService.fillFromPrevious(tx, planId, { user }));
};

describe("the plans prepared for every month", () => {
  it("prepares a draft for each student with an SE teacher, whether or not the teacher ever signed in", async () => {
    await IepPlanAutomationService.run(THIS_MONDAY);

    for (const student of ["ana", "dee", "bo"]) {
      const made = (await planOf(student, THIS_MONDAY))!;
      expect(made).toMatchObject({ readiness: "DRAFT", weeks: 4, copied_from_id: null, closed_at: null });
      expect(made.period_end).toEqual(parseIsoDate("2026-11-30"));
      expect(made.goals).toHaveLength(0);
    }
    expect(await startsOf("cy")).toEqual([]);
    expect(await prismaClient.iepChange.count({ where: { action: IepAction.PLAN_CREATED, changed_by_id: null, plan: { student_id: world.id("ana") } } })).toBe((await startsOf("ana")).length);
  });

  it("covers every week of every semester of the school year, from the first week of the first one", async () => {
    await IepPlanAutomationService.run(addDays(THIS_MONDAY, 3));

    const starts = await startsOf("ana");
    expect(starts[0]).toBe("2026-07-13");
    expect(starts.length).toBeGreaterThan(4);
    // One plan a month: it begins on the first day of the month and ends on its last day, and holds its weeks.
    const november = await prismaClient.iepPlan.findMany({ where: { student_id: world.id("ana"), period_start: { gte: parseIsoDate("2026-11-01"), lte: parseIsoDate("2026-11-30") } }, select: { period_start: true, period_end: true, weeks: true } });
    expect(november.map((plan) => [plan.period_start.toISOString().slice(0, 10), plan.period_end.toISOString().slice(0, 10), plan.weeks])).toEqual([["2026-11-01", "2026-11-30", 4]]);
    expect(starts).toContain("2026-10-01");
    expect(starts).not.toContain("2026-12-21");
    expect(starts).not.toContain("2027-06-28");
  });

  it("leaves a week that has a plan as it is, and prepares nothing twice", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const own = (await api.createPlan("ana", cookie, { period_start: THIS_MONDAY })).body.data!;
    await api.addGoal(own.plan!.id, cookie);

    const first = await IepPlanAutomationService.run(THIS_MONDAY);
    const total = (await startsOf("ana")).length;
    const second = await IepPlanAutomationService.run(THIS_MONDAY);

    expect(first).toBeGreaterThan(0);
    expect(second).toBe(0);
    expect((await startsOf("ana")).length).toBe(total);
    expect((await planOf("ana", THIS_MONDAY))!.goals).toHaveLength(1);
  });

  it("skips a month with no school day, and keeps a month that only has a week of holiday", async () => {
    const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } }).catch(async () => {
      await api.student("ana", await signIn(world.teacherOne, WRITER));
      return prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } });
    });
    await prismaClient.schoolHoliday.create({ data: { name: `${TEST_RUN_ID}-break`, start_date: parseIsoDate("2026-10-01"), end_date: parseIsoDate("2026-10-31"), created_by_id: user.id } });
    await prismaClient.schoolHoliday.create({ data: { name: `${TEST_RUN_ID}-pause`, start_date: parseIsoDate("2026-11-09"), end_date: parseIsoDate("2026-11-13"), created_by_id: user.id } });

    await IepPlanAutomationService.run(THIS_MONDAY);

    const starts = await startsOf("ana");
    // October has no school day at all; November has one week off and keeps its plan of four weeks.
    expect(starts).not.toContain("2026-10-01");
    expect(starts).toContain("2026-11-01");
    expect((await planOf("ana", "2026-11-10"))!.weeks).toBe(4);
  });

  it("is not prepared for a student without an SE teacher, one who is not active, or one who is not in special needs", async () => {
    await prismaClient.student.update({ where: { id: world.id("bo") }, data: { is_active: false } });
    await prismaClient.student.update({ where: { id: world.id("dee") }, data: { special_needs: false } });

    await IepPlanAutomationService.run(THIS_MONDAY);

    expect(await startsOf("cy")).toEqual([]);
    expect(await startsOf("dee")).toEqual([]);
    expect(await startsOf("bo")).toEqual([]);
    expect((await startsOf("ana")).length).toBeGreaterThan(0);
    await prismaClient.student.update({ where: { id: world.id("bo") }, data: { is_active: true } });
    await prismaClient.student.update({ where: { id: world.id("dee") }, data: { special_needs: true } });
  });

  it("lets the SE teacher add the first goal to the prepared plan and the coordinator mark it ready", async () => {
    await IepPlanAutomationService.run(THIS_MONDAY);
    const draft = (await planOf("ana", THIS_MONDAY))!;

    const added = await api.addGoal(draft.id, await signIn(world.teacherOne, WRITER));
    const ready = await api.readiness(draft.id, await signIn(world.coordinator, MANAGER), { expected_version: added.body.data!.version, readiness: "READY" });

    expect(added.status).toBe(201);
    expect(ready.status).toBe(200);
  });
});

describe("the goals that carry into the plan of this month", () => {
  it("are the goals still active of the plan before, for the teacher of the student, when the job runs", async () => {
    const { planId } = await api.draftPlan("ana", world.teacherOne, { period_start: "2026-10-19" });

    await IepPlanAutomationService.run(THIS_MONDAY);

    const made = (await planOf("ana", THIS_MONDAY))!;
    expect(made.copied_from_id).toBe(planId);
    expect(made.goals).toHaveLength(1);
    expect(made.goals[0]!.versions[0]!.owners.map((owner) => owner.member_email)).toEqual([world.teacherOne.email]);
  });

  it("are not carried by the job into a plan that already has goals of its own", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const before = (await api.createPlan("ana", cookie, { period_start: monday(-1) })).body.data!;
    await api.addGoal(before.plan!.id, cookie);
    const own = (await api.createPlan("ana", cookie, { period_start: THIS_MONDAY })).body.data!;
    await api.addGoal(own.plan!.id, cookie, goal({ goal_points: ["Its own goal"] }));

    await IepPlanAutomationService.run(THIS_MONDAY);

    expect((await planOf("ana", THIS_MONDAY))!.goals.map((item) => item.versions[0]!.goal_text)).toEqual(["Its own goal"]);
  });

  it("leave out a goal that was achieved, and an empty plan between does not break the chain", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const before = (await api.createPlan("ana", cookie, { period_start: monday(-3) })).body.data!;
    await api.addGoal(before.plan!.id, cookie, goal({ goal_points: ["Stays"] }));
    const second = (await api.addGoal(before.plan!.id, cookie, goal({ goal_points: ["Done"] }))).body.data!.goals[1]!;
    await prismaClient.iepGoal.update({ where: { id: second.id }, data: { status: IepGoalStatus.ACHIEVED, achieved_at: new Date() } });
    await api.createPlan("ana", cookie, { period_start: monday(-2) });
    const target = (await api.createPlan("ana", cookie, { period_start: monday(-1) })).body.data!.plan!.id;

    expect(await fill(target)).toBe(true);

    const filled = await prismaClient.iepPlan.findUniqueOrThrow({ where: { id: target }, include: { goals: { include: { versions: true } } } });
    expect(filled.goals.map((item) => item.versions[0]!.goal_text)).toEqual(["Stays"]);
    expect(filled.copied_from_id).toBe(before.plan!.id);
  });

  it("do not come back from an older plan once a later plan had them achieved", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const first = (await api.createPlan("ana", cookie, { period_start: monday(-3) })).body.data!;
    await api.addGoal(first.plan!.id, cookie);
    const second = (await api.createPlan("ana", cookie, { period_start: monday(-2) })).body.data!;
    const goalOfSecond = (await api.addGoal(second.plan!.id, cookie)).body.data!.goals[0]!;
    await prismaClient.iepGoal.update({ where: { id: goalOfSecond.id }, data: { status: IepGoalStatus.ACHIEVED, achieved_at: new Date() } });
    const target = (await api.createPlan("ana", cookie, { period_start: monday(-1) })).body.data!.plan!.id;

    expect(await fill(target)).toBe(false);
  });

  it("are not carried into a plan that has goals, is ready, or is closed", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const before = (await api.createPlan("ana", cookie, { period_start: monday(-2) })).body.data!;
    await api.addGoal(before.plan!.id, cookie);
    const own = (await api.createPlan("ana", cookie, { period_start: monday(-1) })).body.data!.plan!.id;
    await api.addGoal(own, cookie, goal({ goal_points: ["Its own"] }));
    expect(await fill(own)).toBe(false);

    const ready = (await api.createPlan("ana", cookie, { period_start: monday(0) })).body.data!.plan!.id;
    await prismaClient.iepPlan.update({ where: { id: ready }, data: { readiness: "READY" } });
    expect(await fill(ready)).toBe(false);
    const closed = (await api.createPlan("ana", cookie, { period_start: monday(1) })).body.data!.plan!.id;
    await prismaClient.iepPlan.update({ where: { id: closed }, data: { closed_at: new Date() } });
    expect(await fill(closed)).toBe(false);
  });
});
