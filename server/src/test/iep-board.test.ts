import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepOverviewReason, IepPlanBoardSkip } from "../constants/iep";
import { prismaClient } from "../lib/prisma";
import type { IepOverviewResponse, IepPlanBoardApplied, IepPlanBoardResponse } from "../model/iep-board-model";
import type { IepReportQueueResponse } from "../model/iep-report-model";
import { iepWorld, MANAGER, monday, READER, WRITER, goal } from "./iep-world";

const world = iepWorld("bd");
const { api, signIn, call, teacherOne, teacherTwo } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

const START = monday(0);
const MONTH = START.slice(0, 7);
const group = (over: Record<string, unknown> = {}) => ({ student_ids: [], is_rest: true, goals: [goal()], ...over });
const board = async (who = teacherOne, permissions = WRITER) => call<IepPlanBoardResponse>("GET", `/api/iep/plan-board?month=${MONTH}`, await signIn(who, permissions));
const apply = async (body: Record<string, unknown>, who = teacherOne, permissions = WRITER) => call<IepPlanBoardApplied>("POST", "/api/iep/plan-board/goals", await signIn(who, permissions), body);

describe("the plan of a month for all the students of an SE teacher", () => {
  it("lists a row for each student of the teacher who has a plan that month, empty ones as fillable", async () => {
    await api.createPlan("ana", await signIn(teacherOne, WRITER), { period_start: START });

    const res = await board();

    expect(res.status).toBe(200);
    expect(res.body.data!.items).toHaveLength(1);
    expect(res.body.data!.items[0]).toMatchObject({ student: { full_name: "Ana" }, plan_status: "DRAFT", active_goal_count: 0, fillable: true, previous_goal_count: 0 });
  });

  it("shows the plan of a week of the month for each student, and writes goals for the week asked", async () => {
    const cookie = await signIn(teacherOne, WRITER);
    await api.createPlan("ana", cookie, { period_start: START });
    const first = (await board()).body.data!;

    expect(first.weeks[0]).toBe(START);
    expect(first.items[0]).toMatchObject({ week_status: "DRAFT", week_version: 0 });
    expect((await apply({ month: MONTH, week: START, groups: [group()] })).status).toBe(201);
    expect(await prismaClient.iepGoal.count({ where: { plan_id: first.items[0]!.plan_id, introduced_week: new Date(`${START}T00:00:00Z`) } })).toBe(1);
    const asked = await call<IepPlanBoardResponse>("GET", `/api/iep/plan-board?month=${MONTH}&week=${START}`, cookie);
    expect(asked.body.data!.week).toBe(START);
    expect((await call("GET", `/api/iep/plan-board?month=${MONTH}&week=soon`, cookie)).status).toBe(400);
  });

  it("lists a student of another teacher as not fillable, so Apply never reaches them silently", async () => {
    await api.createPlan("ana", await signIn(teacherOne, WRITER), { period_start: START });
    const asCoordinator = await board(world.coordinator, MANAGER);

    expect(asCoordinator.status).toBe(200);
    expect(asCoordinator.body.data!.items).toHaveLength(1);
    expect(asCoordinator.body.data!.items[0]!.fillable).toBe(false);
    expect((await board()).body.data!.items[0]!.fillable).toBe(true);
  });

  it("does not list the students of another teacher, and asks for a month", async () => {
    await api.createPlan("dee", await signIn(teacherTwo, WRITER), { period_start: START });

    expect((await board()).body.data!.items).toHaveLength(0);
    expect((await call("GET", "/api/iep/plan-board", await signIn(teacherOne, WRITER))).status).toBe(400);
  });

  it("writes the goals of the group of everyone not named into each plan of the teacher, owned by the SE teacher of the student", async () => {
    const cookie = await signIn(teacherTwo, WRITER);
    await api.createPlan("dee", cookie, { period_start: START });

    const res = await apply({ month: MONTH, groups: [group()] }, teacherTwo);

    expect(res.status).toBe(201);
    expect(res.body.data!.applied).toHaveLength(1);
    expect(res.body.data!.applied[0]).toMatchObject({ goal_count: 1 });
    const row = (await board(teacherTwo)).body.data!.items.find((item) => item.student.full_name === "Dee")!;
    expect(row).toMatchObject({ active_goal_count: 1, fillable: true });
    const design = await api.plan(row.plan_id, cookie);
    expect(design.body.data!.goals[0]!.current.owners.map((owner) => owner.person_id)).toEqual([teacherTwo.sub]);
  });

  it("keeps each group written together and lists it with its students and goals", async () => {
    const cookie = await signIn(teacherTwo, WRITER);
    await api.createPlan("dee", cookie, { period_start: START });
    await api.createPlan("bo", cookie, { period_start: START });
    await apply({ month: MONTH, groups: [group({ is_rest: false, student_ids: [world.id("bo")], goals: [goal({ goal_points: ["Own goal for Bo"] })] }), group()] }, teacherTwo);

    const groups = (await board(teacherTwo)).body.data!.groups;

    expect(groups).toHaveLength(2);
    const bo = groups.find((item) => !item.is_rest)!;
    expect(bo).toMatchObject({ editable: true, students: [{ full_name: "Bo" }], goals: [{ goal_text: "Own goal for Bo" }] });
    expect(bo.id).toEqual(expect.any(String));
    expect(groups.find((item) => item.is_rest)).toMatchObject({ students: [{ full_name: "Dee" }], goals: [{ goal_text: "Greets a classmate by name" }] });
  });

  it("lists the goals of a second group for a student who already follows those of the first", async () => {
    const cookie = await signIn(teacherTwo, WRITER);
    await api.createPlan("dee", cookie, { period_start: START });
    await api.createPlan("bo", cookie, { period_start: START });
    await apply({ month: MONTH, groups: [group()] }, teacherTwo);
    await apply({ month: MONTH, groups: [group({ is_rest: false, student_ids: [world.id("bo")], goals: [goal({ goal_points: ["Own goal for Bo"] })] })] }, teacherTwo);

    const groups = (await board(teacherTwo)).body.data!.groups;

    expect(groups).toHaveLength(2);
    expect(groups.find((item) => item.is_rest)!.students).toHaveLength(2);
    expect(groups.find((item) => !item.is_rest)).toMatchObject({ students: [{ full_name: "Bo" }], goals: [{ goal_text: "Own goal for Bo" }] });
    // A goal keeps one number for the student in every week: the goal written second is Goal 2.
    expect(groups.find((item) => !item.is_rest)!.goals[0]!.number).toBe(2);
    expect(groups.find((item) => item.is_rest)!.goals[0]!.number).toBe(1);
    const bo = (await board(teacherTwo)).body.data!.items.find((item) => item.student.full_name === "Bo")!;
    expect(bo.week_goals.map((item) => item.number).sort()).toEqual([1, 2]);
    // The next goal written for Bo is Goal 3, and for Dee, who follows only the first, Goal 2.
    expect(bo.next_goal_number).toBe(3);
    expect((await board(teacherTwo)).body.data!.items.find((item) => item.student.full_name === "Dee")!.next_goal_number).toBe(2);
  });

  it("gives a named student goals of their own and the rest the common ones", async () => {
    const cookie = await signIn(teacherTwo, WRITER);
    await api.createPlan("dee", cookie, { period_start: START });
    await api.createPlan("bo", cookie, { period_start: START });

    const res = await apply(
      { month: MONTH, groups: [group({ is_rest: false, student_ids: [world.id("bo")], goals: [goal({ goal_points: ["Own goal for Bo"] })] }), group()] },
      teacherTwo,
    );

    expect(res.body.data!.applied).toHaveLength(2);
    const items = (await board(teacherTwo)).body.data!.items;
    const bo = await api.plan(items.find((item) => item.student.full_name === "Bo")!.plan_id, cookie);
    const dee = await api.plan(items.find((item) => item.student.full_name === "Dee")!.plan_id, cookie);
    expect(bo.body.data!.goals[0]!.current.goal_points).toEqual(["Own goal for Bo"]);
    expect(dee.body.data!.goals[0]!.current.goal_points).toEqual(["Greets a classmate by name"]);
  });

  it("skips a ready plan, a student who is not the teacher's, and a student with no plan, and says why", async () => {
    await api.readyPlan("dee", teacherTwo, { period_start: START });

    const res = await apply({ month: MONTH, groups: [group({ is_rest: false, student_ids: [world.id("dee"), world.id("ana"), world.id("bo")] })] }, teacherTwo);

    expect(res.status).toBe(201);
    expect(res.body.data!.applied).toHaveLength(0);
    const reasons = Object.fromEntries(res.body.data!.skipped.map((row) => [row.student_id, row.reason]));
    expect(reasons[world.id("dee")]).toBe(IepPlanBoardSkip.PLAN_NOT_FILLABLE);
    expect(reasons[world.id("ana")]).toBe(IepPlanBoardSkip.NOT_YOUR_STUDENT);
    expect(reasons[world.id("bo")]).toBe(IepPlanBoardSkip.NO_PLAN);
  });

  it("adds the goals after those a draft plan already holds, and lists the plan as fillable", async () => {
    const cookie = await signIn(teacherTwo, WRITER);
    const made = await api.draftPlan("dee", teacherTwo, { period_start: START });

    const res = await apply({ month: MONTH, groups: [group({ goals: [goal({ goal_points: ["A second goal"] })] })] }, teacherTwo);

    expect(res.body.data!.applied).toEqual([expect.objectContaining({ plan_id: made.planId, goal_count: 1 })]);
    expect((await api.plan(made.planId, cookie)).body.data!.goals).toHaveLength(2);
    expect((await board(teacherTwo)).body.data!.items.find((item) => item.student.full_name === "Dee")).toMatchObject({ active_goal_count: 2, fillable: true });
  });

  it("does not repeat a goal the plan holds when the same request is sent again", async () => {
    await api.createPlan("dee", await signIn(teacherTwo, WRITER), { period_start: START });
    await apply({ month: MONTH, groups: [group()] }, teacherTwo);

    const again = await apply({ month: MONTH, groups: [group()] }, teacherTwo);

    expect(again.body.data!.applied).toHaveLength(0);
    expect(again.body.data!.skipped[0]!.reason).toBe(IepPlanBoardSkip.GOALS_PRESENT);
    expect(await prismaClient.iepGoal.count({ where: { plan: { student_id: world.id("dee") } } })).toBe(1);
  });

  it("refuses a student in two groups, two groups for everyone not named, a group with no students, and body with owners or a short goal", async () => {
    const bad = async (body: Record<string, unknown>) => (await apply(body, teacherTwo)).status;
    const dee = world.id("dee");

    expect(await bad({ month: MONTH, groups: [group({ is_rest: false, student_ids: [dee] }), group({ is_rest: false, student_ids: [dee] })] })).toBe(400);
    expect(await bad({ month: MONTH, groups: [group(), group()] })).toBe(400);
    expect(await bad({ month: MONTH, groups: [group({ is_rest: false })] })).toBe(400);
    expect(await bad({ month: MONTH, groups: [group({ goals: [goal({ owner_person_ids: [teacherOne.sub] })] })] })).toBe(400);
    expect(await bad({ month: MONTH, groups: [group({ goals: [goal({ short_goal_id: dee })] })] })).toBe(400);
    expect(await bad({ month: "2026-13", groups: [group()] })).toBe(400);
  });

  it("is for the SE teacher: a reader and a coordinator cannot write it", async () => {
    expect((await apply({ month: MONTH, groups: [group()] }, world.noIep, READER)).status).toBe(403);
    const asManager = await apply({ month: MONTH, groups: [group()] }, world.coordinator, MANAGER);
    expect(asManager.status).toBe(403);
  });
});

