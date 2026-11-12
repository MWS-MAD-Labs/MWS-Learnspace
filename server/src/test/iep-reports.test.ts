import { afterAll, beforeAll, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { GUARDIAN_NOTICE_SUBJECT, GUARDIAN_SIGN_IN_PATH } from "../constants/guardian-auth";
import { IepCoverageStatus, IepErrorMessage, IepReportQueue, IepReviewCommand, IepReviewStage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { IepReportStatus, IepReportType, IepReviewDecision } from "../generated/prisma/client";
import { env } from "../lib/env";
import * as mailer from "../lib/mailer";
import { testOutbox } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import type { IepProgressResponse, IepStudentListResponse } from "../model/iep-model";
import { toParentSafeReport, type IepCoverageResponse, type IepReportListResponse, type IepReportResponse } from "../model/iep-report-model";
import { addDays, todayIn } from "../utils/date";
import { centralId } from "./academic-fixtures";
import { DIRECTOR, iepWorld, MANAGER, monday, READER, SECONDARY, WRITER } from "./iep-world";
import { closePortalFixture, openPortalToday } from "./portal-fixtures";
import { TEST_RUN_ID, type TestPerson } from "./test-utils";

const world = iepWorld("rp");
const { api, signIn, call, teacherOne: teacher, teacherTwo: other, coordinator, director } = world;

// Weeks of the past, so the plans have ended.
const WEEK_A = "2026-09-14";
const WEEK_B = "2026-09-21";

const entry = (goalId: string, score = 3) => ({
  goal_id: goalId,
  expected_goal_lifecycle_version: 1,
  score,
  achievement_confirmed: false,
  strategy_support: "Picture cards",
  response_outcome: "Greeted two classmates",
  strengths: "Warm",
  support_needs: "A reminder",
  home_school_connection: "Practise at home",
});

// A ready plan from WEEK_A for the given weeks, with the first `written` weeks submitted.
async function plan(student: string, who: TestPerson, weeks: number, written: number) {
  const { planId, design } = await api.readyPlan(student, who, { period_start: WEEK_A, weeks });
  const cookie = await signIn(who, WRITER);
  const goalId = design.goals[0]!.id;
  for (let index = 0; index < written; index++) {
    const body = { week_starting: addDays(WEEK_A, 7 * index), expected_version: 0, entries: [entry(goalId, 3 + (index % 2))] };
    expect((await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body)).status).toBe(200);
    expect((await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: 1 })).status).toBe(200);
  }
  return { planId, goalId };
}

const generate = (planId: string, cookie: string, body: Record<string, unknown> = {}) => call<IepReportResponse>("POST", `/api/iep/plans/${planId}/report`, cookie, { expected_version: 0, ...body });
const submit = (cookie: string, report: IepReportResponse, over: Record<string, unknown> = {}) =>
  call<IepReportResponse>("POST", `/api/iep/reports/${report.id}/submit`, cookie, { expected_version: report.version, expected_report_version_id: report.current.id, ...over });
const decide = (cookie: string, stage: "coordinator" | "director", report: IepReportResponse, over: Record<string, unknown> = {}) =>
  call<IepReportResponse>("POST", `/api/iep/reports/${report.id}/${stage}-decision`, cookie, { command: IepReviewCommand.APPROVE, expected_version: report.version, expected_report_version_id: report.current.id, ...over });
const coverage = (planId: string, cookie: string) => call<IepCoverageResponse>("GET", `/api/iep/plans/${planId}/coverage`, cookie);

beforeAll(() => world.setup());
afterAll(async () => {
  await closePortalFixture();
  await world.reset();
  await clearExtras();
  await world.teardown();
});
beforeEach(async () => {
  await world.reset();
  await clearExtras();
});

// What the restored tests add around the plans: guardians, absences, holidays and the portal periods.
async function clearExtras() {
  const studentIds = { in: Object.values(world.ids()) };
  await prismaClient.guardian.deleteMany({ where: { student_id: studentIds } });
  await prismaClient.attendanceRecord.deleteMany({ where: { student_id: studentIds } });
  await prismaClient.schoolHoliday.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
  await prismaClient.guardianAccessPeriod.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
}

describe("making the report of a plan", () => {
  it("builds one report from the evidence of the plan and closes the plan", async () => {
    const { planId, goalId } = await plan("ana", teacher, 2, 2);

    const res = await generate(planId, await signIn(teacher, WRITER));

    expect(res.status).toBe(200);
    const report = res.body.data!;
    expect(report).toMatchObject({ report_type: IepReportType.PLAN, period_start: WEEK_A, period_end: addDays(WEEK_A, 13), status: IepReportStatus.GENERATED, can_submit: true });
    expect(report.current.snapshot.goals[0]).toMatchObject({ goal_id: goalId, evidence_count: 2 });
    expect(report.current.snapshot.entries.map((item) => item.week_starting)).toEqual([WEEK_A, WEEK_B]);
    expect((await prismaClient.iepPlan.findUniqueOrThrow({ where: { id: planId } })).closed_at).not.toBeNull();
    expect((await api.plan(planId, await signIn(teacher, WRITER))).body.data).toMatchObject({ plan_status: "CLOSED", can_write: false });
  });

  it("is for the SE teacher of the student, not the coordinator, a reader or another teacher", async () => {
    const { planId } = await plan("ana", teacher, 2, 2);
    expect((await generate(planId, await signIn(coordinator, MANAGER))).status).toBe(403);
    expect((await generate(planId, await signIn(teacher, READER))).status).toBe(403);
    expect((await generate(planId, await signIn(other, WRITER))).status).toBe(403);
  });

  it("needs a ready plan and submitted evidence, and builds nothing twice while the evidence is the same", async () => {
    const draft = await api.draftPlan("dee", other, { period_start: WEEK_A, weeks: 1 });
    expect((await generate(draft.planId, await signIn(other, WRITER))).body.errors).toBe(IepErrorMessage.REPORT_NEEDS_READY_PLAN);
    const { planId } = await plan("ana", teacher, 1, 1);
    const cookie = await signIn(teacher, WRITER);
    const first = (await generate(planId, cookie)).body.data!;
    expect((await generate(planId, cookie, { expected_version: first.version })).body.errors).toBe(IepErrorMessage.REPORT_UNCHANGED);
  });

  it("refuses a plan that has not ended", async () => {
    const { planId } = await api.readyPlan("ana", teacher);
    const res = await generate(planId, await signIn(teacher, WRITER));
    expect(res.status).toBe(409);
  });
});

