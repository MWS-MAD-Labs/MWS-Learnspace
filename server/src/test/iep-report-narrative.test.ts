import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { IepNarrativeErrorMessage, ReviewBlock, type ReviewKind } from "../constants/iep-narrative";
import { prismaClient } from "../lib/prisma";
import { awaitingReportIds } from "../service/iep-report-review-service";
import { phaseSelect, ReviewChainService } from "../service/review-chain-service";
import { parseIsoDate } from "../utils/date";
import type { IepReportNarrativeResponse } from "../model/iep-report-narrative-model";
import { Permission } from "../permissions";
import { iepWorld, MANAGER, DIRECTOR, WEEK_NOTES, WRITER } from "./iep-world";
import { type TestPerson, seedPhoto } from "./test-utils";

const world = iepWorld("rn");
const { api, signIn, call, teacherOne: teacher, coordinator, coordinatorTwo, director } = world;

const W1 = "2026-09-07";
const W2 = "2026-09-14";
const ADMIN = [Permission.USE, Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];
const PARTS = ["NARRATIVE", "GOAL_NOTES", "RECOMMENDATIONS"];

beforeAll(() => world.setup());
afterAll(() => world.teardown());

const userId = async (who: TestPerson) => (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: who.sub } })).id;
const entry = (goalId: string) => ({ goal_id: goalId, expected_goal_lifecycle_version: 1, score: 3, achievement_confirmed: false, strategy_support: "Picture cards", response_outcome: "Greeted two classmates" });

// A week of Ana with its evidence submitted: the system builds its weekly report from it.
async function week(start: string) {
  const { planId, design } = await api.readyPlan("ana", teacher, { period_start: start });
  const cookie = await signIn(teacher, WRITER);
  const body = { week_starting: start, expected_version: 0, entries: [entry(design.goals[0]!.id)], ...WEEK_NOTES };
  expect((await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body)).status).toBe(200);
  await seedPhoto(planId, body.week_starting);
  expect((await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: 1 })).status).toBe(200);
  // A plan of one week counts as the last week of its month, which the submit asks the notes of the month for. These tests write the cards of the
  // month themselves, so the notes are taken off before the coordinator approves the week, which would fill and finish the cards from them.
  await prismaClient.iepWeeklyEvidence.updateMany({ where: { plan_id: planId, week_starting: parseIsoDate(start) }, data: { month_observation: null, month_recommendations: [] } });
  // The weekly report is approved with the results of its week, which the coordinator approves.
  const sent = await prismaClient.iepWeeklyEvidence.findFirstOrThrow({ where: { plan_id: planId, week_starting: parseIsoDate(start) }, select: { student_id: true } });
  const decided = await call("POST", "/api/iep/week-review/decision", await signIn(coordinator, MANAGER), { week_starting: start, student_ids: [sent.student_id], decision: "APPROVE" });
  expect(decided.status).toBe(200);
  const report = await prismaClient.iepReport.findFirstOrThrow({ where: { plan_id: planId }, select: { id: true } });
  return { planId, reportId: report.id };
}

const path = (reportId: string, rest = "") => `/api/iep/reports/${reportId}/narrative${rest}`;
const read = async (reportId: string, who: TestPerson, permissions: Permission[]) => (await call<IepReportNarrativeResponse>("GET", path(reportId), await signIn(who, permissions))).body.data!;
const asTeacher = async (reportId: string) => read(reportId, teacher, WRITER);
const write = async (reportId: string, part: string, value: unknown) => {
  const section = (await asTeacher(reportId)).sections.find((row) => row.part === part)!;
  return call<IepReportNarrativeResponse>("PUT", path(reportId, `/sections/${part}`), await signIn(teacher, WRITER), { expected_version: section.version, value });
};
const done = async (reportId: string, part: string) => {
  const section = (await asTeacher(reportId)).sections.find((row) => row.part === part)!;
  return call<IepReportNarrativeResponse>("POST", path(reportId, `/sections/${part}/done`), await signIn(teacher, WRITER), { expected_version: section.version });
};
const doneAll = async (reportId: string) => {
  let last = { status: 0 } as { status: number };
  for (const part of PARTS) last = await done(reportId, part);
  return last;
};
const decide = async (reportId: string, who: TestPerson, permissions: Permission[], command: string, comment = "") => {
  const narrative = await read(reportId, who, permissions);
  return call<IepReportNarrativeResponse>("POST", path(reportId, "/decision"), await signIn(who, permissions), { command, comment, expected_version: narrative.version });
};
const COORD = MANAGER;
const anaUnit = async () => (await prismaClient.student.findUniqueOrThrow({ where: { id: world.id("ana") }, select: { class: { select: { grade: { select: { unit_id: true } } } } } })).class!.grade.unit_id!;
// What Report Setup warns about for a kind in the unit of Ana, and whether a report waits for a person.
const waitingInSetup = async (kind: ReviewKind) => {
  const unitId = await anaUnit();
  const unit = await prismaClient.unit.findUniqueOrThrow({ where: { id: unitId }, select: { review_phases: phaseSelect } });
  const { missing, waiting } = ReviewChainService.chains(unit.review_phases, (await ReviewChainService.gapsOf([unitId])).get(unitId)).find((row) => row.kind === kind)!;
  return { missing, waiting };
};
const awaits = async (who: TestPerson, permissions: Permission[], reportId: string) => (await awaitingReportIds(await world.principal(who, permissions))).includes(reportId);
const setPhases = async (kind: string, phases: string[][]) => {
  return call("PUT", `/api/units/${await anaUnit()}/review-chain`, await signIn(world.coordinatorWide, ADMIN), { kind, phases: phases.map((reviewer_ids) => ({ reviewer_ids })) });
};