describe("the edit of a group of goals", () => {
  const edit = async (id: string, body: Record<string, unknown>, who = teacherTwo) => call<IepPlanBoardResponse>("PUT", `/api/iep/plan-board/groups/${id}`, await signIn(who, WRITER), { month: MONTH, ...body });
  const setup = async () => {
    const cookie = await signIn(teacherTwo, WRITER);
    await api.createPlan("dee", cookie, { period_start: START });
    await api.createPlan("bo", cookie, { period_start: START });
    await apply({ month: MONTH, groups: [group({ is_rest: false, student_ids: [world.id("bo")], goals: [goal({ goal_points: ["Own goal for Bo"] })] }), group()] }, teacherTwo);
    const groups = (await board(teacherTwo)).body.data!.groups;
    return { bo: groups.find((item) => !item.is_rest)!, rest: groups.find((item) => item.is_rest)! };
  };

  it("changes the words and adds a goal for every student of the group at once", async () => {
    const { rest } = await setup();

    const res = await edit(rest.id!, { goals: [goal({ goal_points: ["New words"] }), goal({ goal_points: ["A second goal"] })] });

    expect(res.status).toBe(200);
    expect(res.body.data!.groups.find((item) => item.is_rest)!.goals.map((item) => item.goal_text)).toEqual(["New words", "A second goal"]);
    expect(res.body.data!.groups.find((item) => !item.is_rest)!.goals).toHaveLength(1);
  });

  it("lets a student go from the group of everyone, who then keeps only the goals of a named group", async () => {
    const cookie = await signIn(teacherTwo, WRITER);
    await api.createPlan("dee", cookie, { period_start: START });
    await api.createPlan("bo", cookie, { period_start: START });
    await apply({ month: MONTH, groups: [group()] }, teacherTwo);
    const rest = (await board(teacherTwo)).body.data!.groups.find((item) => item.is_rest)!;
    expect(rest.students).toHaveLength(2);

    const res = await edit(rest.id!, { student_ids: [world.id("dee")], goals: [goal()] });

    expect(res.status).toBe(200);
    expect(res.body.data!.groups.find((item) => item.is_rest)!.students.map((student) => student.full_name)).toEqual(["Dee"]);
    await apply({ month: MONTH, groups: [group({ is_rest: false, student_ids: [world.id("bo")], goals: [goal({ goal_points: ["Own goal for Bo"] })] })] }, teacherTwo);
    const groups = (await board(teacherTwo)).body.data!.groups;
    expect(groups.find((item) => !item.is_rest)!.students.map((student) => student.full_name)).toEqual(["Bo"]);
    expect(groups.find((item) => item.is_rest)!.students).toHaveLength(1);
  });

  it("lets a student go and takes them in again", async () => {
    const cookie = await signIn(teacherTwo, WRITER);
    await api.createPlan("dee", cookie, { period_start: START });
    await api.createPlan("bo", cookie, { period_start: START });
    await apply({ month: MONTH, groups: [group({ is_rest: false, student_ids: [world.id("dee"), world.id("bo")] })] }, teacherTwo);
    const both = (await board(teacherTwo)).body.data!.groups[0]!;
    const count = async () => (await board(teacherTwo)).body.data!.items.map((item) => item.active_goal_count);

    expect((await edit(both.id!, { student_ids: [world.id("bo")], goals: [goal()] })).status).toBe(200);
    expect(await count()).toEqual([1, 0]);
    expect((await edit(both.id!, { student_ids: [world.id("bo"), world.id("dee")], goals: [goal()] })).status).toBe(200);
    expect(await count()).toEqual([1, 1]);
  });

  it("takes in a student who already follows the goals of another group of the week", async () => {
    const { bo } = await setup();

    const res = await edit(bo.id!, { student_ids: [world.id("bo"), world.id("dee")], goals: [goal({ goal_points: ["Own goal for Bo"] })] });

    expect(res.status).toBe(200);
    expect(res.body.data!.items.map((item) => item.active_goal_count)).toEqual([1, 2]);
    expect(res.body.data!.groups.find((item) => !item.is_rest)!.students).toHaveLength(2);
  });

  it("refuses the whole edit while a plan of the group is in review, and for another teacher or an unknown group", async () => {
    const { rest } = await setup();
    const plan = (await board(teacherTwo)).body.data!.items.find((item) => item.student.full_name === "Dee")!;
    await prismaClient.iepWeekPlan.create({ data: { plan_id: plan.plan_id, week_starting: new Date(`${START}T00:00:00Z`), status: "IN_REVIEW" } });

    const locked = await edit(rest.id!, { goals: [goal({ goal_points: ["Changed"] })] });
    const other = await edit(rest.id!, { goals: [goal()] }, teacherOne);
    const unknown = await edit("00000000-0000-4000-8000-000000000000", { goals: [goal()] });

    expect(locked.status).toBe(409);
    expect((await board(teacherTwo)).body.data!.groups.find((item) => item.is_rest)!.goals[0]!.goal_text).not.toBe("Changed");
    expect(other.status).toBe(403);
    expect(unknown.status).toBe(404);
  });
});

