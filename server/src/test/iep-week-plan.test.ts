import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { seedPhoto } from "./test-utils";
import { IepErrorMessage, IepPlanStatus, IepWeekDecision } from "../constants/iep";
import { IepEvidenceStatus, IepWeekPlanStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { IepWeekPlanListResponse } from "../model/iep-week-plan-model";
import { addDays, parseIsoDate } from "../utils/date";
import { goal, iepWorld, MANAGER, monday, WRITER } from "./iep-world";

const world = iepWorld("iepwp");
const { api, signIn, call } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

const WEEK_ONE = monday(0);
const WEEK_TWO = addDays(monday(0), 7);

// A plan of two weeks for ana, made by hand: the system prepares plans by month.
async function twoWeekPlan() {
  await api.createPlan("ana", await signIn(world.teacherOne, WRITER), { period_start: WEEK_ONE });
  const plan = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana"), period_start: parseIsoDate(WEEK_ONE) } });
  await prismaClient.iepPlan.update({ where: { id: plan.id }, data: { weeks: 2, period_end: parseIsoDate(addDays(WEEK_ONE, 13)) } });
  return plan.id;
}

const weeks = (planId: string, cookie: string) => call<IepWeekPlanListResponse>("GET", `/api/iep/plans/${planId}/week-plans`, cookie);
const submit = (planId: string, week: string, cookie: string) => call<IepWeekPlanListResponse>("POST", `/api/iep/plans/${planId}/week-plans/${week}/submit`, cookie);
const decide = (planId: string, week: string, cookie: string, decision: IepWeekDecision, version: number, items: unknown[] = []) => call<IepWeekPlanListResponse>("POST", `/api/iep/plans/${planId}/week-plans/${week}/decision`, cookie, { decision, expected_version: version, items });
const statusOf = (list: IepWeekPlanListResponse, week: string) => list.weeks.find((entry) => entry.week_starting === week)!;

describe("the plan of a week", () => {
  it("is written for the week it is added in, and a week sees only the goals written up to it", async () => {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);

    expect((await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }))).status).toBe(201);
    expect((await api.addGoal(planId, teacher, goal({ week_starting: WEEK_TWO }))).status).toBe(201);

    const list = (await weeks(planId, teacher)).body.data!;
    expect(statusOf(list, WEEK_ONE)).toMatchObject({ status: IepWeekPlanStatus.DRAFT, goal_count: 1 });
    expect(statusOf(list, WEEK_TWO)).toMatchObject({ status: IepWeekPlanStatus.DRAFT, goal_count: 2 });
    const goals = await prismaClient.iepGoal.findMany({ where: { plan_id: planId }, orderBy: { created_at: "asc" }, select: { introduced_week: true, versions: { select: { week_starting: true } } } });
    expect(goals.map((row) => row.introduced_week?.toISOString().slice(0, 10))).toEqual([WEEK_ONE, WEEK_TWO]);
    expect(goals[1]!.versions[0]!.week_starting?.toISOString().slice(0, 10)).toBe(WEEK_TWO);
    expect((await api.addGoal(planId, teacher, goal({ week_starting: addDays(WEEK_ONE, 30) }))).status).toBe(400);
  });

  it("scores a week on the goals written up to it, and not on those of a later week", async () => {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }));
    await api.addGoal(planId, teacher, goal({ week_starting: WEEK_TWO }));
    const goalsOf = async (week: string) => (await call<{ goals: unknown[] }>("GET", `/api/iep/plans/${planId}/evidence?week_starting=${week}`, teacher)).body.data!.goals.length;

    expect(await goalsOf(WEEK_ONE)).toBe(1);
    expect(await goalsOf(WEEK_TWO)).toBe(2);
  });

  it("is sent by the SE teacher and approved by the coordinator, and only then can the week be scored", async () => {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    const manager = await signIn(world.coordinator, MANAGER);
    const added = (await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }))).body.data!;
    const save = () => call("PUT", `/api/iep/plans/${planId}/evidence`, teacher, { week_starting: WEEK_ONE, expected_version: 0, strengths: "", challenges: "", home_school_points: [], entries: [{ goal_id: added.goals[0]!.id, expected_goal_lifecycle_version: 1, score: 3, strategy_support: "x", response_outcome: "y", achievement_confirmed: false }] });

    expect(await save()).toMatchObject({ status: 409, body: { errors: IepErrorMessage.EVIDENCE_NEEDS_APPROVED_WEEK } });
    expect((await decide(planId, WEEK_ONE, manager, IepWeekDecision.APPROVE, 1)).status).toBe(409);

    const sent = (await submit(planId, WEEK_ONE, teacher)).body.data!;
    expect(statusOf(sent, WEEK_ONE)).toMatchObject({ status: IepWeekPlanStatus.IN_REVIEW });
    expect((await decide(planId, WEEK_ONE, teacher, IepWeekDecision.APPROVE, statusOf(sent, WEEK_ONE).version)).status).toBe(403);
    expect((await decide(planId, WEEK_ONE, manager, IepWeekDecision.APPROVE, 99)).status).toBe(409);
    const approved = (await decide(planId, WEEK_ONE, manager, IepWeekDecision.APPROVE, statusOf(sent, WEEK_ONE).version)).body.data!;

    expect(statusOf(approved, WEEK_ONE)).toMatchObject({ status: IepWeekPlanStatus.APPROVED });
    expect((await save()).status).toBe(200);
    expect((await api.plan(planId, teacher)).body.data!.plan_status).toBe(IepPlanStatus.READY);
  });

  it("locks the goals of an approved week, and a week sent back can be written and sent again", async () => {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    const manager = await signIn(world.coordinator, MANAGER);
    await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }));
    const sent = (await submit(planId, WEEK_ONE, teacher)).body.data!;
    expect(await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }))).toMatchObject({ status: 409, body: { errors: IepErrorMessage.WEEK_PLAN_NOT_OPEN } });

    const version = statusOf(sent, WEEK_ONE).version;
    const goalId = (await prismaClient.iepGoal.findFirstOrThrow({ where: { plan_id: planId } })).id;
    expect((await decide(planId, WEEK_ONE, manager, IepWeekDecision.REQUEST_REVISION, version)).body.errors).toBe(IepErrorMessage.REVISION_NEEDS_ITEMS);
    expect((await decide(planId, WEEK_ONE, manager, IepWeekDecision.APPROVE, version, [{ goal_id: goalId, field: "BOTH", text: "x" }])).body.errors).toBe(IepErrorMessage.REVISION_ONLY_ON_REQUEST);
    expect((await decide(planId, WEEK_ONE, manager, IepWeekDecision.REQUEST_REVISION, version, [{ goal_id: world.id("ana"), field: "GOAL", text: "x" }])).body.errors).toBe(IepErrorMessage.REVISION_GOAL_UNKNOWN);
    const back = (await decide(planId, WEEK_ONE, manager, IepWeekDecision.REQUEST_REVISION, version, [{ goal_id: goalId, field: "STRATEGY", text: "Make the strategy concrete" }])).body.data!;
    expect(await prismaClient.iepPlanNote.findMany({ where: { plan_id: planId }, select: { goal_id: true, field: true, text: true, resolved_at: true } })).toEqual([{ goal_id: goalId, field: "STRATEGY", text: "Make the strategy concrete", resolved_at: null }]);
    expect((await submit(planId, WEEK_ONE, teacher)).body.errors).toBe(IepErrorMessage.WEEK_PLAN_OPEN_NOTES);
    await prismaClient.iepPlanNote.updateMany({ where: { plan_id: planId }, data: { resolved_at: new Date(), resolved_by_id: (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } })).id } });
    expect(statusOf(back, WEEK_ONE).status).toBe(IepWeekPlanStatus.REVISION_REQUESTED);
    expect((await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }))).status).toBe(201);
    expect((await submit(planId, WEEK_ONE, teacher)).status).toBe(200);
    expect((await submit(planId, WEEK_ONE, teacher)).status).toBe(409);
  });

  it("needs a goal with a teacher, and the scores of the week before, to be sent", async () => {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    const manager = await signIn(world.coordinator, MANAGER);

    expect((await submit(planId, WEEK_ONE, teacher)).body.errors).toBe(IepErrorMessage.WEEK_PLAN_NEEDS_GOAL);
    await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }));
    expect((await submit(planId, WEEK_ONE, manager)).status).toBe(403);
    expect((await submit(planId, addDays(WEEK_ONE, 3), teacher)).status).toBe(400);

    expect(await submit(planId, WEEK_TWO, teacher)).toMatchObject({ status: 409, body: { errors: IepErrorMessage.WEEK_PLAN_NEEDS_PREVIOUS_WEEK } });
    const asked = (week: string) => call<{ items: { plan_id: string; needs_previous_week: string | null }[] }>("GET", `/api/iep/plan-board?month=${WEEK_TWO.slice(0, 7)}&week=${week}`, teacher);
    expect((await asked(WEEK_TWO)).body.data!.items.find((row) => row.plan_id === planId)?.needs_previous_week).toBe(WEEK_ONE);
    expect((await asked(WEEK_ONE)).body.data!.items.find((row) => row.plan_id === planId)?.needs_previous_week).toBeNull();
    const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } });
    await prismaClient.iepWeeklyEvidence.create({ data: { student_id: world.id("ana"), plan_id: planId, week_starting: parseIsoDate(WEEK_ONE), author_id: user.id, status: IepEvidenceStatus.SUBMITTED } });
    expect((await submit(planId, WEEK_TWO, teacher)).status).toBe(200);
  });

  it("takes the goal of an approved week away only after the coordinator sends that week back", async () => {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    const manager = await signIn(world.coordinator, MANAGER);
    const added = (await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }))).body.data!;
    const sent = statusOf((await submit(planId, WEEK_ONE, teacher)).body.data!, WEEK_ONE);
    await decide(planId, WEEK_ONE, manager, IepWeekDecision.APPROVE, sent.version);

    expect((await api.deleteGoal(added.goals[0]!.id, teacher, added.goals[0]!.lifecycle_version)).status).toBe(403);
  });

  it("is approved for every week at once by the old Mark Ready, and put back by Draft", async () => {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    const manager = await signIn(world.coordinator, MANAGER);
    const added = (await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }))).body.data!;

    const ready = await api.readiness(planId, manager, { expected_version: added.version, readiness: "READY" });
    const all = (await weeks(planId, teacher)).body.data!;
    expect(all.weeks.map((entry) => entry.status)).toEqual([IepWeekPlanStatus.APPROVED, IepWeekPlanStatus.APPROVED]);
    await api.readiness(planId, manager, { expected_version: ready.body.data!.version, readiness: "DRAFT" });
    expect((await weeks(planId, teacher)).body.data!.weeks.map((entry) => entry.status)).toEqual([IepWeekPlanStatus.DRAFT, IepWeekPlanStatus.DRAFT]);
  });
});