describe("the narrative of an IEP report: cards, phases of the unit, and approval", () => {
  // The approved week made a monthly report: it is the one reviewed here, since a weekly report is approved with the plan of its week.
  let first: { planId: string; reportId: string };
  const writeAll = async (reportId: string) => {
    expect((await write(reportId, "NARRATIVE", "A good month.")).status).toBe(200);
    return doneAll(reportId);
  };
  const monthly = () => prismaClient.iepReport.findFirstOrThrow({ where: { student_id: world.id("ana"), report_type: "MONTHLY" }, select: { id: true, status: true } });

  it("has no narrative for a weekly report, which is approved with the plan of its week", async () => {
    first = await week(W1);
    expect((await prismaClient.iepReport.findUniqueOrThrow({ where: { id: first.reportId }, select: { status: true, delivery_state: true } }))).toEqual({ status: "APPROVED", delivery_state: "SCHEDULED" });
    expect((await call("GET", path(first.reportId), await signIn(teacher, WRITER))).status).toBe(409);
    expect((await call("PUT", path(first.reportId, "/sections/STRENGTHS"), await signIn(teacher, WRITER), { expected_version: 1, value: "x" })).status).toBe(409);
    expect((await call("POST", path(first.reportId, "/decision"), await signIn(coordinator, MANAGER), { command: "APPROVE", comment: "", expected_version: 1 })).status).toBe(409);
  });

  it("keeps the narrative and the recommendations of a summary in its latest version, and the notes of the goals in the reports that have goals", async () => {
    // The approved week made a monthly report; the cards are written on it before it can be sent.
    const month = await monthly();
    const narrative = await asTeacher(month.id);
    expect(narrative).toMatchObject({ kind: "IEP_MONTHLY", status: "DRAFT" });
    expect(narrative.sections.map((row) => row.part)).toEqual(["NARRATIVE", "GOAL_NOTES", "RECOMMENDATIONS"]);
    expect((await write(month.id, "NARRATIVE", "A good month.")).status).toBe(200);
    expect((await write(month.id, "RECOMMENDATIONS", ["Read together every day."])).status).toBe(200);
    const snapshot = (await prismaClient.iepReportVersion.findFirstOrThrow({ where: { report_id: month.id }, orderBy: { version_number: "desc" }, select: { snapshot: true } })).snapshot as { narrative: string; recommendations: string[] };
    expect([snapshot.narrative, snapshot.recommendations]).toEqual(["A good month.", ["Read together every day."]]);
    expect((await asTeacher(month.id)).sections.map((row) => row.value)).toEqual(["A good month.", [], ["Read together every day."]]);
    expect((await write(month.id, "RECOMMENDATIONS", [""])).status).toBe(400);
    expect((await call("PUT", path(month.id, "/sections/STRENGTHS"), await signIn(teacher, WRITER), { expected_version: 1, value: "x" })).status).toBe(400);
    // An empty narrative cannot be done. With every card done it is sent, though the unit has no phases for monthly reports, and waits for them.
    expect((await write(month.id, "NARRATIVE", "")).status).toBe(200);
    expect((await done(month.id, "NARRATIVE")).status).toBe(409);
    await write(month.id, "NARRATIVE", "A good month.");
    expect((await done(month.id, "NARRATIVE")).status).toBe(200);
    expect((await done(month.id, "GOAL_NOTES")).status).toBe(200);
    expect((await done(month.id, "RECOMMENDATIONS")).status).toBe(200);
    expect(await asTeacher(month.id)).toMatchObject({ status: "EDITOR_REVIEW", report_status: "EDITOR_REVIEW", can_decide: false, review: { phases: [], phase: 0, blocked: "NO_PHASES" } });
    const nobody = await decide(month.id, coordinator, COORD, "APPROVE");
    expect([nobody.status, nobody.body.errors]).toEqual([409, IepNarrativeErrorMessage.NO_REVIEWERS]);
    expect(await waitingInSetup("IEP_MONTHLY")).toEqual({ missing: ReviewBlock.NO_PHASES, waiting: [{ month: "2026-09", count: 1 }] });
  });
  it("keeps a report of another student out of reach of people who are not its reviewers", async () => {
    const other = await monthly();
    expect((await call("GET", path(other.id), await signIn(world.teacherTwo, WRITER))).status).toBe(403);
    expect((await call("GET", path("00000000-0000-4000-8000-000000000000"), await signIn(teacher, WRITER))).status).toBe(404);
  });

  it("goes on by itself through the phases of the unit once they are set, the last one the sign-off", async () => {
    const month = await monthly();
    // Only the SE teacher of the student writes.
    expect((await call("PUT", path(month.id, "/sections/NARRATIVE"), await signIn(coordinator, MANAGER), { expected_version: 1, value: "x" })).status).toBe(403);
    // A person exists for Learnspace once they have used it.
    for (const [who, permissions] of [[coordinator, COORD], [coordinatorTwo, COORD], [director, DIRECTOR]] as const) await call("GET", path(month.id), await signIn(who, permissions));
    const [coordinatorId, coordinatorTwoId, directorId] = [await userId(coordinator), await userId(coordinatorTwo), await userId(director)];
    expect((await setPhases("IEP_MONTHLY", [[coordinatorId, coordinatorTwoId], [directorId]])).status).toBe(200);
    // The teacher does nothing: the report sent before waits in the first phase now.
    expect(await asTeacher(month.id)).toMatchObject({ status: "EDITOR_REVIEW", review: { phase: 0, blocked: null, phases: [{ name: "Editor Review" }, { name: "Principal Sign-off" }] }, report_status: "EDITOR_REVIEW" });
    expect(await waitingInSetup("IEP_MONTHLY")).toEqual({ missing: null, waiting: [] });
    expect([await awaits(coordinator, COORD, month.id), await awaits(director, DIRECTOR, month.id)]).toEqual([true, false]);
    expect((await write(month.id, "NARRATIVE", "Late")).status).toBe(409);
    // Only a reviewer of the phase decides, and the phase passes only when both approved, and nobody approves twice.
    expect((await decide(month.id, teacher, WRITER, "APPROVE")).status).toBe(403);
    expect((await decide(month.id, director, DIRECTOR, "APPROVE")).status).toBe(403);
    expect((await decide(month.id, coordinator, COORD, "APPROVE")).status).toBe(200);
    expect((await decide(month.id, coordinator, COORD, "APPROVE")).status).toBe(409);
    expect((await decide(month.id, coordinatorTwo, COORD, "APPROVE")).status).toBe(200);
    expect((await read(month.id, director, DIRECTOR)).review.phase).toBe(1);
    expect([await awaits(coordinator, COORD, month.id), await awaits(director, DIRECTOR, month.id)]).toEqual([false, true]);
    // The sign-off asks iep.approve of whoever is set to give it: without it nobody may sign off, and the report waits.
    const lost = await decide(month.id, director, COORD, "APPROVE");
    expect([lost.status, lost.body.errors]).toEqual([409, IepNarrativeErrorMessage.NO_SIGN_OFF]);
    expect((await decide(month.id, director, DIRECTOR, "APPROVE")).status).toBe(200);
    expect(await asTeacher(month.id)).toMatchObject({ status: "APPROVED", report_status: "APPROVED" });
    const trail = await call<{ decision: string; phase: number | null }[]>("GET", path(month.id, "/reviews"), await signIn(teacher, WRITER));
    expect(trail.body.data!.map((row) => [row.decision, row.phase])).toEqual([["APPROVED", 1], ["APPROVED", 0], ["APPROVED", 0], ["SUBMITTED", null]]);
  });

  it("goes back to the writer on a revision from any reviewer: cards open and approvals gone", async () => {
    await week(W2);
    const month = await monthly();
    // The monthly report of the test before is approved; the week makes it stale and builds it again as a draft.
    expect(month.status).toBe("GENERATED");
    expect((await writeAll(month.id)).status).toBe(200);
    expect((await decide(month.id, coordinatorTwo, COORD, "REQUEST_REVISION")).status).toBe(400);
    expect((await decide(month.id, coordinatorTwo, COORD, "REQUEST_REVISION", "Say more.")).status).toBe(200);
    expect(await asTeacher(month.id)).toMatchObject({ status: "REVISION_REQUESTED", review: { phase: null }, report_status: "REVISION_REQUESTED" });
    expect((await asTeacher(month.id)).sections.every((row) => !row.done && row.can_write)).toBe(true);
    expect(await prismaClient.iepNarrativeApproval.count({ where: { narrative: { report_id: month.id } } })).toBe(0);
  });

  it("starts again from the first phase that changed, and keeps what was approved before it", async () => {
    const month = await monthly();
    const [coordinatorId, coordinatorTwoId, directorId] = [await userId(coordinator), await userId(coordinatorTwo), await userId(director)];
    const approvals = () => prismaClient.iepNarrativeApproval.count({ where: { narrative: { report_id: month.id } } });
    expect((await writeAll(month.id)).status).toBe(200);
    expect((await setPhases("IEP_MONTHLY", [[coordinatorId], [directorId]])).status).toBe(200);
    expect((await decide(month.id, coordinator, COORD, "APPROVE")).status).toBe(200);
    expect([(await asTeacher(month.id)).review.phase, await approvals()]).toEqual([1, 1]);
    // The first phase stays as it was, so its approval does too.
    expect((await setPhases("IEP_MONTHLY", [[coordinatorId], [coordinatorTwoId], [directorId]])).status).toBe(200);
    expect([(await asTeacher(month.id)).review.phase, await approvals()]).toEqual([1, 1]);
    expect((await setPhases("IEP_MONTHLY", [[coordinatorTwoId], [directorId]])).status).toBe(200);
    expect([(await asTeacher(month.id)).review.phase, await approvals()]).toEqual([0, 0]);
  });

  it("waits at the sign-off while nobody is set to give it, and never ends approved without it", async () => {
    const month = await monthly();
    const { id } = await prismaClient.unitReviewPhase.findFirstOrThrow({ where: { kind: "IEP_MONTHLY", position: 1, reviewers: { some: { user_id: await userId(director) } } }, select: { id: true } });
    // Phases saved before the sign-off was asked for: a lone review.
    await prismaClient.unitReviewPhase.delete({ where: { id } });
    expect((await decide(month.id, coordinatorTwo, COORD, "APPROVE")).status).toBe(200);
    expect(await asTeacher(month.id)).toMatchObject({ status: "EDITOR_REVIEW", report_status: "EDITOR_REVIEW", review: { phase: 1, blocked: "NO_SIGN_OFF" } });
    expect(await prismaClient.iepReport.findUniqueOrThrow({ where: { id: month.id }, select: { delivery_state: true, send_on: true } })).toEqual({ delivery_state: null, send_on: null });
    const early = await decide(month.id, director, DIRECTOR, "APPROVE");
    expect([early.status, early.body.errors]).toEqual([409, IepNarrativeErrorMessage.NO_SIGN_OFF]);
    expect(await waitingInSetup("IEP_MONTHLY")).toEqual({ missing: ReviewBlock.NO_SIGN_OFF, waiting: [{ month: "2026-09", count: 1 }] });
    // The sign-off is set: the review given stays, and the principal has it.
    expect((await setPhases("IEP_MONTHLY", [[await userId(coordinatorTwo)], [await userId(director)]])).status).toBe(200);
    expect(await asTeacher(month.id)).toMatchObject({ status: "EDITOR_REVIEW", review: { phase: 1, blocked: null } });
    expect((await decide(month.id, director, DIRECTOR, "APPROVE")).status).toBe(200);
    expect(await asTeacher(month.id)).toMatchObject({ status: "APPROVED", report_status: "APPROVED" });
  });

  it("keeps whoever supports the student from reviewing the report, also with the permission and a place in the phase", async () => {
    const month = await monthly();
    const both = [...new Set([...WRITER, ...MANAGER])];
    await call("GET", path(month.id), await signIn(teacher, both));
    const [teacherId, directorId] = [await userId(teacher), await userId(director)];
    await prismaClient.iepNarrative.updateMany({ where: { report_id: month.id }, data: { status: "EDITOR_REVIEW", review_phase: 0 } });
    await prismaClient.iepReport.update({ where: { id: month.id }, data: { status: "EDITOR_REVIEW" } });
    expect((await setPhases("IEP_MONTHLY", [[teacherId], [directorId]])).status).toBe(200);
    expect(await read(month.id, teacher, both)).toMatchObject({ can_decide: false, review: { phase: 0, blocked: "NO_REVIEWER_LEFT", phases: [{ reviewers: [] }, {}] } });
    const own = await decide(month.id, teacher, both, "APPROVE");
    expect([own.status, own.body.errors]).toEqual([403, IepNarrativeErrorMessage.WRITER_CANNOT_REVIEW]);
    expect(await awaits(teacher, both, month.id)).toBe(false);
    // With another reviewer beside them the phase waits only for the other.
    expect((await setPhases("IEP_MONTHLY", [[teacherId, await userId(coordinator)], [directorId]])).status).toBe(200);
    expect((await decide(month.id, coordinator, COORD, "APPROVE")).status).toBe(200);
    expect((await asTeacher(month.id)).review.phase).toBe(1);
  });
});
