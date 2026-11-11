import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { AuthErrorMessage } from "../constants/auth";
import { IepErrorMessage, IepPlanStatus } from "../constants/iep";
import { prismaClient } from "../lib/prisma";
import type { IepPlanListResponse } from "../model/iep-model";
import { addDays } from "../utils/date";
import { goal, iepWorld, MANAGER, monday, READER, SECONDARY, WIDE, WRITER } from "./iep-world";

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
    expect(design).toMatchObject({ plan: null, plan_status: IepPlanStatus.NOT_STARTED, version: 0, can_write: false, can_create_plan: true });
  });
});

describe("creating a plan", () => {
  it("lets the SE teacher of the student create it as a draft with the period", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const created = await api.createPlan("ana", cookie, { period_start: monday(0), weeks: 3 });
    expect(created.status).toBe(201);
    const design = created.body.data!;
    expect(design.plan).toMatchObject({ period_start: monday(0), period_end: addDays(monday(0), 20), weeks: 3, copied_from_id: null });
    expect(design).toMatchObject({ plan_status: IepPlanStatus.DRAFT, can_write: true, can_delete_plan: true });
    expect(await prismaClient.iepPlan.count({ where: { student_id: world.id("ana") } })).toBe(1);
  });

  it("asks for a Monday and from 1 to 6 weeks", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    expect((await api.createPlan("ana", cookie, { period_start: addDays(monday(0), 1) })).status).toBe(400);
    expect((await api.createPlan("ana", cookie, { weeks: 0 })).status).toBe(400);
    expect((await api.createPlan("ana", cookie, { weeks: 7 })).status).toBe(400);
    expect((await api.createPlan("ana", cookie, { weeks: 6 })).status).toBe(201);
  });

  it("refuses a plan that touches the weeks of another plan of the student", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    await api.createPlan("ana", cookie, { period_start: monday(0), weeks: 2 });
    expect(await api.createPlan("ana", cookie, { period_start: monday(1), weeks: 1 })).toEqual({ status: 409, body: { errors: IepErrorMessage.PLAN_OVERLAP } });
    expect(await api.createPlan("ana", cookie, { period_start: monday(-1), weeks: 2 })).toEqual({ status: 409, body: { errors: IepErrorMessage.PLAN_OVERLAP } });
    expect((await api.createPlan("ana", cookie, { period_start: monday(2), weeks: 1 })).status).toBe(201);
    expect((await api.createPlan("ana", cookie, { period_start: monday(-1), weeks: 1 })).status).toBe(201);
  });

  it("lets only the SE teacher of the student create, and only with a support teacher", async () => {
    expect((await api.createPlan("ana", await signIn(world.coordinator, MANAGER))).status).toBe(403);
    expect((await api.createPlan("dee", await signIn(world.teacherOne, WRITER))).status).toBe(403);
    expect((await api.createPlan("ana", await signIn(world.teacherOne, READER))).status).toBe(403);
    expect((await api.createPlan("cy", await signIn(world.coordinatorWide, WIDE, null))).status).toBe(403);
  });

  it("copies the active goals of the plan before it, and nothing else", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const first = (await api.createPlan("ana", cookie, { period_start: monday(-4), weeks: 1 })).body.data!.plan!.id;
    await api.addGoal(first, cookie, goal({ goal_points: ["Keeps one", "Keeps two"] }));
    const copied = await api.createPlan("ana", cookie, { period_start: monday(0), weeks: 2, copy_goals: true });
    expect(copied.status).toBe(201);
    expect(copied.body.data!.plan!.copied_from_id).toBe(first);
    expect(copied.body.data!.goals.map((item) => item.current.goal_points)).toEqual([["Keeps one", "Keeps two"]]);
    expect(copied.body.data!.goals[0]!.current.owners.map((owner) => owner.email)).toEqual([world.teacherOne.email]);
  });

  it("refuses to copy when there is no earlier plan or no active goal in it", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    expect(await api.createPlan("ana", cookie, { copy_goals: true })).toEqual({ status: 409, body: { errors: IepErrorMessage.NO_PLAN_TO_COPY } });
    await api.createPlan("ana", cookie, { period_start: monday(-4), weeks: 1 });
    expect(await api.createPlan("ana", cookie, { copy_goals: true })).toEqual({ status: 409, body: { errors: IepErrorMessage.NO_GOAL_TO_COPY } });
  });
});

describe("the current plan and the plans of a student", () => {
  it("shows the running plan, else the next one, else the last one", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const past = (await api.createPlan("ana", cookie, { period_start: monday(-6), weeks: 1 })).body.data!.plan!.id;
    expect((await api.student("ana", cookie)).body.data!.plan!.id).toBe(past);
    const next = (await api.createPlan("ana", cookie, { period_start: monday(3), weeks: 1 })).body.data!.plan!.id;
    expect((await api.student("ana", cookie)).body.data!.plan!.id).toBe(next);
    const running = (await api.createPlan("ana", cookie, { period_start: monday(0), weeks: 1 })).body.data!.plan!.id;
    expect((await api.student("ana", cookie)).body.data!.plan!.id).toBe(running);
  });

  it("lists the plans newest period first with their status", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    await api.createPlan("ana", cookie, { period_start: monday(-6), weeks: 1 });
    await api.createPlan("ana", cookie, { period_start: monday(0), weeks: 2 });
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

  it("locks the goals of a ready plan until the coordinator puts it back to draft", async () => {
    const { planId, design } = await api.readyPlan("ana", world.teacherOne);
    const cookie = await signIn(world.teacherOne, WRITER);
    expect(await api.addGoal(planId, cookie)).toEqual({ status: 409, body: { errors: IepErrorMessage.PLAN_NOT_DRAFT } });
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
    expect(await api.readiness(planId, manager, { expected_version: created.version, readiness: "READY" })).toEqual({ status: 409, body: { errors: IepErrorMessage.NOT_READY_YET } });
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

describe("deleting a plan", () => {
  it("lets the SE teacher delete a draft plan with all its goals", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const { planId, design } = await api.draftPlan("ana", world.teacherOne);
    const deleted = await api.deletePlan(planId, cookie, design.version);
    expect(deleted.status).toBe(200);
    expect(await prismaClient.iepPlan.count({ where: { student_id: world.id("ana") } })).toBe(0);
    expect(await prismaClient.iepGoal.count({ where: { plan_id: planId } })).toBe(0);
  });

  it("refuses a ready plan, a stale version, and anyone but the SE teacher", async () => {
    const draft = await api.draftPlan("ana", world.teacherOne);
    const cookie = await signIn(world.teacherOne, WRITER);
    expect(await api.deletePlan(draft.planId, cookie, draft.design.version + 3)).toEqual({ status: 409, body: { errors: IepErrorMessage.VERSION_CONFLICT } });
    expect((await api.deletePlan(draft.planId, await signIn(world.coordinator, MANAGER), draft.design.version)).status).toBe(403);
    const ready = (await api.readiness(draft.planId, await signIn(world.coordinator, MANAGER), { expected_version: draft.design.version, readiness: "READY" })).body.data!;
    expect(await api.deletePlan(draft.planId, cookie, ready.version)).toEqual({ status: 403, body: { errors: IepErrorMessage.PLAN_DELETE_DENIED } });
  });
});