describe("scores for many goals at once", () => {
  const put = (cookie: string, body: Record<string, unknown>) => call<{ scored: number }>("PUT", "/api/iep/week-scores", cookie, body);

  async function approvedWeek() {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    const manager = await signIn(world.coordinator, MANAGER);
    const added = (await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }))).body.data!;
    const sent = statusOf((await submit(planId, WEEK_ONE, teacher)).body.data!, WEEK_ONE);
    await decide(planId, WEEK_ONE, manager, IepWeekDecision.APPROVE, sent.version);
    return { planId, teacher, goalId: added.goals[0]!.id };
  }

  it("writes a score in the draft of the week, and a new score replaces it", async () => {
    const { planId, teacher, goalId } = await approvedWeek();

    expect((await put(teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: goalId, score: 2 }] })).body.data).toEqual({ scored: 1 });
    expect((await put(teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: goalId, score: 4 }] })).status).toBe(200);

    const entries = await prismaClient.iepEvidenceEntry.findMany({ where: { goal_id: goalId } });
    expect(entries.map((entry) => entry.score)).toEqual([4]);
    expect((await prismaClient.iepWeeklyEvidence.findFirstOrThrow({ where: { plan_id: planId } })).status).toBe(IepEvidenceStatus.DRAFT);
  });

  it("marks a goal achieved with a score of 4 or more, refuses it below 4, and clears the mark when the score falls", async () => {
    const { teacher, goalId } = await approvedWeek();

    expect((await put(teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: goalId, score: 3, achieved: true }] })).status).toBe(400);
    expect((await put(teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: goalId, score: 4, achieved: true }] })).status).toBe(200);
    expect((await prismaClient.iepEvidenceEntry.findFirstOrThrow({ where: { goal_id: goalId } })).achievement_confirmed).toBe(true);
    expect((await call<{ groups: { items: { achieved: boolean }[] }[] }>("GET", `/api/iep/week-scores?week_starting=${WEEK_ONE}`, teacher)).body.data!.groups[0]!.items[0]!.achieved).toBe(true);

    expect((await put(teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: goalId, score: 3 }] })).status).toBe(200);
    expect((await prismaClient.iepEvidenceEntry.findFirstOrThrow({ where: { goal_id: goalId } })).achievement_confirmed).toBe(false);
  });

  // An earlier week of the goal with a score, sent or still a draft.
  async function earlierScore(goalId: string, score: number, status: IepEvidenceStatus) {
    const goalRow = await prismaClient.iepGoal.findUniqueOrThrow({ where: { id: goalId }, select: { plan_id: true, lifecycle_version: true, plan: { select: { student_id: true } }, versions: { orderBy: { version: "desc" }, take: 1, select: { id: true } } } });
    const author = await prismaClient.user.findFirstOrThrow({ select: { id: true } });
    const evidence = await prismaClient.iepWeeklyEvidence.create({ data: { student_id: goalRow.plan.student_id, plan_id: goalRow.plan_id, week_starting: new Date("2000-01-03T00:00:00Z"), author_id: author.id, status }, select: { id: true } });
    await prismaClient.iepEvidenceEntry.create({ data: { evidence_id: evidence.id, goal_id: goalId, goal_version_id: goalRow.versions[0]!.id, goal_lifecycle_version: goalRow.lifecycle_version, score, strategy_support: "x", response_outcome: "", author_id: author.id } });
  }

  it("does not let a score fall below the one of the last week sent, and does not count a week still a draft", async () => {
    const { teacher, goalId } = await approvedWeek();
    const board = async () => (await call<{ groups: { items: { previous_score: number | null }[] }[] }>("GET", `/api/iep/week-scores?week_starting=${WEEK_ONE}`, teacher)).body.data!.groups[0]!.items[0]!;
    await earlierScore(goalId, 4, IepEvidenceStatus.DRAFT);
    expect((await board()).previous_score).toBeNull();
    expect((await put(teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: goalId, score: 1 }] })).status).toBe(200);

    await prismaClient.iepWeeklyEvidence.updateMany({ where: { week_starting: new Date("2000-01-03T00:00:00Z") }, data: { status: IepEvidenceStatus.SUBMITTED } });
    expect((await board()).previous_score).toBe(4);
    expect(await put(teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: goalId, score: 3 }] })).toMatchObject({ status: 400, body: { errors: IepErrorMessage.SCORE_BELOW_PREVIOUS } });
    expect((await put(teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: goalId, score: 4 }] })).status).toBe(200);
    expect((await put(teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: goalId, score: 5 }] })).status).toBe(200);
  });

  it("refuses a week that is not approved, a goal that is not the teacher's, and a score out of range", async () => {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    const added = (await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }))).body.data!;
    const goalId = added.goals[0]!.id;

    expect(await put(teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: goalId, score: 3 }] })).toMatchObject({ status: 409, body: { errors: IepErrorMessage.EVIDENCE_NEEDS_APPROVED_WEEK } });
    expect((await put(teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: goalId, score: 6 }] })).status).toBe(400);
    expect((await put(await signIn(world.teacherTwo, WRITER), { week_starting: WEEK_ONE, scores: [{ goal_id: goalId, score: 3 }] })).status).toBe(403);
  });
});

