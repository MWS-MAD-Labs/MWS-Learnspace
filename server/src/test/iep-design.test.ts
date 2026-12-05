import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { AuthErrorMessage } from "../constants/auth";
import { IepErrorMessage, IepPlanStatus } from "../constants/iep";
import { prismaClient } from "../lib/prisma";
import type { IepPlanListResponse } from "../model/iep-model";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { addDays } from "../utils/date";
import { goal, iepWorld, MANAGER, monday, READER, SECONDARY, THIS_MONDAY, WIDE, WRITER } from "./iep-world";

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
    expect((await api.addGoal(design.plan!.id, cookie)).status).toBe(201);
  });

  it("is prepared for every month of every semester of the school year", async () => {
    await IepPlanAutomationService.run(THIS_MONDAY);

    const starts = (await prismaClient.iepPlan.findMany({ where: { student_id: world.id("ana") }, orderBy: { period_start: "asc" }, select: { period_start: true } })).map((plan) => plan.period_start.toISOString().slice(0, 10));
    expect(starts[0]).toBe("2026-07-13");
    expect(starts).toContain("2026-11-01");
    expect(starts.length).toBeGreaterThan(4);
    expect(new Set(starts).size).toBe(starts.length);
    expect(starts).not.toContain("2026-12-21");
    expect(await prismaClient.iepChange.count({ where: { action: "PLAN_CREATED", changed_by_id: null, plan: { student_id: world.id("ana") } } })).toBe(starts.length);
    expect(await prismaClient.iepPlan.count({ where: { student_id: world.id("cy") } })).toBe(0);
  });
});