describe("the weeks a plan asks for", () => {
  it("refuses the report while a week is missing, and builds it with the permission of the coordinator", async () => {
    const { planId } = await plan("ana", teacher, 2, 1);
    const cookie = await signIn(teacher, WRITER);

    expect((await coverage(planId, cookie)).body.data!.weeks.map((week) => week.status)).toEqual([IepCoverageStatus.SUBMITTED, IepCoverageStatus.MISSING]);
    expect(await generate(planId, cookie)).toEqual({ status: 409, body: { errors: IepErrorMessage.REPORT_COVERAGE_INCOMPLETE } });

    const manager = await signIn(coordinator, MANAGER);
    expect((await call("POST", `/api/iep/plans/${planId}/incomplete-allowance`, cookie, { reason: "Away" })).status).toBe(403);
    expect((await call("POST", `/api/iep/plans/${planId}/incomplete-allowance`, manager, { reason: "Teacher was away" })).status).toBe(200);
    const built = await generate(planId, cookie);

    expect(built.status).toBe(200);
    expect(built.body.data!.current.snapshot).toMatchObject({ weeks_expected: 2, weeks_written: 1, incomplete: { reason: "Teacher was away" } });
  });

  it("takes the permission back", async () => {
    const { planId } = await plan("ana", teacher, 2, 1);
    const manager = await signIn(coordinator, MANAGER);
    await call("POST", `/api/iep/plans/${planId}/incomplete-allowance`, manager, { reason: "Away" });
    expect((await call("DELETE", `/api/iep/plans/${planId}/incomplete-allowance`, manager)).status).toBe(200);
    expect((await generate(planId, await signIn(teacher, WRITER))).status).toBe(409);
  });
});

describe("review", () => {
  it("ends the report of a one week plan with the coordinator", async () => {
    const { planId } = await plan("dee", other, 1, 1);
    const cookie = await signIn(other, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;

    const res = await decide(await signIn(coordinator, MANAGER), "coordinator", sent);

    expect(res.body.data).toMatchObject({ status: IepReportStatus.APPROVED });
  });

  it("sends the report of a longer plan on to the director, who ends it", async () => {
    const { planId } = await plan("ana", teacher, 2, 2);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;

    const coordinated = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;
    const finished = await decide(await signIn(director, DIRECTOR), "director", coordinated);

    expect(coordinated.status).toBe(IepReportStatus.DIRECTOR_REVIEW);
    expect(finished.body.data!.status).toBe(IepReportStatus.APPROVED);
  });

  it("asks for a revision with a comment, and refuses someone without the permission of the stage", async () => {
    const { planId } = await plan("ana", teacher, 2, 2);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
    const manager = await signIn(coordinator, MANAGER);

    expect((await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION })).status).toBe(400);
    expect((await decide(await signIn(teacher, WRITER), "coordinator", sent)).status).toBe(403);
    expect((await decide(manager, "director", sent)).status).toBe(403);
    const asked = await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Add detail" });
    expect(asked.body.data!.status).toBe(IepReportStatus.REVISION_REQUESTED);
  });

  it("marks the report stale when a week is reopened, and refuses to send it", async () => {
    const { planId } = await plan("ana", teacher, 2, 2);
    const cookie = await signIn(teacher, WRITER);
    const report = (await generate(planId, cookie)).body.data!;
    const manager = await signIn(coordinator, MANAGER);
    const week = await call<{ version: number }>("GET", `/api/iep/plans/${planId}/evidence?week_starting=${WEEK_A}`, manager);
    await call("POST", `/api/iep/plans/${planId}/evidence/reopen`, manager, { week_starting: WEEK_A, expected_version: week.body.data!.version, reason: "Fix", confirmed: true });

    expect((await call<IepReportResponse>("GET", `/api/iep/reports/${report.id}`, cookie)).body.data!.is_stale).toBe(true);
    expect((await submit(cookie, report)).status).toBe(409);
  });
});

describe("deleting a report", () => {
  it("removes a report nobody sent and opens the plan again", async () => {
    const { planId } = await plan("ana", teacher, 1, 1);
    const cookie = await signIn(teacher, WRITER);
    const report = (await generate(planId, cookie)).body.data!;

    expect((await call("DELETE", `/api/iep/reports/${report.id}`, cookie)).status).toBe(200);
    expect((await prismaClient.iepPlan.findUniqueOrThrow({ where: { id: planId } })).closed_at).toBeNull();
    expect((await call("DELETE", `/api/iep/reports/${report.id}`, cookie)).status).toBe(404);
  });

  it("refuses a report that is in review", async () => {
    const { planId } = await plan("ana", teacher, 1, 1);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
    expect((await call("DELETE", `/api/iep/reports/${sent.id}`, cookie)).body.errors).toBe(IepErrorMessage.REPORT_NOT_DELETABLE);
  });
});

describe("semester summaries", () => {
  const MID = { report_type: "MID_SEMESTER", semester_start: "2026-07-13", expected_version: 0 };
  const summarize = (cookie: string, student: string, over: Record<string, unknown> = {}) => call<IepReportResponse>("POST", `/api/iep/students/${world.id(student)}/summary-reports`, cookie, { ...MID, ...over });

  // A one week plan whose report the coordinator approved, so it ends the review.
  async function approvedPlan() {
    const { planId } = await plan("ana", teacher, 1, 1);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
    await decide(await signIn(coordinator, MANAGER), "coordinator", sent);
    return planId;
  }

  it("sums up the approved plan reports of the days of the semester", async () => {
    const planId = await approvedPlan();

    const res = await summarize(await signIn(teacher, WRITER), "ana");

    expect(res.status).toBe(200);
    const report = res.body.data!;
    expect(report).toMatchObject({ plan_id: null, report_type: IepReportType.MID_SEMESTER, period_start: "2026-07-13", period_end: "2026-09-30", status: IepReportStatus.GENERATED, is_stale: false });
    expect(report.current.snapshot.plans).toEqual([{ period_start: WEEK_A, period_end: addDays(WEEK_A, 6), weeks: 1 }]);
    expect(report.current.snapshot).toMatchObject({ plans_total: 1, weeks_expected: 1, weeks_written: 1 });
    expect(report.current.snapshot.goals[0]).toMatchObject({ evidence_count: 1 });
    expect(planId).toBeDefined();
  });

  it("is made once, until a plan report it sums up changes", async () => {
    const planId = await approvedPlan();
    const cookie = await signIn(teacher, WRITER);
    const first = (await summarize(cookie, "ana")).body.data!;

    expect((await summarize(cookie, "ana", { expected_version: first.version })).body.errors).toBe(IepErrorMessage.REPORT_UNCHANGED);
    await prismaClient.iepReport.updateMany({ where: { plan_id: planId }, data: { status: IepReportStatus.REVISION_REQUESTED } });
    expect((await call<IepReportResponse>("GET", `/api/iep/reports/${first.id}`, cookie)).body.data!.is_stale).toBe(true);
    expect((await submit(cookie, first)).body.errors).toBe(IepErrorMessage.REPORT_STALE);
  });

  it("needs an approved plan report, a semester, and days that are over", async () => {
    const cookie = await signIn(teacher, WRITER);
    expect((await summarize(cookie, "ana")).body.errors).toBe(IepErrorMessage.SUMMARY_NO_PLAN_REPORT);
    await approvedPlan();
    expect((await summarize(cookie, "ana", { semester_start: "2026-07-14" })).status).toBe(404);
    expect((await summarize(cookie, "ana", { report_type: "SEMESTER" })).body.errors).toBe(IepErrorMessage.REPORT_PERIOD_NOT_ENDED);
    expect((await summarize(cookie, "ana", { report_type: "PLAN" })).status).toBe(400);
  });

  it("is for the SE teacher of the student, and goes to the coordinator, then the director", async () => {
    await approvedPlan();
    expect((await summarize(await signIn(coordinator, MANAGER), "ana")).status).toBe(403);
    expect((await summarize(await signIn(other, WRITER), "ana")).status).toBe(403);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await summarize(cookie, "ana")).body.data!)).body.data!;

    const coordinated = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;
    const finished = await decide(await signIn(director, DIRECTOR), "director", coordinated);

    expect(coordinated.status).toBe(IepReportStatus.DIRECTOR_REVIEW);
    expect(finished.body.data!.status).toBe(IepReportStatus.APPROVED);
  });
});

