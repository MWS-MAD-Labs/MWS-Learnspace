import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { prismaClient } from "../lib/prisma";
import type { IepReportNarrativeResponse } from "../model/iep-report-narrative-model";
import { Permission } from "../permissions";
import { iepWorld, MANAGER, DIRECTOR, WEEK_NOTES, WRITER } from "./iep-world";
import { type TestPerson, seedPhoto } from "./test-utils";

const world = iepWorld("rn");
const { api, signIn, call, teacherOne: teacher, coordinator, coordinatorTwo, director } = world;

const W1 = "2026-09-07";
const W2 = "2026-09-14";
const ADMIN = [Permission.USE, Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];
const NOTES = { STRENGTHS: "Warm and eager", CHALLENGES: "A reminder at the door", SPECIAL_NOTE: "", HOME_SCHOOL_POINTS: ["Practise at home"] };
const PARTS = Object.keys(NOTES) as (keyof typeof NOTES)[];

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
// A week that is submitted goes to review at once when the unit has reviewers; the writer pulls it back to write its cards.
const pullBack = async (reportId: string) => {
  if ((await asTeacher(reportId)).status !== "EDITOR_REVIEW") return;
  expect((await call("POST", path(reportId, "/sections/STRENGTHS/reopen"), await signIn(teacher, WRITER))).status).toBe(200);
};
const decide = async (reportId: string, who: TestPerson, permissions: Permission[], command: string, comment = "") => {
  const narrative = await read(reportId, who, permissions);
  return call<IepReportNarrativeResponse>("POST", path(reportId, "/decision"), await signIn(who, permissions), { command, comment, expected_version: narrative.version });
};
const COORD = MANAGER;
const setPhases = async (kind: string, phases: string[][]) => {
  const ana = await prismaClient.student.findUniqueOrThrow({ where: { id: world.id("ana") }, select: { class: { select: { grade: { select: { unit_id: true } } } } } });
  return call("PUT", `/api/units/${ana.class!.grade.unit_id}/review-chain`, await signIn(world.coordinatorWide, ADMIN), { kind, phases: phases.map((reviewer_ids) => ({ reviewer_ids })) });
};