describe("the goals to score", () => {
  it("gathers the goals of an approved week by their words, with the score written so far", async () => {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    const manager = await signIn(world.coordinator, MANAGER);
    const board = () => call<{ groups: { items: { score: number | null }[] }[] }>("GET", `/api/iep/week-scores?week_starting=${WEEK_ONE}`, teacher);
    const added = (await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }))).body.data!;

    expect((await board()).body.data!.groups).toEqual([]);
    const sent = statusOf((await submit(planId, WEEK_ONE, teacher)).body.data!, WEEK_ONE);
    await decide(planId, WEEK_ONE, manager, IepWeekDecision.APPROVE, sent.version);
    await call("PUT", "/api/iep/week-scores", teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: added.goals[0]!.id, score: 5 }] });

    const groups = (await board()).body.data!.groups;
    expect(groups).toHaveLength(1);
    expect(groups[0]!.items.map((item) => item.score)).toEqual([5]);
  });
});

describe("the words about the week for a group", () => {
  const putNarrative = (cookie: string, body: Record<string, unknown>) => call<{ version: number; students: { id: string }[] }>("PUT", "/api/iep/week-narrative", cookie, body);
  const group = (over: Record<string, unknown> = {}) => ({ key: "rest", is_rest: true, student_ids: [], response_outcome: "#N greeted two classmates", strengths: "#N stayed calm", challenges: "", special_note: null, home_school_points: ["Practice with #N"], ...over });

  async function scoredWeek() {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    const manager = await signIn(world.coordinator, MANAGER);
    const added = (await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }))).body.data!;
    const sent = statusOf((await submit(planId, WEEK_ONE, teacher)).body.data!, WEEK_ONE);
    await decide(planId, WEEK_ONE, manager, IepWeekDecision.APPROVE, sent.version);
    await call("PUT", "/api/iep/week-scores", teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: added.goals[0]!.id, score: 3 }] });
    return { planId, teacher, goalId: added.goals[0]!.id };
  }

  it("puts the nickname for #N into the evidence and the outcome of each student", async () => {
    const { planId, teacher, goalId } = await scoredWeek();
    await prismaClient.student.update({ where: { id: world.id("ana") }, data: { nick_name: "Ani" } });

    const saved = await putNarrative(teacher, { week_starting: WEEK_ONE, expected_version: 0, groups: [group()] });

    expect(saved.status).toBe(200);
    expect(saved.body.data!.version).toBe(1);
    const evidence = await prismaClient.iepWeeklyEvidence.findFirstOrThrow({ where: { plan_id: planId } });
    expect(evidence).toMatchObject({ strengths: "Ani stayed calm", home_school_points: ["Practice with Ani"] });
    expect((await prismaClient.iepEvidenceEntry.findFirstOrThrow({ where: { goal_id: goalId } })).response_outcome).toBe("Ani greeted two classmates");
  });

  it("puts the words about the student into the texts, and leaves a word with nothing to say", async () => {
    const { planId, teacher } = await scoredWeek();
    const full = (await prismaClient.student.findUniqueOrThrow({ where: { id: world.id("ana") }, select: { full_name: true } })).full_name;

    await putNarrative(teacher, { week_starting: WEEK_ONE, expected_version: 0, groups: [group({ strengths: "{student_name} and #N stayed calm in {period}", challenges: "{nonsense} stays" })] });

    const evidence = await prismaClient.iepWeeklyEvidence.findFirstOrThrow({ where: { plan_id: planId } });
    expect(evidence.strengths).toMatch(new RegExp(`^${full} and .+ stayed calm in [A-Z][a-z]+ \\d{4}$`));
    expect(evidence.challenges).toBe("{nonsense} stays");
  });

  it("puts the words about the student into the outcome of each student too", async () => {
    const { teacher, goalId } = await scoredWeek();
    const full = (await prismaClient.student.findUniqueOrThrow({ where: { id: world.id("ana") }, select: { full_name: true } })).full_name;

    await putNarrative(teacher, { week_starting: WEEK_ONE, expected_version: 0, groups: [group({ response_outcome: "{student_name} greeted a classmate in {period}, {nonsense}" })] });

    expect((await prismaClient.iepEvidenceEntry.findFirstOrThrow({ where: { goal_id: goalId } })).response_outcome).toMatch(new RegExp(`^${full} greeted a classmate in [A-Z][a-z]+ \\d{4}, \\{nonsense\\}$`));
  });

  it("refuses a stale version, a student twice, and a student with no approved plan", async () => {
    const { teacher } = await scoredWeek();
    await putNarrative(teacher, { week_starting: WEEK_ONE, expected_version: 0, groups: [group()] });

    expect((await putNarrative(teacher, { week_starting: WEEK_ONE, expected_version: 0, groups: [group()] })).status).toBe(409);
    const ana = world.id("ana");
    expect((await putNarrative(teacher, { week_starting: WEEK_ONE, expected_version: 1, groups: [group({ is_rest: false, student_ids: [ana] }), group({ key: "b", is_rest: false, student_ids: [ana] })] })).status).toBe(400);
    expect((await putNarrative(teacher, { week_starting: WEEK_ONE, expected_version: 1, groups: [group({ is_rest: false, student_ids: [world.id("cy")] })] })).status).toBe(400);
  });
});