// ---- Restored coverage: the weeks a plan asks for, review, reading, deleting, progress, publishing and the queue.

const ONE = "2026-09-07";
const FOUR: string[] = [ONE, "2026-09-14", "2026-09-21", "2026-09-28"];
const REASON = "The teacher was away for two weeks";

// A ready plan of four weeks from 7 September, with the weeks at these positions submitted.
const planFour = async (student: string, who: TestPerson, submitted: number[]) => {
  const { planId, design } = await api.readyPlan(student, who, { period_start: ONE, weeks: 4 });
  const cookie = await signIn(who, WRITER);
  const goalId = design.goals[0]!.id;
  for (const index of submitted) {
    const body = { week_starting: FOUR[index]!, expected_version: 0, entries: [entry(goalId)] };
    expect((await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body)).status).toBe(200);
    expect((await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: 1 })).status).toBe(200);
  }
  return { planId, goalId };
};

const statusesOf = async (planId: string) => (await coverage(planId, await signIn(teacher, READER))).body.data!.weeks.map((week) => week.status);
const userId = async (who: TestPerson) => (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: who.sub } })).id;
const holiday = async (name: string, from: string, to: string) =>
  prismaClient.schoolHoliday.create({ data: { name: `${TEST_RUN_ID}-${name}`, start_date: new Date(`${from}T00:00:00Z`), end_date: new Date(`${to}T00:00:00Z`), created_by_id: await userId(coordinator) } });
const week = (start: string, days = 5) => Array.from({ length: days }, (_, index) => addDays(start, index));
const markAway = async (status: "SICK" | "EXCUSED_ABSENCE" | "UNEXCUSED_ABSENCE", days: string[]) => {
  const student = await prismaClient.student.findUniqueOrThrow({ where: { id: world.id("ana") }, select: { class_id: true } });
  const by = await userId(teacher);
  await prismaClient.attendanceRecord.createMany({ data: days.map((day) => ({ student_id: world.id("ana"), class_id: student.class_id!, date: new Date(`${day}T00:00:00Z`), status, recorded_by_id: by })) });
};
const reopenWeek = async (planId: string, start: string) => {
  const manager = await signIn(coordinator, MANAGER);
  const current = await call<{ version: number }>("GET", `/api/iep/plans/${planId}/evidence?week_starting=${start}`, manager);
  return call("POST", `/api/iep/plans/${planId}/evidence/reopen`, manager, { week_starting: start, expected_version: current.body.data!.version, reason: "Fix", confirmed: true });
};
const rewrite = async (planId: string, goalId: string, start: string, score: number) => {
  const cookie = await signIn(teacher, WRITER);
  const current = await call<{ version: number }>("GET", `/api/iep/plans/${planId}/evidence?week_starting=${start}`, cookie);
  const body = { week_starting: start, expected_version: current.body.data!.version, entries: [entry(goalId, score)] };
  expect((await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body)).status).toBe(200);
  expect((await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: body.expected_version + 1 })).status).toBe(200);
};
const getReport = (cookie: string, id: string) => call<IepReportResponse>("GET", `/api/iep/reports/${id}`, cookie);
const listReports = (cookie: string, query = "", student = "ana") => call<IepReportListResponse>("GET", `/api/iep/students/${world.id(student)}/reports${query}`, cookie);
const queue = (cookie: string, query: string) => call<IepReportListResponse>("GET", `/api/iep/report-queue?${query}`, cookie);
const publish = (cookie: string, report: IepReportResponse, over: Record<string, unknown> = {}) =>
  call<IepReportResponse>("POST", `/api/iep/reports/${report.id}/publish`, cookie, { expected_version: report.version, expected_report_version_id: report.current.id, ...over });
const publications = (cookie: string, reportId: string) =>
  call<{ items: { id: string; number: number; status: string; report_version: number; guardians: { id: string; full_name: string; acknowledged_at: string | null }[] }[] }>("GET", `/api/iep/reports/${reportId}/publications`, cookie);
const addGuardian = (name: string, over: Record<string, unknown> = {}) =>
  prismaClient.guardian.create({ data: { central_id: centralId(`pub-${name}`), student_id: world.id("ana"), full_name: name, email: `${name.toLowerCase().replace(" ", ".")}@parents.example.com`, relationship: "MOTHER", is_primary: false, synced_at: new Date(), ...over } });
// A one week plan of Ana, built, sent and approved by the coordinator.
async function approvedOne() {
  const { planId, goalId } = await plan("ana", teacher, 1, 1);
  const cookie = await signIn(teacher, WRITER);
  const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
  const approved = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;
  return { planId, goalId, report: approved };
}
const farDirector = () => signIn(world.noIep, DIRECTOR, SECONDARY);

