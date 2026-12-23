import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { AuthErrorMessage } from "../constants/auth";
import { IepErrorMessage, IepPlanStatus } from "../constants/iep";
import { prismaClient } from "../lib/prisma";
import type { IepPlanListResponse } from "../model/iep-model";
import { parseIsoDate } from "../utils/date";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { addDays } from "../utils/date";
import { goal, iepWorld, MANAGER, monday, READER, THIS_MONDAY, WIDE, WRITER } from "./iep-world";

const world = iepWorld("iepd");
const { api, signIn, call } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

const plansOf = (student: string, cookie: string) => call<IepPlanListResponse>("GET", `/api/iep/students/${world.id(student)}/plans`, cookie);

describe("who sees what", () => {
  it("opens the IEP of a student in reach and refuses one out of reach", async () => {
    expect((await api.student("ana", await signIn(world.teacherOne, READER))).status).toBe(200);
    expect(await api.student("dee", await signIn(world.teacherOne, READER))).toEqual({ status: 403, body: { errors: AuthErrorMessage.ACCESS_DENIED } });
    expect((await api.student("bo", await signIn(world.coordinator, MANAGER))).status).toBe(403);
    expect((await api.student("cy", await signIn(world.coordinatorWide, WIDE, null))).status).toBe(200);
    expect((await api.student("ana", "")).status).toBe(401);
  });

  it("starts empty for a student without a plan", async () => {
    const design = (await api.student("ana", await signIn(world.teacherOne, WRITER))).body.data!;
    expect(design).toMatchObject({ plan: null, plan_status: IepPlanStatus.NOT_STARTED, version: 0, can_write: false });
  });
});

describe("the plans the system prepares", () => {
  it("has no way to make a plan or to delete one by hand", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const created = await api.createPlan("ana", cookie, { period_start: monday(0) });
    const planId = created.body.data!.plan!.id;

    expect((await call("POST", `/api/iep/students/${world.id("ana")}/plans`, cookie, { period_start: monday(1), weeks: 1, copy_goals: false })).status).toBe(404);
    expect((await call("DELETE", `/api/iep/plans/${planId}?expected_version=1`, cookie)).status).toBe(404);
  });

  it("is a draft of one week that the SE teacher of the student writes goals in", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const design = (await api.createPlan("ana", cookie, { period_start: monday(0) })).body.data!;

    expect(design.plan).toMatchObject({ period_start: monday(0), period_end: addDays(monday(0), 6), weeks: 1, copied_from_id: null });
    expect(design).toMatchObject({ plan_status: IepPlanStatus.DRAFT, can_write: true, goals: [] });
    expect(await prismaClient.iepPlan.count({ where: { student_id: world.id("ana") } })).toBe(1);
    await api.addGoal(design.plan!.id, cookie);
  });

  it("is prepared once for the school year, from the first week of its first semester", async () => {
    await IepPlanAutomationService.run(THIS_MONDAY);

    const plans = await prismaClient.iepPlan.findMany({ where: { student_id: world.id("ana") }, select: { id: true, period_start: true, period_end: true, weeks: true, academic_year_id: true } });
    expect(plans).toHaveLength(1);
    expect(plans[0]!.period_start.toISOString().slice(0, 10)).toBe("2026-07-13");
    expect(plans[0]!.period_end.getTime()).toBeGreaterThan(parseIsoDate("2026-12-01").getTime());
    expect(plans[0]!.weeks).toBeGreaterThan(20);
    expect(plans[0]!.academic_year_id).not.toBeNull();
    expect(await prismaClient.iepChange.count({ where: { action: "PLAN_CREATED", changed_by_id: null, plan: { student_id: world.id("ana") } } })).toBe(1);
    expect(await prismaClient.iepPlan.count({ where: { student_id: world.id("cy") } })).toBe(0);
    // Run again: the plan of the year is left as it is.
    await IepPlanAutomationService.run(THIS_MONDAY);
    expect(await prismaClient.iepPlan.count({ where: { student_id: world.id("ana") } })).toBe(1);
  });
});

describe("the calendar of a plan", () => {
  it("holds every week of the school year as a unit of the one plan, each with its month and its week of the month", async () => {
    await IepPlanAutomationService.run(THIS_MONDAY);
    const cookie = await signIn(world.teacherOne, WRITER);
    const items = (await plansOf("ana", cookie)).body.data!.items;
    expect(items).toHaveLength(1);
    const plan = items[0]!;
    expect(plan.units).toHaveLength(plan.weeks);
    expect(plan.units[0]!.week_starting).toBe("2026-07-13");
    const november = plan.units.filter((unit) => unit.week_starting.startsWith("2026-11"));
    expect(november.length).toBeGreaterThanOrEqual(4);
    expect(november.map((unit) => unit.week_number)).toEqual(november.map((_, index) => index + 1));
  });
});