describe("sending the week for review", () => {
  it("sends every student whose goals are scored and written about, and passes over the rest", async () => {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    const manager = await signIn(world.coordinator, MANAGER);
    const added = (await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }))).body.data!;
    const sent = statusOf((await submit(planId, WEEK_ONE, teacher)).body.data!, WEEK_ONE);
    await decide(planId, WEEK_ONE, manager, IepWeekDecision.APPROVE, sent.version);
    const status = () => call<{ items: { ready: boolean; scored: number; submitted: boolean }[] }>("GET", `/api/iep/week-submit?week_starting=${WEEK_ONE}`, teacher);
    const send = () => call<{ submitted: string[]; skipped: { reason: string }[] }>("POST", "/api/iep/week-submit", teacher, { week_starting: WEEK_ONE });

    expect((await status()).body.data!.items[0]).toMatchObject({ ready: false, scored: 0 });
    expect((await send()).body.data).toMatchObject({ submitted: [], skipped: [{ reason: "NOT_READY" }] });

    await call("PUT", "/api/iep/week-scores", teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: added.goals[0]!.id, score: 3 }] });
    await call("PUT", "/api/iep/week-narrative", teacher, { week_starting: WEEK_ONE, expected_version: 0, groups: [{ key: "rest", is_rest: true, student_ids: [], response_outcome: "#N greeted a classmate", strengths: "Calm", challenges: "Noise", special_note: null, home_school_points: ["Practice"] }] });
    const narrative = await call<{ subjects: string[] }>("GET", `/api/iep/week-narrative?week_starting=${WEEK_ONE}`, teacher);
    expect(Array.isArray(narrative.body.data!.subjects)).toBe(true);
    expect((await status()).body.data!.items[0]).toMatchObject({ ready: false, scored: 1, documents: 0 });
    await seedPhoto(planId, WEEK_ONE);
    expect((await status()).body.data!.items[0]).toMatchObject({ ready: true, scored: 1, documents: 1 });

    expect((await send()).body.data!.submitted).toHaveLength(1);
    expect((await status()).body.data!.items[0]).toMatchObject({ submitted: true, ready: false });
    expect((await send()).body.data!.skipped[0]!.reason).toBe("ALREADY_SUBMITTED");
  });
});