describe("the weeks a plan asks for, in the calendar", () => {
  it("does not ask for a week with no school, or one the student was away every day, sick or excused", async () => {
    const { planId } = await planFour("ana", teacher, [1]);
    await holiday("break", "2026-09-21", "2026-09-25");
    await markAway("SICK", week("2026-09-28"));

    expect(await statusesOf(planId)).toEqual([IepCoverageStatus.MISSING, IepCoverageStatus.SUBMITTED, IepCoverageStatus.HOLIDAY, IepCoverageStatus.EXCUSED]);
    const weeks = (await coverage(planId, await signIn(teacher, READER))).body.data!.weeks;
    expect(weeks[2]!.note).toBe(`${TEST_RUN_ID}-break`);
  });

  it("still asks for a week with a holiday of some days, or when one day was spent at school", async () => {
    const { planId } = await planFour("ana", teacher, [1]);
    await holiday("monday", "2026-09-21", "2026-09-21");
    await markAway("SICK", week("2026-09-28", 4));

    expect(await statusesOf(planId)).toEqual([IepCoverageStatus.MISSING, IepCoverageStatus.SUBMITTED, IepCoverageStatus.MISSING, IepCoverageStatus.MISSING]);
  });

  it("does not count an unexcused absence, and lets the report through once the other weeks are done", async () => {
    const { planId } = await planFour("ana", teacher, [1, 2, 3]);
    await markAway("SICK", week("2026-09-07", 4));
    await markAway("UNEXCUSED_ABSENCE", ["2026-09-11"]);
    const cookie = await signIn(teacher, WRITER);
    expect((await generate(planId, cookie)).status).toBe(409);

    await prismaClient.attendanceRecord.updateMany({ where: { student_id: world.id("ana"), date: new Date("2026-09-11T00:00:00Z") }, data: { status: "SICK" } });

    expect((await generate(planId, cookie)).status).toBe(200);
  });

  it("counts a draft week as owed, and builds the report once every week is submitted", async () => {
    const { planId, goalId } = await planFour("ana", teacher, [0, 1, 2]);
    const cookie = await signIn(teacher, WRITER);
    const body = { week_starting: FOUR[3]!, expected_version: 0, entries: [entry(goalId)] };
    await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body);

    expect((await statusesOf(planId)).at(-1)).toBe(IepCoverageStatus.DRAFT);
    await signIn(teacher, WRITER);
    expect(await generate(planId, cookie)).toEqual({ status: 409, body: { errors: IepErrorMessage.REPORT_COVERAGE_INCOMPLETE } });
    await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: 1 });

    const done = await generate(planId, cookie);
    expect(done.status).toBe(200);
    expect(done.body.data!.current.snapshot.entries.map((item) => item.week_starting)).toEqual(FOUR);
    expect((await coverage(planId, cookie)).body.data).toMatchObject({ complete: true, period_ended: true });
  });

  it("does not ask for a week after every goal was achieved", async () => {
    const { planId, goalId } = await planFour("ana", teacher, [0, 1]);
    await prismaClient.iepGoal.update({ where: { id: goalId }, data: { status: "ACHIEVED", achieved_at: new Date("2026-09-16T03:00:00Z") } });

    expect(await statusesOf(planId)).toEqual([IepCoverageStatus.SUBMITTED, IepCoverageStatus.SUBMITTED, IepCoverageStatus.NO_GOAL, IepCoverageStatus.NO_GOAL]);
  });

  it("does not ask for a week that has not started, and makes no report of a plan that has not ended", async () => {
    const { planId } = await api.readyPlan("ana", teacher, { period_start: monday(0), weeks: 2 });
    const cookie = await signIn(teacher, WRITER);

    const seen = await coverage(planId, cookie);
    const res = await generate(planId, cookie);

    expect(seen.body.data).toMatchObject({ period_ended: false, complete: false });
    expect(seen.body.data!.weeks.at(-1)!.status).toBe(IepCoverageStatus.UPCOMING);
    expect(res).toEqual({ status: 409, body: { errors: IepErrorMessage.REPORT_PERIOD_NOT_ENDED } });
  });

  it("refuses the report when no week was submitted at all", async () => {
    const { planId } = await planFour("ana", teacher, []);
    expect((await generate(planId, await signIn(teacher, WRITER))).status).toBe(409);
  });

  it("lets a reader see the weeks, refuses a student out of reach, and an unknown plan", async () => {
    const { planId } = await planFour("ana", teacher, [1]);
    expect((await coverage(planId, await signIn(teacher, READER))).status).toBe(200);
    expect((await coverage(planId, await signIn(world.coordinatorSecondary, MANAGER, SECONDARY))).status).toBe(403);
    expect((await coverage(crypto.randomUUID(), await signIn(teacher, READER))).status).toBe(404);
  });

  describe("going on before every week was written", () => {
    const allow = (planId: string, cookie: string, reason: unknown = REASON) => call<IepCoverageResponse>("POST", `/api/iep/plans/${planId}/incomplete-allowance`, cookie, { reason });

    it("needs a reason, and a week written and a week owed", async () => {
      const { planId } = await planFour("ana", teacher, [1]);
      const manager = await signIn(coordinator, MANAGER);

      expect((await allow(planId, manager, "  ")).status).toBe(400);
      expect((await allow(planId, manager, null)).body.errors).toBe(IepErrorMessage.ALLOWANCE_REASON_REQUIRED);
      expect((await allow((await planFourAgain()).planId, manager)).body.errors).toBe(IepErrorMessage.ALLOWANCE_NOT_NEEDED);
    });

    it("shows the permission in the coverage, with the coordinator who gave it, and is theirs only", async () => {
      const { planId } = await planFour("ana", teacher, [1]);
      expect((await allow(planId, await signIn(teacher, WRITER))).status).toBe(403);
      expect((await allow(planId, await signIn(teacher, READER))).status).toBe(403);

      const res = await allow(planId, await signIn(coordinator, MANAGER));

      expect(res.body.data!.incomplete_allowance).toMatchObject({ reason: REASON, granted_by: coordinator.email });
      expect((await coverage(planId, await signIn(teacher, WRITER))).body.data!.incomplete_allowance).toMatchObject({ reason: REASON });
      expect(await prismaClient.iepChange.count({ where: { action: "INCOMPLETE_ALLOWED" } })).toBe(1);
    });

    it("no longer takes the reason in the build", async () => {
      const { planId } = await planFour("ana", teacher, [1]);
      expect((await generate(planId, await signIn(teacher, WRITER), { incomplete_reason: REASON })).status).toBe(400);
    });

    it("changes the reason when given again, and the permission can be taken back", async () => {
      const { planId } = await planFour("ana", teacher, [1]);
      const manager = await signIn(coordinator, MANAGER);
      await allow(planId, manager);

      expect((await allow(planId, manager, "A new reason")).body.data!.incomplete_allowance).toMatchObject({ reason: "A new reason" });
      expect(await prismaClient.iepIncompleteAllowance.count()).toBe(1);
      const taken = await call<IepCoverageResponse>("DELETE", `/api/iep/plans/${planId}/incomplete-allowance`, manager);

      expect(taken.body.data!.incomplete_allowance).toBeNull();
      expect((await generate(planId, await signIn(teacher, WRITER))).status).toBe(409);
      expect((await call("DELETE", `/api/iep/plans/${planId}/incomplete-allowance`, await signIn(teacher, WRITER))).status).toBe(403);
    });

    it("builds the report with how many weeks were written of those asked for, and the reason, and lets it be approved", async () => {
      const { planId } = await planFour("ana", teacher, [1]);
      await allow(planId, await signIn(coordinator, MANAGER));
      const cookie = await signIn(teacher, WRITER);

      const built = await generate(planId, cookie);

      expect(built.body.data!.current.snapshot).toMatchObject({ weeks_expected: 4, weeks_written: 1, incomplete: { reason: REASON } });
      expect(await prismaClient.iepChange.findFirstOrThrow({ where: { action: "REPORT_INCOMPLETE_ACKNOWLEDGED" } })).toMatchObject({ reason: expect.stringContaining(REASON) });
      const sent = await submit(cookie, built.body.data!);
      expect(sent.status).toBe(200);
      expect((await decide(await signIn(coordinator, MANAGER), "coordinator", sent.body.data!)).status).toBe(200);
    });

    it("leaves no mark when every week was written after all, even with a permission, and hands the guardian only the counts", async () => {
      const full = await planFour("ana", teacher, [0, 1, 2, 3]);
      await prismaClient.iepIncompleteAllowance.create({ data: { plan_id: full.planId, reason: REASON, granted_by_id: await userId(coordinator) } });
      const complete = (await generate(full.planId, await signIn(teacher, WRITER))).body.data!;
      expect(complete.current.snapshot).toMatchObject({ weeks_expected: 4, weeks_written: 4 });
      expect(complete.current.snapshot.incomplete).toBeUndefined();
      expect(await prismaClient.iepChange.count({ where: { action: "REPORT_INCOMPLETE_ACKNOWLEDGED" } })).toBe(0);

      await world.reset();
      const partial = await planFour("ana", teacher, [1]);
      await allow(partial.planId, await signIn(coordinator, MANAGER));
      const report = (await generate(partial.planId, await signIn(teacher, WRITER))).body.data!;
      const safe = toParentSafeReport(report.current.snapshot, new Date());
      expect(safe).toMatchObject({ weeks_expected: 4, weeks_written: 1 });
      expect(JSON.stringify(safe)).not.toContain(REASON);
    });

    it("refuses to send or approve while a week is owed again, but lets a revision be asked", async () => {
      const { planId } = await planFour("ana", teacher, [0, 1, 2, 3]);
      const cookie = await signIn(teacher, WRITER);
      const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
      await prismaClient.iepWeeklyEvidence.updateMany({ where: { plan_id: planId, week_starting: new Date(`${ONE}T00:00:00Z`) }, data: { status: "DRAFT" } });
      const reviewer = await signIn(coordinator, MANAGER);

      const approve = await decide(reviewer, "coordinator", sent);
      const revision = await decide(reviewer, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Write the week first" });

      expect(approve.status).toBe(409);
      expect(approve.body.errors).toBe(IepErrorMessage.REPORT_COVERAGE_INCOMPLETE);
      expect(revision.status).toBe(200);
      expect((await submit(cookie, revision.body.data!)).body.errors).toBe(IepErrorMessage.REPORT_COVERAGE_INCOMPLETE);
    });
  });

  describe("the students whose notes are late", () => {
    const students = (cookie: string) => call<IepStudentListResponse>("GET", "/api/iep/students", cookie);
    const periodRow = async (over: Record<string, unknown>) =>
      prismaClient.guardianAccessPeriod.create({
        data: { name: `${TEST_RUN_ID} late`, opens_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), 1)}T00:00:00Z`), closes_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), 5)}T00:00:00Z`), fill_deadline: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), -1)}T00:00:00Z`), created_by_id: await userId(coordinator), covers_from: new Date("2026-09-07T00:00:00Z"), covers_to: new Date("2026-09-27T00:00:00Z"), ...over },
      });
    const overdue = async () => (await students(await signIn(coordinator, MANAGER))).body.data!.items.find((item) => item.student.full_name === "Ana")!.overdue_weeks;

    it("counts the weeks still empty in the days the period covers, once the deadline has passed", async () => {
      await planFour("ana", teacher, [1]);
      await periodRow({});
      expect(await overdue()).toBe(2);
    });

    it("counts nothing before the deadline, after the portal closed, or when the period covers no days", async () => {
      await planFour("ana", teacher, [1]);
      const before = await periodRow({ fill_deadline: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), 1)}T00:00:00Z`), opens_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), 3)}T00:00:00Z`) });
      expect(await overdue()).toBe(0);
      await prismaClient.guardianAccessPeriod.delete({ where: { id: before.id } });
      await periodRow({ opens_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), -9)}T00:00:00Z`), closes_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), -5)}T00:00:00Z`), fill_deadline: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), -11)}T00:00:00Z`) });
      expect(await overdue()).toBe(0);
    });
  });
});