describe("the current plan and the plans of a student", () => {
  it("shows the running plan, else the next one, else the last one", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const past = (await api.createPlan("ana", cookie, { period_start: monday(-6) })).body.data!.plan!.id;
    expect((await api.student("ana", cookie)).body.data!.plan!.id).toBe(past);
    const next = (await api.createPlan("ana", cookie, { period_start: monday(3) })).body.data!.plan!.id;
    expect((await api.student("ana", cookie)).body.data!.plan!.id).toBe(next);
    const running = (await api.createPlan("ana", cookie, { period_start: monday(0) })).body.data!.plan!.id;
    expect((await api.student("ana", cookie)).body.data!.plan!.id).toBe(running);
  });

  it("lists the plans newest period first with their status", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    await api.createPlan("ana", cookie, { period_start: monday(-6) });
    await api.createPlan("ana", cookie, { period_start: monday(0) });
    const items = (await plansOf("ana", cookie)).body.data!.items;
    expect(items.map((item) => item.period_start)).toEqual([monday(0), monday(-6)]);
    expect(items.every((item) => item.plan_status === IepPlanStatus.DRAFT)).toBe(true);
    expect((await plansOf("dee", cookie)).status).toBe(403);
  });
});

describe("goals", () => {
  it("has no way to write a goal, give it new words, mark a plan ready or note a plan by hand: the Plan IEP does that", async () => {
    const { planId, design } = await api.draftPlan("ana", world.teacherOne);
    const teacher = await signIn(world.teacherOne, WRITER);
    const manager = await signIn(world.coordinator, MANAGER);

    expect((await call("POST", `/api/iep/plans/${planId}/goals`, teacher, goal())).status).toBe(404);
    expect((await call("POST", `/api/iep/plans/${planId}/goals/batch`, teacher, { goals: [goal()] })).status).toBe(404);
    expect((await call("POST", `/api/iep/goals/${design.goals[0]!.id}/versions`, teacher, { ...goal(), expected_lifecycle_version: 1 })).status).toBe(404);
    expect((await call("PUT", `/api/iep/plans/${planId}/readiness`, manager, { expected_version: design.version, readiness: "READY" })).status).toBe(404);
    expect((await call("POST", `/api/iep/plans/${planId}/notes`, manager, { text: "x" })).status).toBe(404);
    expect((await api.plan(planId, teacher)).body.data!).toMatchObject({ version: design.version, plan_status: IepPlanStatus.DRAFT });
  });

  it("belongs to the SE teacher, and keeps its earlier words in the history", async () => {
    const { design } = await api.draftPlan("ana", world.teacherOne);
    const cookie = await signIn(world.teacherOne, WRITER);
    expect(design.goals[0]!.current.owners.map((owner) => owner.email)).toEqual([world.teacherOne.email]);

    const revised = (await api.reviseGoal(design.goals[0]!.id, cookie, goal({ goal_points: ["Greets two classmates"] }))).body.data!.goals[0]!;

    expect(revised.current.goal_points).toEqual(["Greets two classmates"]);
    expect(revised.history).toHaveLength(1);
  });

  it("deletes a goal that was never approved, and refuses an approved one", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const { planId, design } = await api.draftPlan("ana", world.teacherOne);
    const second = (await api.addGoal(planId, cookie, goal({ goal_points: ["Second goal"] }))).body.data!.goals[1]!;
    expect((await api.deleteGoal(second.id, cookie, second.lifecycle_version)).body.data!.goals).toHaveLength(1);
    const ready = await api.markReady(planId, await signIn(world.coordinator, MANAGER));
    expect(ready.status).toBe(200);
    const only = ready.body.data!.goals[0]!;
    expect(await api.deleteGoal(only.id, cookie, only.lifecycle_version)).toEqual({ status: 403, body: { errors: IepErrorMessage.GOAL_DELETE_DENIED } });
    expect(design.goals).toHaveLength(1);
  });
});

describe("reopening a goal", () => {
  it("is for the coordinator and only for an achieved goal", async () => {
    const { design } = await api.draftPlan("ana", world.teacherOne);
    const g = design.goals[0]!;
    const manager = await signIn(world.coordinator, MANAGER);
    const body = { expected_lifecycle_version: g.lifecycle_version, reason: "Not yet achieved", confirmed: true };
    expect(await api.reopenGoal(g.id, manager, body)).toEqual({ status: 409, body: { errors: IepErrorMessage.GOAL_NOT_ACHIEVED } });
    expect((await api.reopenGoal(g.id, await signIn(world.teacherOne, WRITER), body)).status).toBe(403);
  });
});

