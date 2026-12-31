import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepProgramCommand, IepProgramErrorMessage, IepProgramSection } from "../constants/iep-program";
import { IepCoverageStatus } from "../constants/iep";
import { IepYearlyErrorMessage } from "../constants/iep-yearly";
import { LIMITS } from "../constants/limits";
import { IepGoalReviewStatus, IepGoalStatus, IepReadiness, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { IepEvidenceResponse } from "../model/iep-evidence-model";
import type { IepStudentProgressResponse } from "../model/iep-model";
import { emptySections, type IepProgramResponse } from "../model/iep-program-model";
import type { IepWeekGoalsResponse } from "../model/iep-week-goal-model";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { IepCoverageService } from "../service/iep-coverage-service";
import { shortGoalIdsOn } from "../service/iep-short-goal";
import { currentWeekOf, weekUnitsOf } from "../service/iep-week-goal-picked";
import { carriedOf } from "../service/iep-week-goal-service";
import { wordsOfShortGoal } from "../utils/iep-short-goal-words";
import { addDays, formatIsoDate, parseIsoDate } from "../utils/date";
import { goal, iepWorld, MANAGER, THIS_MONDAY, WEEK_NOTES, WRITER } from "./iep-world";
import { seedAuthorId } from "./test-utils";

const world = iepWorld("pgg", { programs: false });
const { api, call, signIn } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

const LONG = "7a000000-0000-4000-8000-000000000001";
const ONE = "7a000000-0000-4000-8000-000000000011";
const TWO = "7a000000-0000-4000-8000-000000000012";
const OTHER = "7a000000-0000-4000-8000-000000000021";
const short = (id: string, statement: string, strategies: { title: string; description: string }[] = []) => ({ id, statement, strategies });
const PAGES = [short(ONE, "Reads a page alone", [{ title: "Read aloud", description: "Reads aloud with the teacher" }]), short(TWO, "Reads two pages alone")];

const semesters = () => prismaClient.semester.findMany({ orderBy: { position: "asc" } });
const contentOf = (shorts: ReturnType<typeof short>[]) =>
  // As a plan from before is stored: its long term goal still holds an area.
  ({ ...emptySections(), [IepProgramSection.GOALS]: { goals: [{ id: LONG, area: "Area Membaca", statement: "Reads a text alone", short_goals: shorts }], learning: [] } }) as unknown as Prisma.InputJsonValue;

// A Plan IEP that waits for the coordinator, with one long term goal.
async function inReview(shorts = PAGES, semesterIndex = 0) {
  const semester = (await semesters())[semesterIndex]!;
  return prismaClient.iepProgram.create({ data: { student_id: world.id("ana"), semester_id: semester.id, status: "IN_REVIEW", content: contentOf(shorts), created_by_id: await seedAuthorId() } });
}
async function approve(id: string) {
  const { version } = await prismaClient.iepProgram.findUniqueOrThrow({ where: { id }, select: { version: true } });
  const res = await call<IepProgramResponse>("POST", `/api/iep/programs/${id}/commands`, await signIn(world.coordinator, MANAGER), { expected_version: version, command: IepProgramCommand.APPROVE });
  expect(res.status).toBe(200);
}
const rewrite = (id: string, shorts: ReturnType<typeof short>[]) => prismaClient.iepProgram.update({ where: { id }, data: { status: "IN_REVIEW", content: contentOf(shorts) } });
const planOf = () => prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana") }, include: { goals: { orderBy: { created_at: "asc" }, include: { versions: { orderBy: { version: "asc" }, include: { owners: true } } } } } });
const goalsPath = (planId: string, week: string) => `/api/iep/plans/${planId}/weeks/${week}/goals`;

async function approvedPlan() {
  await IepPlanAutomationService.run(THIS_MONDAY);
  const program = await inReview();
  await approve(program.id);
  const plan = await planOf();
  return { program, plan, week: await currentWeekOf(plan), teacher: await signIn(world.teacherOne, WRITER) };
}

const progressOf = async () => (await call<IepStudentProgressResponse>("GET", `/api/iep/students/${world.id("ana")}/progress`, await signIn(world.teacherOne, WRITER))).body.data!;

describe("the progress of the goals", () => {
  it("has every goal of the Plan IEP with its number, its semester and the weeks it was picked for, before any score", async () => {
    const { plan, program, week, teacher } = await approvedPlan();
    await call("POST", goalsPath(plan.id, week), teacher, { goal_ids: [plan.goals[1]!.id] });

    const res = await progressOf();

    expect(res.goals.map((item) => [item.goal_id, item.short_number, item.semester_id, item.weeks, item.points])).toEqual([
      [plan.goals[0]!.id, "1.1", program.semester_id, [], []],
      [plan.goals[1]!.id, "1.2", program.semester_id, [week], []],
    ]);
    const current = res.weeks.find((item) => item.week_starting === week)!;
    expect(current).toMatchObject({ semester_id: program.semester_id, asked: true, submitted: false });
    expect(current.month).toMatch(/^\d{4}-\d{2}$/);
    // Weeks that have not begun are not told.
    expect(res.weeks.at(-1)!.week_starting).toBe(week);
  });

  it("keeps a goal taken out of the Plan IEP only when a week held it", async () => {
    const { plan, program, week, teacher } = await approvedPlan();
    await call("POST", goalsPath(plan.id, week), teacher, { goal_ids: [plan.goals[1]!.id] });

    await rewrite(program.id, [short(OTHER, "Writes a sentence")]);

    expect((await progressOf()).goals.map((item) => [item.goal_id, item.short_number, item.semester_id])).toEqual([[plan.goals[1]!.id, null, null]]);
  });
});

describe("approving the Plan IEP", () => {
  it("makes each short term goal an approved goal of the plan of the year, in order, and the plan ready", async () => {
    const { plan } = await approvedPlan();

    expect(plan.readiness).toBe(IepReadiness.READY);
    expect(plan.goals.map((item) => [item.review_status, item.versions[0]!.goal_text, item.versions[0]!.strategy_support, item.versions[0]!.short_goal_id])).toEqual([
      [IepGoalReviewStatus.APPROVED, "Reads a page alone", "Read aloud: Reads aloud with the teacher", ONE],
      [IepGoalReviewStatus.APPROVED, "Reads two pages alone", "", TWO],
    ]);
    for (const item of plan.goals) {
      expect(item.versions[0]!.approved_at).not.toBeNull();
      expect(item.versions[0]!.owners.map((owner) => owner.member_person_id)).toEqual([world.teacherOne.sub]);
    }
  });

  it("gives a goal whose words changed a new version in force, adds a new one, and leaves the rest and an achieved one", async () => {
    const { program, plan } = await approvedPlan();
    await prismaClient.iepGoal.update({ where: { id: plan.goals[1]!.id }, data: { status: IepGoalStatus.ACHIEVED, achieved_at: new Date() } });
    await rewrite(program.id, [short(ONE, "Reads three pages alone", PAGES[0]!.strategies), short(TWO, "Changed after it was achieved"), short(OTHER, "Tells the story again")]);

    await approve(program.id);

    const goals = (await planOf()).goals;
    expect(goals.map((item) => item.versions.map((version) => version.goal_text))).toEqual([["Reads a page alone", "Reads three pages alone"], ["Reads two pages alone"], ["Tells the story again"]]);
    expect(goals[0]!.lifecycle_version).toBe(2);
    expect(goals[0]!.versions[1]!.approved_at).not.toBeNull();

    // Approved again with nothing changed, nothing is written.
    await rewrite(program.id, [short(ONE, "Reads three pages alone", PAGES[0]!.strategies), short(OTHER, "Tells the story again")]);
    const before = (await planOf()).version;
    await approve(program.id);
    expect((await planOf()).version).toBe(before);
  });

  it("sends a goal written by hand, still a draft, to the coordinator instead of approving it", async () => {
    await IepPlanAutomationService.run(THIS_MONDAY);
    await api.addGoal((await planOf()).id, await signIn(world.teacherOne, WRITER), goal());

    await approve((await inReview()).id);

    expect((await planOf()).goals.map((item) => item.review_status)).toEqual([IepGoalReviewStatus.PENDING_REVIEW, IepGoalReviewStatus.APPROVED, IepGoalReviewStatus.APPROVED]);
  });

  it("is made up for by the job when the plan of the year came later, once", async () => {
    await approve((await inReview()).id);
    expect(await prismaClient.iepPlan.count({ where: { student_id: world.id("ana") } })).toBe(0);

    await IepPlanAutomationService.run(THIS_MONDAY);
    await IepPlanAutomationService.run(THIS_MONDAY);

    const plan = await planOf();
    expect(plan.goals.map((item) => item.versions.length)).toEqual([1, 1]);
    expect(plan.readiness).toBe(IepReadiness.READY);
  });

  it("makes a plan left as a draft ready again by the job, its goals as they were, but never one without an approved Plan IEP", async () => {
    const { plan } = await approvedPlan();
    await prismaClient.iepPlan.update({ where: { id: plan.id }, data: { readiness: IepReadiness.DRAFT } });

    await IepPlanAutomationService.run(THIS_MONDAY);

    const after = await planOf();
    expect(after.readiness).toBe(IepReadiness.READY);
    expect(after.goals.map((item) => [item.id, item.versions.length])).toEqual(plan.goals.map((item) => [item.id, 1]));
    expect(await prismaClient.iepPlan.count({ where: { student_id: { not: world.id("ana") }, readiness: IepReadiness.READY } })).toBe(0);
  });
});

describe("picking the goals of a week from the Plan IEP", () => {
  it("offers the short term goals with their numbers and the long term goal above them, and picks one", async () => {
    const { plan, week, teacher } = await approvedPlan();

    const read = (await call<IepWeekGoalsResponse>("GET", goalsPath(plan.id, week), teacher)).body.data!;
    expect(read.goals).toEqual([]);
    expect(read.available.map((item) => item.short_goal)).toEqual([{ id: ONE, number: "1.1" }, { id: TWO, number: "1.2" }]);
    expect(read.available[0]!.long_goal).toEqual({ id: LONG, number: "1", statement: "Reads a text alone" });

    const picked = await call<IepWeekGoalsResponse>("POST", goalsPath(plan.id, week), teacher, { goal_ids: [plan.goals[0]!.id] });
    expect(picked.status).toBe(200);
    expect(picked.body.data!.goals.map((item) => item.short_goal?.number)).toEqual(["1.1"]);

    // The evidence of the week names the goal by the same number.
    const evidence = await call<IepEvidenceResponse>("GET", `/api/iep/plans/${plan.id}/evidence?week_starting=${week}`, teacher);
    expect(evidence.body.data!.goals.map((item) => item.short_goal_number)).toEqual(["1.1"]);
  });

  it("puts no goal in a week by itself, and refuses evidence until one is picked", async () => {
    const { plan, week, teacher } = await approvedPlan();
    const evidence = await call<IepEvidenceResponse>("GET", `/api/iep/plans/${plan.id}/evidence?week_starting=${week}`, teacher);
    expect(evidence.body.data!.goals).toEqual([]);

    const saved = await call("PUT", `/api/iep/plans/${plan.id}/evidence`, teacher, { week_starting: week, expected_version: 0, entries: [], ...WEEK_NOTES });
    expect(saved).toMatchObject({ status: 400, body: { errors: IepYearlyErrorMessage.WEEK_HAS_NO_GOALS } });
  });

  it("keeps the goals of a week that was written before goals were picked", async () => {
    const { plan, week, teacher } = await approvedPlan();
    const author_id = await seedAuthorId();
    const written = plan.goals[1]!;
    await prismaClient.iepWeeklyEvidence.create({
      data: {
        student_id: plan.student_id, plan_id: plan.id, week_starting: parseIsoDate(week), author_id,
        entries: { create: { goal_id: written.id, goal_version_id: written.versions[0]!.id, goal_lifecycle_version: 1, score: 2, strategy_support: "Cards", response_outcome: "Read a page", author_id } },
      },
    });

    const evidence = await call<IepEvidenceResponse>("GET", `/api/iep/plans/${plan.id}/evidence?week_starting=${week}`, teacher);
    expect(evidence.body.data!.goals.map((item) => item.id)).toEqual([written.id]);
  });

  it("does not offer a goal taken out of the Plan IEP, or one of another semester", async () => {
    const { program, plan, week, teacher } = await approvedPlan();
    await rewrite(program.id, [PAGES[0]!]);
    await approve(program.id);
    await approve((await inReview([short(OTHER, "Writes a page alone")], 1)).id);

    const other = (await planOf()).goals.find((item) => item.versions[0]!.short_goal_id === OTHER)!;
    const read = (await call<IepWeekGoalsResponse>("GET", goalsPath(plan.id, week), teacher)).body.data!;
    expect(read.available.map((item) => item.short_goal?.id)).toEqual([ONE]);
    for (const id of [plan.goals[1]!.id, other.id]) {
      expect(await call("POST", goalsPath(plan.id, week), teacher, { goal_ids: [id] })).toMatchObject({ status: 409, body: { errors: IepYearlyErrorMessage.GOAL_NOT_IN_PLAN_IEP } });
    }
  });

  it("waits for the Plan IEP of the semester to be approved", async () => {
    await IepPlanAutomationService.run(THIS_MONDAY);
    const plan = await planOf();
    const picked = await call("POST", goalsPath(plan.id, await currentWeekOf(plan)), await signIn(world.teacherOne, WRITER), { goal_ids: [ONE] });
    expect(picked).toMatchObject({ status: 409, body: { errors: IepProgramErrorMessage.PLAN_IEP_NOT_APPROVED } });
  });
});

describe("the weeks a plan of the year asks for", () => {
  const statuses = async (planId: string) => new Map((await IepCoverageService.forPlan(planId)).weeks.map((week) => [week.week_starting, week.status]));

  it("starts with the week the Plan IEP was approved in, keeps what was written before, and asks nothing of a semester with none", async () => {
    const { program, plan, week } = await approvedPlan();
    await prismaClient.iepProgramChange.updateMany({ where: { program_id: program.id, action: "APPROVED" }, data: { created_at: new Date(`${THIS_MONDAY}T05:00:00Z`) } });
    const starts = (await weekUnitsOf(plan)).map((unit) => unit.start);
    const [written, before, after] = [-2, -1, 1].map((step) => starts[starts.indexOf(week) + step]!) as [string, string, string];
    await prismaClient.iepWeeklyEvidence.create({ data: { student_id: plan.student_id, plan_id: plan.id, week_starting: parseIsoDate(written), author_id: await seedAuthorId(), status: "SUBMITTED" } });

    const found = await statuses(plan.id);
    expect(found.get(written)).toBe(IepCoverageStatus.SUBMITTED);
    expect(found.get(before)).toBe(IepCoverageStatus.NO_GOAL);
    expect(found.get(week)).toBe(IepCoverageStatus.MISSING);
    expect(found.get(after)).toBe(IepCoverageStatus.UPCOMING);

    const second = (await semesters())[1]!;
    const later = [...found].filter(([start]) => start >= formatIsoDate(second.start_date) && start <= formatIsoDate(second.end_date));
    expect(later.length).toBeGreaterThan(0);
    expect(new Set(later.map(([, status]) => status)).has(IepCoverageStatus.UPCOMING)).toBe(false);

    // A report that sums up the weeks waits only for those the plan asks for.
    expect(await IepCoverageService.owedWeekStarts(plan.student_id, written, week)).toEqual([week]);
  });

  it("keeps asking from the first approval while the Plan IEP is written again", async () => {
    const { program, plan, week } = await approvedPlan();
    await prismaClient.iepProgramChange.updateMany({ where: { program_id: program.id, action: "APPROVED" }, data: { created_at: new Date(`${addDays(THIS_MONDAY, -7)}T05:00:00Z`) } });
    await prismaClient.iepProgram.update({ where: { id: program.id }, data: { status: "DRAFT", approved_at: null } });
    const before = (await weekUnitsOf(plan)).map((unit) => unit.start).filter((start) => start < week).at(-1)!;

    expect((await statuses(plan.id)).get(before)).toBe(IepCoverageStatus.MISSING);
  });
});

describe("the goals carried into a new semester", () => {
  // The last week of the first semester holds a goal of it, and the next one is the first week of the second.
  async function overTheSemester(secondShorts: ReturnType<typeof short>[]) {
    const { plan } = await approvedPlan();
    await approve((await inReview(secondShorts, 1)).id);
    const second = (await semesters())[1]!;
    const units = await weekUnitsOf(plan);
    const at = units.findIndex((unit) => unit.start >= formatIsoDate(second.start_date));
    const [last, next] = [units[at - 1]!.start, units[at]!.start];
    await prismaClient.iepWeekGoal.create({ data: { plan_id: plan.id, week_starting: parseIsoDate(last), goal_id: plan.goals[0]!.id, source: "PICKED" } });
    const carried = async (week: string) => carriedOf(prismaClient, plan.id, week, await shortGoalIdsOn(prismaClient, plan.student_id, week));
    const send = async () => prismaClient.iepWeeklyEvidence.create({ data: { student_id: plan.student_id, plan_id: plan.id, week_starting: parseIsoDate(last), author_id: await seedAuthorId(), status: "SUBMITTED" } });
    return { plan, last, next, carried, send };
  }

  it("leaves behind the ones the new Plan IEP does not hold, and does not wait for the week before", async () => {
    const { next, carried, send } = await overTheSemester([short(OTHER, "Writes a page alone")]);
    expect(await carried(next)).toEqual({ ids: [], previous_week_to_send: null });
    await send();
    expect(await carried(next)).toEqual({ ids: [], previous_week_to_send: null });
  });

  it("brings over the ones the new Plan IEP holds too, once the week before is sent", async () => {
    const { plan, last, next, carried, send } = await overTheSemester([PAGES[0]!]);
    expect(await carried(next)).toEqual({ ids: [], previous_week_to_send: last });
    await send();
    expect(await carried(next)).toEqual({ ids: [plan.goals[0]!.id], previous_week_to_send: null });
  });
});

describe("the words of a short term goal", () => {
  it("keep only the titles of the strategies when their descriptions do not fit, and one line for too many", () => {
    const strategies = [{ title: "Read aloud", description: "a".repeat(LIMITS.IEP_TEXT_MAX) }, { title: "Cards", description: "b" }];
    expect(wordsOfShortGoal({ statement: "Reads", strategies }).strategy_support).toBe("Read aloud\nCards");
    expect(wordsOfShortGoal({ statement: "First\nSecond", strategies: [] })).toEqual({ goal_text: "First\nSecond", strategy_support: "" });
    expect(wordsOfShortGoal({ statement: Array(LIMITS.IEP_POINTS_MAX + 1).fill("x").join("\n"), strategies: [] }).goal_text).toBe(Array(LIMITS.IEP_POINTS_MAX + 1).fill("x").join(" "));
  });

  it("are refused beyond the limit of a goal", async () => {
    const program = await inReview();
    await prismaClient.iepProgram.update({ where: { id: program.id }, data: { status: "DRAFT" } });
    const save = async (letters: number) => {
      const { version } = await prismaClient.iepProgram.findUniqueOrThrow({ where: { id: program.id }, select: { version: true } });
      return call("PUT", `/api/iep/programs/${program.id}/sections/${IepProgramSection.GOALS}`, await signIn(world.teacherOne, WRITER), {
        expected_version: version,
        data: { goals: [{ id: LONG, statement: "Reads", short_goals: [short(ONE, "a".repeat(letters))] }], learning: [] },
      });
    };
    expect((await save(LIMITS.IEP_PROGRAM_SHORT_GOAL_MAX + 1)).status).toBe(400);
    expect((await save(LIMITS.IEP_PROGRAM_SHORT_GOAL_MAX)).status).toBe(200);
  });
});