// A second plan of four weeks for a student whose weeks are all written, to ask for an allowance that is not needed.
async function planFourAgain() {
  await world.reset();
  return planFour("ana", teacher, [0, 1, 2, 3]);
}

describe("review, in more detail", () => {
  it("sends a report to the coordinator and keeps it in the trail, and refuses an old send", async () => {
    const { planId } = await plan("ana", teacher, 1, 1);
    const cookie = await signIn(teacher, WRITER);
    const report = (await generate(planId, cookie)).body.data!;

    expect((await submit(cookie, report, { expected_version: 9 })).body.errors).toBe(IepErrorMessage.VERSION_CONFLICT);
    expect((await submit(cookie, report, { expected_report_version_id: crypto.randomUUID() })).body.errors).toBe(IepErrorMessage.REPORT_VERSION_MISMATCH);
    const sent = await submit(cookie, report);
    expect(sent.body.data!.reviews.map((review) => [review.decision, review.actor])).toEqual([[IepReviewDecision.SUBMITTED, teacher.email]]);
    expect((await submit(cookie, sent.body.data!)).body.errors).toBe(IepErrorMessage.REPORT_NOT_SUBMITTABLE);
  });

  it("asks for a revision with a comment, and the teacher builds it again and sends it anew", async () => {
    const { planId, goalId } = await plan("ana", teacher, 1, 1);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
    const manager = await signIn(coordinator, MANAGER);

    const noComment = await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION });
    const asked = await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Add the home connection" });
    expect((await getReport(cookie, sent.id)).body.data).toMatchObject({ can_submit: true });
    await reopenWeek(planId, WEEK_A);
    await rewrite(planId, goalId, WEEK_A, 4);
    const rebuilt = await generate(planId, cookie, { expected_version: asked.body.data!.version });
    const resent = await submit(cookie, rebuilt.body.data!);

    expect(noComment.status).toBe(400);
    expect(noComment.body.errors).toContain(IepErrorMessage.COMMENT_REQUIRED);
    expect(asked.body.data).toMatchObject({ status: IepReportStatus.REVISION_REQUESTED, can_submit: false });
    expect(asked.body.data!.reviews.at(-1)).toMatchObject({ decision: IepReviewDecision.COORDINATOR_REVISION_REQUESTED, comment: "Add the home connection" });
    expect(resent.body.data!.status).toBe(IepReportStatus.COORDINATOR_REVIEW);
    expect(resent.body.data!.reviews.map((review) => review.report_version)).toEqual([1, 1, 2]);
  });

  it("lets the director ask for a revision too, which goes back to the teacher", async () => {
    const { planId } = await plan("ana", teacher, 2, 2);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
    const coordinated = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;

    const res = await decide(await signIn(director, DIRECTOR), "director", coordinated, { command: IepReviewCommand.REQUEST_REVISION, comment: "Too short" });

    expect(res.body.data!.status).toBe(IepReportStatus.REVISION_REQUESTED);
    expect(res.body.data!.reviews.at(-1)!.decision).toBe(IepReviewDecision.DIRECTOR_REVISION_REQUESTED);
  });

  it("tells each reviewer whether it is their turn", async () => {
    const { planId } = await plan("ana", teacher, 1, 1);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;

    expect((await getReport(await signIn(coordinator, MANAGER), sent.id)).body.data!.can_review).toBe(true);
    expect((await getReport(await signIn(director, DIRECTOR), sent.id)).body.data!.can_review).toBe(false);
  });

  it("refuses an approval when the evidence changed, but still lets a revision be asked", async () => {
    const { planId } = await plan("ana", teacher, 1, 1);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
    await prismaClient.iepEvidenceEntry.updateMany({ where: { evidence: { plan_id: planId } }, data: { score: 1 } });
    const manager = await signIn(coordinator, MANAGER);

    const approve = await decide(manager, "coordinator", sent);
    const revise = await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Evidence changed" });

    expect(approve.body.errors).toBe(IepErrorMessage.REPORT_STALE);
    expect(revise.status).toBe(200);
  });

  it("refuses a decision on a report that is not waiting, with an old version, or from the wrong stage or unit", async () => {
    const { planId } = await plan("ana", teacher, 1, 1);
    const cookie = await signIn(teacher, WRITER);
    const report = (await generate(planId, cookie)).body.data!;
    const manager = await signIn(coordinator, MANAGER);
    expect((await decide(manager, "coordinator", report)).body.errors).toBe(IepErrorMessage.REPORT_NOT_IN_REVIEW);
    const sent = (await submit(cookie, report)).body.data!;

    expect((await decide(manager, "coordinator", sent, { expected_version: 99 })).body.errors).toBe(IepErrorMessage.VERSION_CONFLICT);
    expect((await decide(manager, "coordinator", sent, { expected_report_version_id: crypto.randomUUID() })).body.errors).toBe(IepErrorMessage.REPORT_VERSION_MISMATCH);
    expect((await decide(await signIn(director, DIRECTOR), "director", sent)).body.errors).toBe(IepErrorMessage.REPORT_NOT_IN_REVIEW);
    for (const [who, permissions, stage] of [[teacher, WRITER, "coordinator"], [director, DIRECTOR, "coordinator"], [teacher, WRITER, "director"]] as const) {
      expect((await decide(await signIn(who, permissions), stage, sent)).status).toBe(403);
    }
    expect((await decide(await farDirector(), "director", sent)).status).toBe(403);
    expect((await getReport(await farDirector(), sent.id)).status).toBe(403);
  });

  it("keeps a report in review, or approved with unchanged evidence, from being built again, and builds an approved one again once its evidence changed", async () => {
    const { planId, goalId, report } = await approvedOne();
    const cookie = await signIn(teacher, WRITER);

    expect((await generate(planId, cookie, { expected_version: report.version })).body.errors).toBe(IepErrorMessage.REPORT_APPROVED_CURRENT);
    await reopenWeek(planId, WEEK_A);
    await rewrite(planId, goalId, WEEK_A, 5);
    const again = await generate(planId, cookie, { expected_version: report.version });
    expect(again.body.data).toMatchObject({ status: IepReportStatus.GENERATED, is_stale: false });
    const sent = (await submit(cookie, again.body.data!)).body.data!;
    expect((await generate(planId, cookie, { expected_version: sent.version })).body.errors).toBe(IepErrorMessage.REPORT_IN_REVIEW);
  });
});