describe("the review of the week by the coordinator", () => {
  type Review = { items: { student: { id: string }; review_status: string | null; submitted: boolean }[] };
  const sentWeek = async () => {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    const manager = await signIn(world.coordinator, MANAGER);
    const added = (await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }))).body.data!;
    const sent = statusOf((await submit(planId, WEEK_ONE, teacher)).body.data!, WEEK_ONE);
    await decide(planId, WEEK_ONE, manager, IepWeekDecision.APPROVE, sent.version);
    await call("PUT", "/api/iep/week-scores", teacher, { week_starting: WEEK_ONE, scores: [{ goal_id: added.goals[0]!.id, score: 3 }] });
    await call("PUT", "/api/iep/week-narrative", teacher, { week_starting: WEEK_ONE, expected_version: 0, groups: [{ key: "rest", is_rest: true, student_ids: [], response_outcome: "#N greeted a classmate", strengths: "Calm", challenges: "Noise", special_note: null, home_school_points: ["Practice"] }] });
    await seedPhoto(planId, WEEK_ONE);
    await call("POST", "/api/iep/week-submit", teacher, { week_starting: WEEK_ONE });
    const review = () => call<Review>("GET", `/api/iep/week-review?week_starting=${WEEK_ONE}`, manager);
    const decideReview = (body: Record<string, unknown>, cookie = manager) => call<{ done: string[]; skipped: { student_id: string; reason: string }[] }>("POST", "/api/iep/week-review/decision", cookie, { week_starting: WEEK_ONE, ...body });
    return { planId, teacher, manager, review, decideReview, student: world.id("ana") };
  };

  it("puts the week sent in review, which the coordinator sees and approves", async () => {
    const { review, decideReview, student } = await sentWeek();

    expect((await review()).body.data!.items.find((row) => row.student.id === student)).toMatchObject({ review_status: "IN_REVIEW", submitted: true });
    const res = await decideReview({ student_ids: [student], decision: "APPROVE" });

    expect(res.body.data).toMatchObject({ done: [student], skipped: [] });
    expect((await review()).body.data!.items.find((row) => row.student.id === student)!.review_status).toBe("APPROVED");
    expect((await decideReview({ student_ids: [student], decision: "APPROVE" })).body.data!.skipped).toEqual([{ student_id: student, reason: "NOT_IN_REVIEW" }]);
  });

  it("sends the week back with the reason, so the teacher can write it again", async () => {
    const { review, decideReview, student, teacher } = await sentWeek();

    expect((await decideReview({ student_ids: [student], decision: "REVISE" })).status).toBe(400);
    const res = await decideReview({ student_ids: [student], decision: "REVISE", note: "Add the photo" });

    expect(res.body.data!.done).toEqual([student]);
    const row = (await review()).body.data!.items.find((item) => item.student.id === student)!;
    expect(row).toMatchObject({ review_status: "REVISION_REQUESTED", submitted: false });
    expect((await call<{ items: { review_note: string | null }[] }>("GET", `/api/iep/week-submit?week_starting=${WEEK_ONE}`, teacher)).body.data!.items[0]!.review_note).toBe("Add the photo");
  });

  it("is for the coordinator only", async () => {
    const { teacher, decideReview, student } = await sentWeek();

    expect((await call("GET", `/api/iep/week-review?week_starting=${WEEK_ONE}`, teacher)).status).toBe(403);
    expect((await decideReview({ student_ids: [student], decision: "APPROVE" }, teacher)).status).toBe(403);
  });
});

