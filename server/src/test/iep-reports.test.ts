import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepCoverageStatus, IepErrorMessage, IepReviewCommand } from "../constants/iep";
import { IepReportStatus, IepReportType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { IepCoverageResponse, IepReportResponse } from "../model/iep-report-model";
import { addDays } from "../utils/date";
import { DIRECTOR, iepWorld, MANAGER, READER, WRITER } from "./iep-world";
import type { TestPerson } from "./test-utils";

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
const submit = (cookie: string, report: IepReportResponse) =>
  call<IepReportResponse>("POST", `/api/iep/reports/${report.id}/submit`, cookie, { expected_version: report.version, expected_report_version_id: report.current.id });
const decide = (cookie: string, stage: "coordinator" | "director", report: IepReportResponse, over: Record<string, unknown> = {}) =>
  call<IepReportResponse>("POST", `/api/iep/reports/${report.id}/${stage}-decision`, cookie, { command: IepReviewCommand.APPROVE, expected_version: report.version, expected_report_version_id: report.current.id, ...over });
const coverage = (planId: string, cookie: string) => call<IepCoverageResponse>("GET", `/api/iep/plans/${planId}/coverage`, cookie);

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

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