describe("reading reports", () => {
  it("lists the reports of a student with their state, and filters by type and status", async () => {
    const { planId } = await plan("ana", teacher, 1, 1);
    const cookie = await signIn(teacher, WRITER);
    await generate(planId, cookie);

    const all = await listReports(cookie);

    expect(all.body.data!.items[0]).toMatchObject({ student: { full_name: "Ana" }, plan_id: planId, status: IepReportStatus.GENERATED, is_stale: false, version_number: 1 });
    expect((await listReports(cookie, "?report_type=SEMESTER")).body.data!.items).toEqual([]);
    expect((await listReports(cookie, `?status=${IepReportStatus.APPROVED}`)).body.data!.items).toEqual([]);
    expect(all.body.data!.paging).toEqual({ page: 1, size: LIMITS.IEP_REPORT_SIZE_DEFAULT, total: 1, total_pages: 1 });
  });

  it("refuses a student out of reach, a bad size and an unknown report, and shows a reader no action", async () => {
    const { planId } = await plan("ana", teacher, 1, 1);
    const report = (await generate(planId, await signIn(teacher, WRITER))).body.data!;

    expect((await listReports(await signIn(other, READER))).status).toBe(403);
    expect((await getReport(await signIn(other, READER), report.id)).status).toBe(403);
    expect((await listReports(await signIn(teacher, READER), `?size=${LIMITS.IEP_REPORT_SIZE_MAX + 1}`)).status).toBe(400);
    expect((await getReport(await signIn(teacher, READER), crypto.randomUUID())).status).toBe(404);
    expect((await getReport(await signIn(teacher, READER), report.id)).body.data).toMatchObject({ can_generate: false, can_submit: false, can_review: false });
  });
});

describe("deleting a report, in more detail", () => {
  const remove = (cookie: string, id: string) => call<{ deleted: boolean }>("DELETE", `/api/iep/reports/${id}`, cookie);

  it("keeps a note in the plan, and lets it be built from nothing again", async () => {
    const { planId } = await plan("ana", teacher, 1, 1);
    const cookie = await signIn(teacher, WRITER);
    const first = (await generate(planId, cookie)).body.data!;

    expect(await remove(cookie, first.id)).toEqual({ status: 200, body: { data: { deleted: true } } });
    expect(await prismaClient.iepReportVersion.count({ where: { report_id: first.id } })).toBe(0);
    expect((await prismaClient.iepChange.findFirstOrThrow({ where: { action: "REPORT_DELETED" } })).reason).toContain(WEEK_A);
    expect((await generate(planId, cookie)).body.data).toMatchObject({ version: 1, status: IepReportStatus.GENERATED });
  });

  it("refuses one that was sent back, was approved, was reviewed, or has a publication, and for someone who may not", async () => {
    const { planId } = await plan("ana", teacher, 1, 1);
    const cookie = await signIn(teacher, WRITER);
    const manager = await signIn(coordinator, MANAGER);
    const first = (await generate(planId, cookie)).body.data!;
    expect((await remove(manager, first.id)).status).toBe(403);
    expect((await remove(await signIn(other, WRITER), first.id)).status).toBe(403);
    expect((await remove(await signIn(teacher, READER), first.id)).status).toBe(403);
    expect((await remove(await signIn(teacher, WRITER), crypto.randomUUID())).status).toBe(404);
    expect((await remove(await signIn(teacher, WRITER), "nope")).status).toBe(400);

    const sent = (await submit(cookie, first)).body.data!;
    const asked = (await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "More" })).body.data!;
    expect((await remove(cookie, asked.id)).body.errors).toBe(IepErrorMessage.REPORT_NOT_DELETABLE);
    await prismaClient.iepReport.update({ where: { id: asked.id }, data: { status: IepReportStatus.GENERATED } });
    expect((await remove(cookie, asked.id)).body.errors).toBe(IepErrorMessage.REPORT_NOT_DELETABLE);
    await prismaClient.iepReportReview.deleteMany({ where: { report_id: asked.id } });
    await addGuardian("Siti Ibu", { is_primary: true });
    await prismaClient.iepReport.update({ where: { id: asked.id }, data: { status: IepReportStatus.APPROVED } });
    const current = (await getReport(manager, asked.id)).body.data!;
    await publish(manager, current);
    await prismaClient.iepReport.update({ where: { id: asked.id }, data: { status: IepReportStatus.GENERATED } });
    expect((await remove(cookie, asked.id)).body.errors).toBe(IepErrorMessage.REPORT_NOT_DELETABLE);
  });
});