describe("the overview of all the students", () => {
  const overview = async (query = "", who = teacherTwo, permissions = WRITER) => call<IepOverviewResponse>("GET", `/api/iep/overview${query}`, await signIn(who, permissions));

  it("counts the students and goals of the teacher and not those of another", async () => {
    await api.draftPlan("ana", teacherOne, { period_start: START });
    await api.draftPlan("dee", teacherTwo, { period_start: START });

    const res = await overview(`?month=${MONTH}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ students: 1, goals: { active: 1, achieved: 0 } });
    expect(res.body.data!.distribution.map((row) => row.score)).toEqual([1, 2, 3, 4, 5]);
  });

  it("names a student whose plan is still a draft this month, and nobody when there is no plan", async () => {
    expect((await overview(`?month=${MONTH}`)).body.data!.attention).toEqual([]);
    await api.draftPlan("dee", teacherTwo, { period_start: START });

    const res = await overview(`?month=${MONTH}`);

    expect(res.body.data!.attention.map((row) => row.student.full_name)).toEqual(["Dee"]);
    expect(res.body.data!.attention[0]!.reasons).toContain(IepOverviewReason.PLAN_NOT_READY);
  });

  it("refuses a month and a semester together, and a bad month, and answers a reader", async () => {
    expect((await overview(`?month=${MONTH}&semester_id=${world.id("dee")}`)).status).toBe(400);
    expect((await overview("?month=2026-99")).status).toBe(400);
    expect((await overview("", world.noIep, [...READER])).status).toBe(200);
  });
});

describe("the reports of a period of all the students", () => {
  it("lists the reports that start on a day, whatever their status, with how far each narrative has come", async () => {
    const made = await api.readyPlan("dee", teacherTwo, { period_start: START });
    expect(made.planId).toBeTruthy();
    const report = await prismaClient.iepReport.create({
      data: { student_id: world.id("dee"), plan_id: made.planId, report_type: "WEEKLY", period_start: new Date(`${START}T00:00:00Z`), period_end: new Date(`${START}T00:00:00Z`) },
    });
    await prismaClient.iepReportVersion.create({ data: { report_id: report.id, version_number: 1, snapshot: {}, coverage_hash: "x", generated_by_id: (await prismaClient.user.findFirstOrThrow({ select: { id: true } })).id } });

    const res = await call<IepReportQueueResponse>("GET", `/api/iep/report-queue?period_start=${START}&report_type=WEEKLY`, await signIn(teacherTwo, WRITER));

    expect(res.status).toBe(200);
    expect(res.body.data!.items).toHaveLength(1);
    expect(res.body.data!.items[0]).toMatchObject({ status: "GENERATED", narrative: { status: null, done: 0, total: 0 } });
    expect((await call("GET", "/api/iep/report-queue?period_start=soon", await signIn(teacherTwo, WRITER))).status).toBe(400);
  });

  it("lists the periods of one kind that the students of the person have a report for, newest first", async () => {
    const made = await api.readyPlan("dee", teacherTwo, { period_start: START });
    for (const day of [START, monday(1)]) {
      await prismaClient.iepReport.create({ data: { student_id: world.id("dee"), plan_id: made.planId, report_type: "WEEKLY", period_start: new Date(`${day}T00:00:00Z`), period_end: new Date(`${day}T00:00:00Z`) } });
    }
    const cookie = await signIn(teacherTwo, WRITER);

    const res = await call<{ items: { period_start: string }[] }>("GET", "/api/iep/report-queue/periods?report_type=WEEKLY", cookie);

    expect(res.status).toBe(200);
    expect(res.body.data!.items.map((row) => row.period_start)).toEqual([monday(1), START]);
    expect((await call<{ items: unknown[] }>("GET", "/api/iep/report-queue/periods?report_type=MONTHLY", cookie)).body.data!.items).toEqual([]);
    expect((await call("GET", "/api/iep/report-queue/periods", cookie)).status).toBe(400);
  });
});