describe("the calendar of a plan", () => {
  it("tells the month, the week of the month and the period it closes", async () => {
    await IepPlanAutomationService.run(THIS_MONDAY);
    const cookie = await signIn(world.teacherOne, WRITER);
    const items = (await plansOf("ana", cookie)).body.data!.items;
    const nov = (start: string) => items.find((item) => item.period_start === start)!;
    expect(nov("2026-11-01")).toMatchObject({ month: "2026-11", week_number: 1, weeks: 4, days: 30, closing: ["MONTH"] });
    expect(nov("2026-11-01").units.map((unit) => [unit.week_starting, unit.week_number])).toEqual([["2026-11-01", 1], ["2026-11-09", 2], ["2026-11-16", 3], ["2026-11-23", 4]]);
    expect(nov("2026-12-01")).toMatchObject({ month: "2026-12", week_number: 1, weeks: 2, days: 18, closing: ["MONTH", "SEMESTER"] });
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
  it("lets only the SE teacher of the student add goals, and gives them to that teacher", async () => {
    const { planId, design } = await api.draftPlan("ana", world.teacherOne);
    expect(design.goals).toHaveLength(1);
    expect(design.goals[0]!.current.owners.map((owner) => owner.email)).toEqual([world.teacherOne.email]);
    expect((await api.addGoal(planId, await signIn(world.coordinator, MANAGER))).status).toBe(403);
    expect((await api.addGoal(planId, await signIn(world.teacherTwo, WRITER))).status).toBe(403);
    expect((await api.addGoal(planId, await signIn(world.teacherOne, READER))).status).toBe(403);
  });

  it("has no success criteria of its own: the condition is written into the goal, and a body that sends them is refused", async () => {
    const { planId, design } = await api.draftPlan("ana", world.teacherOne);
    const cookie = await signIn(world.teacherOne, WRITER);

    expect(design.goals[0]!.current).not.toHaveProperty("criteria_points");
    expect((await api.addGoal(planId, cookie, goal({ goal_points: ["Greets a classmate with 80% consistency in 2 months"], criteria_points: ["Three a day"] }))).status).toBe(400);
    expect((await api.addGoal(planId, cookie, goal({ goal_points: ["Greets a classmate with 80% consistency in 2 months"] }))).status).toBe(201);
  });

  it("revises a goal into a new version and keeps the old one in the history", async () => {
    const { design } = await api.draftPlan("ana", world.teacherOne);
    const cookie = await signIn(world.teacherOne, WRITER);
    const g = design.goals[0]!;
    const revised = await api.reviseGoal(g.id, cookie, { ...goal({ goal_points: ["Greets two classmates"] }), expected_lifecycle_version: g.lifecycle_version });
    expect(revised.status).toBe(200);
    expect(revised.body.data!.goals[0]!.current.goal_points).toEqual(["Greets two classmates"]);
    expect(revised.body.data!.goals[0]!.history).toHaveLength(1);
    const stale = await api.reviseGoal(g.id, cookie, { ...goal(), expected_lifecycle_version: 99 });
    expect(stale).toEqual({ status: 409, body: { errors: IepErrorMessage.VERSION_CONFLICT } });
  });

  it("deletes one goal of a draft plan and refuses once the plan is ready", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const { planId, design } = await api.draftPlan("ana", world.teacherOne);
    const second = (await api.addGoal(planId, cookie, goal({ goal_points: ["Second goal"] }))).body.data!.goals[1]!;
    expect((await api.deleteGoal(second.id, cookie, second.lifecycle_version)).body.data!.goals).toHaveLength(1);
    const ready = await api.readiness(planId, await signIn(world.coordinator, MANAGER), { expected_version: (await api.plan(planId, cookie)).body.data!.version, readiness: "READY" });
    expect(ready.status).toBe(200);
    const only = ready.body.data!.goals[0]!;
    expect(await api.deleteGoal(only.id, cookie, only.lifecycle_version)).toEqual({ status: 403, body: { errors: IepErrorMessage.GOAL_DELETE_DENIED } });
    expect(design.goals).toHaveLength(1);
  });

  it("locks the goals of an approved week until the coordinator puts it back to draft", async () => {
    const { planId, design } = await api.readyPlan("ana", world.teacherOne);
    const cookie = await signIn(world.teacherOne, WRITER);
    expect(await api.addGoal(planId, cookie)).toEqual({ status: 409, body: { errors: IepErrorMessage.WEEK_PLAN_NOT_OPEN } });
    const g = design.goals[0]!;
    expect((await api.reviseGoal(g.id, cookie, { ...goal(), expected_lifecycle_version: g.lifecycle_version })).status).toBe(409);
    const back = await api.readiness(planId, await signIn(world.coordinator, MANAGER), { expected_version: design.version, readiness: "DRAFT" });
    expect(back.body.data!.plan_status).toBe(IepPlanStatus.DRAFT);
    expect((await api.addGoal(planId, cookie)).status).toBe(201);
  });
});

describe("readiness", () => {
  it("is marked by the coordinator of the unit only, and needs a goal with a teacher", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const created = (await api.createPlan("ana", cookie)).body.data!;
    const planId = created.plan!.id;
    const manager = await signIn(world.coordinator, MANAGER);
    expect(await api.readiness(planId, manager, { expected_version: created.version, readiness: "READY" })).toEqual({ status: 400, body: { errors: IepErrorMessage.NOT_READY_YET } });
    const added = (await api.addGoal(planId, cookie)).body.data!;
    expect((await api.readiness(planId, cookie, { expected_version: added.version, readiness: "READY" })).status).toBe(403);
    expect((await api.readiness(planId, await signIn(world.coordinatorSecondary, MANAGER, SECONDARY), { expected_version: added.version, readiness: "READY" })).status).toBe(403);
    expect((await api.readiness(planId, manager, { expected_version: added.version, readiness: "READY" })).body.data!.plan_status).toBe(IepPlanStatus.READY);
  });

  it("refuses a stale version", async () => {
    const { planId, design } = await api.draftPlan("ana", world.teacherOne);
    const manager = await signIn(world.coordinator, MANAGER);
    expect(await api.readiness(planId, manager, { expected_version: design.version + 5, readiness: "READY" })).toEqual({ status: 409, body: { errors: IepErrorMessage.VERSION_CONFLICT } });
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