describe("progress and the review marker", () => {
  const progress = (planId: string, cookie: string) => call<IepProgressResponse>("GET", `/api/iep/plans/${planId}/progress`, cookie);
  const students = (cookie: string, query = "") => call<IepStudentListResponse>("GET", `/api/iep/students${query}`, cookie);
  const awaitingOf = (list: IepStudentListResponse) => Object.fromEntries(list.items.map((item) => [item.student.full_name, item.awaiting_review]));

  it("gives each goal the score of every submitted week, oldest first, counts the goals and the weeks, and leaves out a draft", async () => {
    const { planId, goalId } = await planFour("ana", teacher, [0, 1]);
    const cookie = await signIn(teacher, WRITER);
    await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, { week_starting: FOUR[2]!, expected_version: 0, entries: [entry(goalId, 1)] });

    const res = (await progress(planId, await signIn(teacher, READER))).body.data!;

    expect(res.goals[0]).toMatchObject({ goal_id: goalId, status: "ACTIVE" });
    expect(res.goals[0]!.points.map((point) => point.week_starting)).toEqual([FOUR[0]!, FOUR[1]!]);
    expect(res.summary).toMatchObject({ active_goals: 1, achieved_goals: 0, weeks_submitted: 2, weeks_expected: 4, reports_awaiting_review: 0 });
    await prismaClient.iepGoal.update({ where: { id: goalId }, data: { status: "ACHIEVED", achieved_at: new Date() } });
    expect((await progress(planId, cookie)).body.data!.summary).toMatchObject({ active_goals: 0, achieved_goals: 1 });
  });

  it("counts the reports that wait for the stage of the caller, and refuses a student out of reach", async () => {
    const { planId } = await plan("ana", teacher, 1, 1);
    const cookie = await signIn(teacher, WRITER);
    await submit(cookie, (await generate(planId, cookie)).body.data!);

    expect((await progress(planId, await signIn(coordinator, MANAGER))).body.data!.summary.reports_awaiting_review).toBe(1);
    expect((await progress(planId, cookie)).body.data!.summary.reports_awaiting_review).toBe(0);
    expect((await progress(planId, await signIn(director, DIRECTOR))).body.data!.summary.reports_awaiting_review).toBe(0);
    expect((await progress(planId, await signIn(world.coordinatorSecondary, MANAGER, SECONDARY))).status).toBe(403);
    expect((await progress(crypto.randomUUID(), cookie)).status).toBe(404);
  });

  it("marks in the student list the reports waiting for the caller's stage, and moves a longer plan to the director once the coordinator approved", async () => {
    const { planId } = await plan("ana", teacher, 2, 2);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
    const manager = await signIn(coordinator, MANAGER);

    expect(awaitingOf((await students(manager)).body.data!).Ana).toBe(1);
    expect(awaitingOf((await students(cookie)).body.data!).Ana).toBe(0);
    expect((await students(manager, "?queue=REPORTS_TO_REVIEW")).body.data!.items.map((item) => item.student.full_name)).toEqual(["Ana"]);
    await decide(manager, "coordinator", sent);

    expect(awaitingOf((await students(manager)).body.data!).Ana).toBe(0);
    expect((await students(await signIn(director, DIRECTOR), "?queue=REPORTS_TO_REVIEW")).body.data!.items.map((item) => item.student.full_name)).toEqual(["Ana"]);
    expect((await students(cookie, "?queue=REPORTS_TO_REVIEW")).body.data!.items).toEqual([]);
  });
});

describe("publishing to guardians", () => {
  it("shows the guardians a parent-safe copy of an approved report, and says how many can read it", async () => {
    await addGuardian("Siti Ibu", { is_primary: true });
    await addGuardian("Budi Wali", { relationship: "GUARDIAN" });
    const { report } = await approvedOne();

    const res = await publish(await signIn(coordinator, MANAGER), report);

    expect(res.body.data).toMatchObject({ status: IepReportStatus.APPROVED, can_publish: false });
    expect(res.body.data!.publication).toMatchObject({ number: 1, report_version: 1, published_by: coordinator.email, guardian_count: 2, acknowledged_count: 0 });
    const text = JSON.stringify((await prismaClient.iepReportPublication.findFirstOrThrow({ where: { report_id: report.id } })).snapshot);
    expect(text).toContain("Greeted two classmates");
    for (const hidden of ["Picture cards", "score", "strategy_support", "activity", "author", teacher.email, coordinator.email]) expect(text).not.toContain(hidden);
  });

  it("mails each guardian address once, without saying what is in it, and sends nothing while the portal is closed or when the publish is refused", async () => {
    await openPortalToday();
    await addGuardian("Siti Ibu");
    await addGuardian("Budi Wali");
    await addGuardian("Siti Ibu Dua", { email: "siti.ibu@parents.example.com" });
    await addGuardian("Gone Away", { is_active: false });
    const { report } = await approvedOne();
    testOutbox.length = 0;
    const manager = await signIn(coordinator, MANAGER);

    await publish(manager, report, { expected_version: 99 });
    expect(testOutbox).toHaveLength(0);
    await publish(manager, report);

    expect(testOutbox.map((mail) => mail.to).sort()).toEqual(["budi.wali@parents.example.com", "siti.ibu@parents.example.com"]);
    const mail = testOutbox[0]!;
    expect(mail.subject).toBe(GUARDIAN_NOTICE_SUBJECT);
    expect(mail.text).toContain(`${env.APP_BASE_URL}${GUARDIAN_SIGN_IN_PATH}`);
    for (const hidden of ["Greeted two classmates", "Warm", "score", teacher.email]) expect(mail.text).not.toContain(hidden);

    await world.reset();
    await closePortalFixture();
    const second = await approvedOne();
    testOutbox.length = 0;
    expect((await publish(manager, second.report)).status).toBe(200);
    expect(testOutbox).toHaveLength(0);
  });

  it("still publishes when the mail cannot be sent", async () => {
    await openPortalToday();
    await addGuardian("Siti Ibu");
    const { report } = await approvedOne();
    const failing = spyOn(mailer, "sendMail").mockRejectedValue(new Error("smtp down"));

    const res = await publish(await signIn(coordinator, MANAGER), report);
    failing.mockRestore();

    expect(res.status).toBe(200);
    expect(res.body.data!.publication).toMatchObject({ number: 1 });
  });

  it("tells the coordinator a report can be published, and nobody else, and refuses what is not approved or is stale", async () => {
    await addGuardian("Siti Ibu");
    const { planId, report } = await approvedOne();
    const manager = await signIn(coordinator, MANAGER);

    expect((await getReport(manager, report.id)).body.data!.can_publish).toBe(true);
    expect((await getReport(await signIn(teacher, WRITER), report.id)).body.data!.can_publish).toBe(false);
    await reopenWeek(planId, WEEK_A);
    const stale = await publish(manager, report);
    expect(stale.body.errors).toBe(IepErrorMessage.REPORT_STALE);
    await prismaClient.iepReport.update({ where: { id: report.id }, data: { status: IepReportStatus.GENERATED } });
    expect((await publish(manager, report)).body.errors).toBe(IepErrorMessage.REPORT_NOT_APPROVED);
  });

  it("refuses a student with no active guardian, the same version twice, old versions, and anyone who is not a manager of the unit", async () => {
    await addGuardian("Gone", { is_active: false });
    const { report } = await approvedOne();
    const manager = await signIn(coordinator, MANAGER);
    expect((await publish(manager, report)).body.errors).toBe(IepErrorMessage.REPORT_NO_GUARDIAN);
    expect((await getReport(manager, report.id)).body.data!.can_publish).toBe(false);

    await addGuardian("Siti Ibu");
    expect((await publish(manager, report, { expected_version: 99 })).body.errors).toBe(IepErrorMessage.VERSION_CONFLICT);
    expect((await publish(manager, report, { expected_report_version_id: crypto.randomUUID() })).body.errors).toBe(IepErrorMessage.REPORT_VERSION_MISMATCH);
    expect((await publish(await signIn(teacher, WRITER), report)).status).toBe(403);
    expect((await publish(await signIn(director, DIRECTOR), report)).status).toBe(403);
    expect((await publish(await signIn(world.coordinatorSecondary, MANAGER, SECONDARY), report)).status).toBe(403);
    expect(await prismaClient.iepReportPublication.count({ where: { report_id: report.id } })).toBe(0);
    expect((await publish(manager, report)).status).toBe(200);
    expect((await publish(manager, (await getReport(manager, report.id)).body.data!)).body.errors).toBe(IepErrorMessage.REPORT_ALREADY_PUBLISHED);
  });

  it("supersedes the earlier publication when a new version is approved and published, and keeps the first", async () => {
    await addGuardian("Siti Ibu");
    const manager = await signIn(coordinator, MANAGER);
    const { planId, goalId, report: first } = await approvedOne();
    await publish(manager, first);
    await reopenWeek(planId, WEEK_A);
    await rewrite(planId, goalId, WEEK_A, 5);
    const cookie = await signIn(teacher, WRITER);
    const rebuilt = (await generate(planId, cookie, { expected_version: first.version })).body.data!;
    const approved = (await decide(manager, "coordinator", (await submit(cookie, rebuilt)).body.data!)).body.data!;

    const res = await publish(manager, approved);

    expect(res.body.data!.publication).toMatchObject({ number: 2, report_version: 2 });
    expect((await publications(manager, first.id)).body.data!.items.map((item) => [item.number, item.status, item.report_version])).toEqual([[2, "PUBLISHED", 2], [1, "SUPERSEDED", 1]]);
  });

  it("lists each publication with the guardians and who has read it, keeps a reader who left, and shows the date in the lists", async () => {
    const mother = await addGuardian("Siti Ibu", { is_primary: true });
    const left = await addGuardian("Dewi Bibi", { is_active: false });
    const { report } = await approvedOne();
    const manager = await signIn(coordinator, MANAGER);
    await publish(manager, report);
    const stored = await prismaClient.iepReportPublication.findFirstOrThrow({ where: { report_id: report.id } });
    await prismaClient.iepReportAcknowledgment.create({ data: { publication_id: stored.id, guardian_id: mother.id } });
    await prismaClient.iepReportAcknowledgment.create({ data: { publication_id: stored.id, guardian_id: left.id } });

    const res = await publications(await signIn(teacher, READER), report.id);

    expect(res.body.data!.items[0]!.guardians.map((guardian) => [guardian.full_name, guardian.acknowledged_at !== null])).toEqual([["Siti Ibu", true], ["Dewi Bibi", true]]);
    expect(JSON.stringify(res.body)).not.toContain("@parents.example.com");
    expect((await getReport(manager, report.id)).body.data!.publication).toMatchObject({ guardian_count: 1, acknowledged_count: 2 });
    expect((await listReports(await signIn(teacher, WRITER))).body.data!.items[0]!.published_at).not.toBeNull();
    expect((await queue(manager, `stage=${IepReviewStage.COORDINATOR}&queue=${IepReportQueue.APPROVED}`)).body.data!.items[0]!.published_at).not.toBeNull();
    expect((await publications(await signIn(other, READER), report.id)).status).toBe(403);
  });
});