describe("all the plans of a week at once", () => {
  const all = (path: "submit" | "approve", cookie: string) => call<{ done: string[]; skipped: { message: string }[] }>("POST", `/api/iep/week-plans/${path}`, cookie, { week_starting: WEEK_ONE });

  it("sends every plan that can be sent, names those that cannot, and the coordinator approves them all", async () => {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    const manager = await signIn(world.coordinator, MANAGER);

    const empty = (await all("submit", teacher)).body.data!;
    expect(empty).toMatchObject({ done: [], skipped: [{ message: IepErrorMessage.WEEK_PLAN_NEEDS_GOAL }] });
    await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }));
    expect((await all("submit", manager)).status).toBe(403);
    expect((await all("approve", teacher)).status).toBe(403);

    expect((await all("submit", teacher)).body.data!.done).toEqual([world.id("ana")]);
    expect((await all("submit", teacher)).body.data).toEqual({ done: [], skipped: [] });
    expect((await all("approve", manager)).body.data!.done).toEqual([world.id("ana")]);
    expect(statusOf((await weeks(planId, teacher)).body.data!, WEEK_ONE).status).toBe(IepWeekPlanStatus.APPROVED);
    expect((await all("approve", manager)).body.data).toEqual({ done: [], skipped: [] });
  });
});