describe("the narrative of an IEP report: cards, phases of the unit, and approval", () => {
  it("keeps the four texts of a week in its evidence, waits with no reviewers, and goes through the phases once there are some", async () => {
    const first = await week(W1);
    const narrative = await asTeacher(first.reportId);
    expect(narrative).toMatchObject({ kind: "IEP_WEEKLY", status: "DRAFT", version: 0, blocked: false });
    expect(narrative.sections.map((row) => row.part)).toEqual(PARTS);
    // The words are the ones of the evidence.
    expect(narrative.sections.find((row) => row.part === "STRENGTHS")!.value).toBe("Warm and eager");
    expect(narrative.sections.every((row) => row.can_write && !row.done)).toBe(true);
    // Only the SE teacher of the student writes.
    expect((await call("PUT", path(first.reportId, "/sections/STRENGTHS"), await signIn(coordinator, MANAGER), { expected_version: 1, value: "x" })).status).toBe(403);
    expect((await call("PUT", path(first.reportId, "/sections/NARRATIVE"), await signIn(teacher, WRITER), { expected_version: 1, value: "x" })).status).toBe(400);
    expect((await write(first.reportId, "STRENGTHS", "x".repeat(5000))).status).toBe(400);
    // A card that is changed shows in the evidence and in the weekly report.
    expect((await write(first.reportId, "STRENGTHS", "Brave and kind")).status).toBe(200);
    const evidence = await prismaClient.iepWeeklyEvidence.findFirstOrThrow({ where: { plan_id: first.planId }, select: { strengths: true, status: true } });
    expect(evidence).toEqual({ strengths: "Brave and kind", status: "SUBMITTED" });
    const snapshot = (await prismaClient.iepReportVersion.findFirstOrThrow({ where: { report_id: first.reportId }, orderBy: { version_number: "desc" }, select: { snapshot: true } })).snapshot as { week_notes: { strengths: string }[] };
    expect(snapshot.week_notes[0]!.strengths).toBe("Brave and kind");
    // A card with nothing in it cannot be done.
    expect((await write(first.reportId, "CHALLENGES", "")).status).toBe(200);
    expect((await done(first.reportId, "CHALLENGES")).status).toBe(409);
    await write(first.reportId, "CHALLENGES", NOTES.CHALLENGES);
    // Every card done, and the unit has no reviewers for the weekly report: it waits.
    expect((await doneAll(first.reportId)).status).toBe(409);
    expect(await asTeacher(first.reportId)).toMatchObject({ status: "DRAFT", blocked: true });
    // Reviewers are set: the phase has two, and the second phase one.
    // A person exists for Learnspace once they have used it.
    for (const [who, permissions] of [[coordinator, COORD], [coordinatorTwo, COORD], [director, DIRECTOR]] as const) await call("GET", path(first.reportId), await signIn(who, permissions));
    const [coordinatorId, coordinatorTwoId, directorId] = [await userId(coordinator), await userId(coordinatorTwo), await userId(director)];
    expect((await setPhases("IEP_WEEKLY", [[coordinatorId, coordinatorTwoId], [directorId]])).status).toBe(200);
    // Marking a done card again sends it.
    expect((await done(first.reportId, "STRENGTHS")).status).toBe(200);
    expect(await asTeacher(first.reportId)).toMatchObject({ status: "EDITOR_REVIEW", blocked: false, review: { phase: 0 }, report_status: "EDITOR_REVIEW" });
    // While it is with the reviewers nothing is written.
    expect((await write(first.reportId, "STRENGTHS", "Late")).status).toBe(409);
    // Only a reviewer of the phase decides.
    expect((await decide(first.reportId, teacher, WRITER, "APPROVE")).status).toBe(403);
    expect((await decide(first.reportId, director, DIRECTOR, "APPROVE")).status).toBe(403);
    expect((await read(first.reportId, coordinator, COORD)).can_decide).toBe(true);
    expect((await read(first.reportId, director, DIRECTOR)).can_decide).toBe(false);
    // The phase passes only when both approved, and nobody approves twice.
    expect((await decide(first.reportId, coordinator, COORD, "APPROVE")).status).toBe(200);
    expect(await read(first.reportId, coordinator, COORD)).toMatchObject({ status: "EDITOR_REVIEW", can_decide: false, review: { phase: 0 } });
    expect((await decide(first.reportId, coordinator, COORD, "APPROVE")).status).toBe(409);
    expect((await decide(first.reportId, coordinatorTwo, COORD, "APPROVE")).status).toBe(200);
    expect((await read(first.reportId, director, DIRECTOR)).review.phase).toBe(1);
    expect((await decide(first.reportId, coordinator, COORD, "APPROVE")).status).toBe(403);
    // The last phase approves the narrative and the report, and schedules the report for the guardians.
    expect((await decide(first.reportId, director, DIRECTOR, "APPROVE")).status).toBe(200);
    expect(await asTeacher(first.reportId)).toMatchObject({ status: "APPROVED", report_status: "APPROVED" });
    expect(await prismaClient.iepReport.findUniqueOrThrow({ where: { id: first.reportId }, select: { status: true, delivery_state: true } })).toEqual({ status: "APPROVED", delivery_state: "SCHEDULED" });
    const trail = await call<{ decision: string; phase: number | null }[]>("GET", path(first.reportId, "/reviews"), await signIn(teacher, WRITER));
    expect(trail.body.data!.map((row) => [row.decision, row.phase])).toEqual([["APPROVED", 1], ["APPROVED", 0], ["APPROVED", 0], ["SUBMITTED", null]]);
  });

  it("goes back to the writer on a revision from any reviewer: cards open, approvals gone, the week of the evidence open again", async () => {
    const second = await week(W2);
    await pullBack(second.reportId);
    await write(second.reportId, "STRENGTHS", "Second week");
    // The other cards stay done when one is pulled back, so marking that one sends it again.
    expect((await done(second.reportId, "STRENGTHS")).status).toBe(200);
    expect((await read(second.reportId, coordinator, COORD)).review.phase).toBe(0);
    expect((await decide(second.reportId, coordinator, COORD, "APPROVE")).status).toBe(200);
    // A reason is needed to send it back.
    expect((await decide(second.reportId, coordinatorTwo, COORD, "REQUEST_REVISION")).status).toBe(400);
    expect((await decide(second.reportId, coordinatorTwo, COORD, "REQUEST_REVISION", "Say more.")).status).toBe(200);
    expect(await asTeacher(second.reportId)).toMatchObject({ status: "REVISION_REQUESTED", review: { phase: null }, report_status: "REVISION_REQUESTED" });
    expect((await asTeacher(second.reportId)).sections.every((row) => !row.done && row.can_write)).toBe(true);
    expect(await prismaClient.iepNarrativeApproval.count({ where: { narrative: { report_id: second.reportId } } })).toBe(0);
    expect((await prismaClient.iepWeeklyEvidence.findFirstOrThrow({ where: { plan_id: second.planId }, select: { status: true } })).status).toBe("DRAFT");
    // The writer fixes it, submits the week again, and sends the narrative again, to start from the first phase.
    expect((await write(second.reportId, "STRENGTHS", "Second week, more")).status).toBe(200);
    const cookie = await signIn(teacher, WRITER);
    const current = await call<{ version: number }>("GET", `/api/iep/plans/${second.planId}/evidence?week_starting=${W2}`, cookie);
    const body = { week_starting: W2, expected_version: current.body.data!.version, entries: [entry((await prismaClient.iepGoal.findFirstOrThrow({ where: { plan_id: second.planId }, select: { id: true } })).id)], ...WEEK_NOTES, strengths: "Second week, more" };
    expect((await call("PUT", `/api/iep/plans/${second.planId}/evidence`, cookie, body)).status).toBe(200);
    await seedPhoto(second.planId, body.week_starting);
    expect((await call("POST", `/api/iep/plans/${second.planId}/evidence/submit`, cookie, { ...body, expected_version: body.expected_version + 1 })).status).toBe(200);
    expect((await doneAll(second.reportId)).status).toBe(200);
    expect(await read(second.reportId, coordinator, COORD)).toMatchObject({ status: "EDITOR_REVIEW", review: { phase: 0 }, can_decide: true });
    // The writer pulls it back while it waits: a draft again with no approvals.
    const pulled = await call<IepReportNarrativeResponse>("POST", path(second.reportId, "/sections/STRENGTHS/reopen"), await signIn(teacher, WRITER));
    expect(pulled.body.data).toMatchObject({ status: "DRAFT", report_status: "GENERATED" });
    expect(pulled.body.data!.sections.find((row) => row.part === "STRENGTHS")!.done).toBe(false);
  });

  it("keeps a report of another student out of reach of people who are not its reviewers", async () => {
    const other = await prismaClient.iepReport.findFirstOrThrow({ where: { student: { nick_name: "ana" } }, select: { id: true } });
    expect((await call("GET", path(other.id), await signIn(world.teacherTwo, WRITER))).status).toBe(403);
    expect((await call("GET", path("00000000-0000-4000-8000-000000000000"), await signIn(teacher, WRITER))).status).toBe(404);
  });

  it("keeps the narrative and the recommendations of a summary in its latest version, and the notes of the goals in the reports that have goals", async () => {
    // The approved week made a monthly report; the cards are written on it before it can be sent.
    const monthly = await prismaClient.iepReport.findFirstOrThrow({ where: { student: { nick_name: "ana" }, report_type: "MONTHLY" }, select: { id: true } });
    const narrative = await asTeacher(monthly.id);
    expect(narrative).toMatchObject({ kind: "IEP_MONTHLY", status: "DRAFT" });
    expect(narrative.sections.map((row) => row.part)).toEqual(["NARRATIVE", "GOAL_NOTES", "RECOMMENDATIONS"]);
    expect((await write(monthly.id, "NARRATIVE", "A good month.")).status).toBe(200);
    expect((await write(monthly.id, "RECOMMENDATIONS", ["Read together every day."])).status).toBe(200);
    const snapshot = (await prismaClient.iepReportVersion.findFirstOrThrow({ where: { report_id: monthly.id }, orderBy: { version_number: "desc" }, select: { snapshot: true } })).snapshot as { narrative: string; recommendations: string[] };
    expect([snapshot.narrative, snapshot.recommendations]).toEqual(["A good month.", ["Read together every day."]]);
    expect((await asTeacher(monthly.id)).sections.map((row) => row.value)).toEqual(["A good month.", [], ["Read together every day."]]);
    expect((await write(monthly.id, "RECOMMENDATIONS", [""])).status).toBe(400);
    expect((await call("PUT", path(monthly.id, "/sections/STRENGTHS"), await signIn(teacher, WRITER), { expected_version: 1, value: "x" })).status).toBe(400);
    // An empty narrative cannot be done, and with every card done it waits for reviewers the unit has not set for monthly reports.
    expect((await write(monthly.id, "NARRATIVE", "")).status).toBe(200);
    expect((await done(monthly.id, "NARRATIVE")).status).toBe(409);
    await write(monthly.id, "NARRATIVE", "A good month.");
    expect((await done(monthly.id, "NARRATIVE")).status).toBe(200);
    expect((await done(monthly.id, "GOAL_NOTES")).status).toBe(200);
    expect((await done(monthly.id, "RECOMMENDATIONS")).status).toBe(409);
    expect(await asTeacher(monthly.id)).toMatchObject({ status: "DRAFT", blocked: true });
  });
});