describe("the review queue", () => {
  // Ana's plan of two weeks and Dee's of one week, both sent to the coordinator.
  async function sentReports() {
    const long = await plan("ana", teacher, 2, 2);
    const short = await plan("dee", other, 1, 1);
    const longReport = (await generate(long.planId, await signIn(teacher, WRITER))).body.data!;
    const shortReport = (await generate(short.planId, await signIn(other, WRITER))).body.data!;
    await submit(await signIn(teacher, WRITER), longReport);
    await submit(await signIn(other, WRITER), shortReport);
    return { longReport, shortReport };
  }

  it("lists what waits for the coordinator, and filters by type", async () => {
    await sentReports();
    const manager = await signIn(coordinator, MANAGER);

    const all = await queue(manager, `stage=${IepReviewStage.COORDINATOR}`);

    expect(all.body.data!.items.map((item) => item.student.full_name).sort()).toEqual(["Ana", "Dee"]);
    expect(all.body.data!.items[0]).toMatchObject({ status: IepReportStatus.COORDINATOR_REVIEW, report_type: IepReportType.PLAN });
    expect((await queue(manager, `stage=${IepReviewStage.COORDINATOR}&report_type=SEMESTER`)).body.data!.items).toEqual([]);
  });

  it("lists for the director only the longer plans that the coordinator approved", async () => {
    const { longReport, shortReport } = await sentReports();
    const manager = await signIn(coordinator, MANAGER);
    const waiting = await queue(await signIn(director, DIRECTOR), `stage=${IepReviewStage.DIRECTOR}`);
    await decide(manager, "coordinator", (await getReport(manager, longReport.id)).body.data!);
    await decide(manager, "coordinator", (await getReport(manager, shortReport.id)).body.data!);

    const after = await queue(await signIn(director, DIRECTOR), `stage=${IepReviewStage.DIRECTOR}`);

    expect(waiting.body.data!.items).toEqual([]);
    expect(after.body.data!.items.map((item) => item.student.full_name)).toEqual(["Ana"]);
  });

  it("lists the approved and the revision requested ones on request", async () => {
    const { longReport, shortReport } = await sentReports();
    const manager = await signIn(coordinator, MANAGER);
    await decide(manager, "coordinator", (await getReport(manager, shortReport.id)).body.data!);
    await decide(manager, "coordinator", (await getReport(manager, longReport.id)).body.data!, { command: IepReviewCommand.REQUEST_REVISION, comment: "More detail" });

    const approved = await queue(manager, `stage=${IepReviewStage.COORDINATOR}&queue=${IepReportQueue.APPROVED}`);
    const revision = await queue(manager, `stage=${IepReviewStage.COORDINATOR}&queue=${IepReportQueue.REVISION_REQUESTED}`);
    const all = await queue(manager, `stage=${IepReviewStage.COORDINATOR}&queue=${IepReportQueue.ALL}`);

    expect(approved.body.data!.items.map((item) => item.student.full_name)).toEqual(["Dee"]);
    expect(revision.body.data!.items.map((item) => item.student.full_name)).toEqual(["Ana"]);
    expect(all.body.data!.items).toHaveLength(2);
  });

  it("pages the queue, and refuses a bad stage, queue or size", async () => {
    await sentReports();
    const manager = await signIn(coordinator, MANAGER);

    const page = await queue(manager, `stage=${IepReviewStage.COORDINATOR}&size=1&page=2`);

    expect(page.body.data!.items).toHaveLength(1);
    expect(page.body.data!.paging).toMatchObject({ page: 2, size: 1, total: 2, total_pages: 2 });
    expect((await queue(manager, "stage=OWNER")).status).toBe(400);
    expect((await queue(manager, `stage=${IepReviewStage.COORDINATOR}&queue=SOON`)).status).toBe(400);
    expect((await queue(manager, `stage=${IepReviewStage.COORDINATOR}&size=${LIMITS.IEP_REPORT_SIZE_MAX + 1}`)).status).toBe(400);
    expect((await queue(manager, "")).status).toBe(400);
  });

  it("is for reviewers of the stage, and only within their unit", async () => {
    await sentReports();

    expect((await queue(await signIn(teacher, WRITER), `stage=${IepReviewStage.COORDINATOR}`)).status).toBe(403);
    expect((await queue(await signIn(coordinator, MANAGER), `stage=${IepReviewStage.DIRECTOR}`)).status).toBe(403);
    expect((await queue(await signIn(director, DIRECTOR), `stage=${IepReviewStage.COORDINATOR}`)).status).toBe(403);
    expect((await queue(await farDirector(), `stage=${IepReviewStage.DIRECTOR}&queue=${IepReportQueue.ALL}`)).body.data!.items).toEqual([]);
  });
});