describe("what can be written in the week looked at", () => {
  it("keeps the second week open to write when the first is approved, and shows the status of each", async () => {
    const planId = await twoWeekPlan();
    const teacher = await signIn(world.teacherOne, WRITER);
    const manager = await signIn(world.coordinator, MANAGER);
    await api.addGoal(planId, teacher, goal({ week_starting: WEEK_ONE }));
    const sent = statusOf((await submit(planId, WEEK_ONE, teacher)).body.data!, WEEK_ONE);
    const view = (week: string) => call<{ can_write: boolean; week: { starting: string; status: string } | null; goals: unknown[] }>("GET", `/api/iep/plans/${planId}?week=${week}`, teacher);

    expect((await view(WEEK_ONE)).body.data).toMatchObject({ can_write: false, week: { starting: WEEK_ONE, status: "IN_REVIEW" } });
    await decide(planId, WEEK_ONE, manager, IepWeekDecision.APPROVE, sent.version);
    expect((await view(WEEK_ONE)).body.data).toMatchObject({ can_write: false, week: { status: "APPROVED" } });
    const second = (await view(WEEK_TWO)).body.data!;
    expect(second).toMatchObject({ can_write: true, week: { starting: WEEK_TWO, status: "DRAFT" } });
    expect(second.goals).toHaveLength(1);
    expect((await call("GET", `/api/iep/plans/${planId}?week=soon`, teacher)).status).toBe(400);
  });
});
