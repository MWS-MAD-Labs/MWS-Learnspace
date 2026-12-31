import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { IepProgramCommand, IepProgramSection } from "../constants/iep-program";
import { IepNarrativeErrorMessage, ReviewBlock, ReviewKind, WaitingAct, WaitingRole } from "../constants/iep-narrative";
import { prismaClient } from "../lib/prisma";
import type { IepReportTrackerResponse, WaitingIepReportResponse } from "../model/iep-report-tracker-model";
import type { IepQueueCountsResponse } from "../model/iep-model";
import type { IepReportNarrativeResponse } from "../model/iep-report-narrative-model";
import { Permission } from "../permissions";
import { parseIsoDate } from "../utils/date";
import { DIRECTOR, iepWorld, MANAGER, PRIMARY, READER, SECONDARY, WEEK_NOTES, WRITER } from "./iep-world";
import { seedPhoto, type TestPerson } from "./test-utils";

const world = iepWorld("tk");
const { api, call, signIn, teacherOne: teacher, teacherTwo, coordinator, coordinatorTwo, coordinatorSecondary, director } = world;
const setter = world.people.create("tk-setup");
const SETUP = [Permission.USE, Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];
const WEEK = "2026-09-07";
const PORTAL = "tk-portal";

const tracker = async (who: TestPerson, permissions: Permission[], search: string, unit = PRIMARY) => call<IepReportTrackerResponse>("GET", `/api/iep/report-tracker?${search}`, await signIn(who, permissions, unit));
const ana = async (who: TestPerson, permissions: Permission[], search: string) => (await tracker(who, permissions, search)).body.data!.items.find((item) => item.student.full_name === "Ana")!.report;
const waiting = async (who: TestPerson, permissions: Permission[]) => (await call<WaitingIepReportResponse[]>("GET", "/api/iep/report-waiting", await signIn(who, permissions))).body.data!;
const queued = async (who: TestPerson, permissions: Permission[]) => (await call<IepQueueCountsResponse>("GET", "/api/iep/queue-counts", await signIn(who, permissions))).body.data!.waiting;
const userId = async (who: TestPerson, permissions: Permission[]) => {
  await call("GET", "/api/iep/students", await signIn(who, permissions));
  return (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: who.sub } })).id;
};
const setPhases = async (kind: ReviewKind, ...phases: string[][]) => {
  const unit = await prismaClient.unit.findFirstOrThrow({ where: { central_id: PRIMARY }, select: { id: true } });
  expect((await call("PUT", `/api/units/${unit.id}/review-chain`, await signIn(setter, SETUP), { kind, phases: phases.map((reviewer_ids) => ({ reviewer_ids })) })).status).toBe(200);
};
const decideWeek = async (decision: string, note?: string) => call("POST", "/api/iep/week-review/decision", await signIn(coordinator, MANAGER), { week_starting: WEEK, student_ids: [world.id("ana")], decision, ...(note ? { note } : {}) });

beforeAll(async () => {
  await world.setup();
  // The notes of September had to be finished before the tests run, those of November not yet.
  await prismaClient.guardianAccessPeriod.deleteMany({ where: { name: PORTAL } });
});
afterAll(async () => {
  await prismaClient.unitReviewPhase.deleteMany({ where: { unit: { central_id: PRIMARY } } });
  await prismaClient.guardianAccessPeriod.deleteMany({ where: { name: PORTAL } });
  await world.teardown();
});

describe("who may look at the tracker of the IEP", () => {
  it("is for those who write or decide, each with their own students", async () => {
    const names = async (who: TestPerson, permissions: Permission[], unit = PRIMARY) => (await tracker(who, permissions, "month=2026-09", unit)).body.data!.items.map((item) => item.student.full_name).sort();
    expect((await tracker(world.noIep, [Permission.USE], "month=2026-09")).status).toBe(403);
    expect((await tracker(world.noIep, READER, "month=2026-09")).status).toBe(403);
    expect((await call("GET", "/api/iep/report-waiting", await signIn(world.noIep, READER))).status).toBe(403);
    expect(await names(teacher, WRITER)).toEqual(["Ana"]);
    expect(await names(teacherTwo, WRITER)).toEqual(["Bo", "Dee"]);
    expect(await names(coordinator, MANAGER)).toEqual(["Ana", "Cy", "Dee"]);
    expect(await names(director, DIRECTOR)).toEqual(["Ana", "Cy", "Dee"]);
    expect(await names(coordinatorSecondary, MANAGER, SECONDARY)).toEqual(["Bo"]);
  });

  it("offers the kinds a month has, and shows the monthly report where it does not have the one asked for", async () => {
    const of = async (search: string) => (await tracker(coordinator, MANAGER, search)).body.data!;
    const october = await of(`month=2026-10&kind=${ReviewKind.IEP_SEMESTER}`);
    expect([october.kind, october.kinds]).toEqual([ReviewKind.IEP_MONTHLY, [ReviewKind.IEP_WEEKLY, ReviewKind.IEP_MONTHLY, ReviewKind.IEP_PROGRAM]]);
    const semester = await prismaClient.semester.findFirstOrThrow({ orderBy: { start_date: "asc" } });
    const end = await of(`month=${semester.end_date.toISOString().slice(0, 7)}&kind=${ReviewKind.IEP_SEMESTER}`);
    expect(end).toMatchObject({ kind: ReviewKind.IEP_SEMESTER, semester: { id: semester.id, name: semester.name } });
    expect(await of("month=2001-01")).toMatchObject({ kinds: [], weeks: [], items: [] });
    const refused = await tracker(coordinator, MANAGER, "month=2026-09&kind=CLASS_REPORT");
    expect([refused.status, refused.body.errors]).toEqual([400, IepNarrativeErrorMessage.INVALID_TRACKER_KIND]);
    expect((await tracker(coordinator, MANAGER, "month=2026-13")).status).toBe(400);
    expect((await tracker(coordinator, MANAGER, "month=2026-09&unit=1")).status).toBe(400);
  });

  it("opens the first month of a semester that is already being prepared", async () => {
    const last = async () => (await tracker(teacher, WRITER, "month=2026-11")).body.data!.last_month;
    const semesters = await prismaClient.semester.findMany({ orderBy: { start_date: "asc" } });
    // The world starts with a Plan IEP approved for every semester.
    expect(await last()).toBe(semesters.at(-1)!.start_date.toISOString().slice(0, 7));
    await prismaClient.iepProgram.deleteMany({ where: { semester_id: { not: semesters[0]!.id } } });
    expect(await last()).toBe("2026-11");
  });
});

describe("the documents of a student through their review", () => {
  let monthlyId = "";
  const weekly = `month=2026-09&kind=${ReviewKind.IEP_WEEKLY}&week=${WEEK}`;
  const submit = async (planId: string, goalId: string, version: number) => {
    const cookie = await signIn(teacher, WRITER);
    const body = { week_starting: WEEK, expected_version: version, entries: [{ goal_id: goalId, expected_goal_lifecycle_version: 1, score: 3, achievement_confirmed: false, strategy_support: "Cards", response_outcome: "Greeted" }], ...WEEK_NOTES };
    expect((await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body)).status).toBe(200);
    if (version === 0) await seedPhoto(planId, WEEK);
    expect((await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: version + 1 })).status).toBe(200);
  };

  it("waits for a week only where it is asked for", async () => {
    await api.readyPlan("ana", teacher, { period_start: WEEK });
    const board = (await tracker(coordinator, MANAGER, weekly)).body.data!;
    // The day is in the week of the calendar that holds it.
    expect(board.weeks.find((week) => week.start === board.week)!.end >= WEEK && board.week! <= WEEK).toBe(true);
    const of = (name: string) => board.items.find((item) => item.student.full_name === name)!;
    expect(of("Ana").report).toMatchObject({ narrative_status: null, waiting_for: WaitingRole.SE_TEACHER });
    // Dee has no plan for that week, and Cy nobody who writes.
    expect([of("Dee").report.waiting_for, of("Cy").report.waiting_for, of("Cy").se_teachers]).toEqual([null, null, []]);
  });

  it("follows a week: sent, sent back, sent again and approved by the coordinators", async () => {
    const plan = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana") }, select: { id: true, goals: { select: { id: true } } } });
    await submit(plan.id, plan.goals[0]!.id, 0);
    expect(await ana(coordinator, MANAGER, weekly)).toMatchObject({ narrative_status: "EDITOR_REVIEW", waiting_for: WaitingRole.REVIEWER, waiting_for_me: true, review: { phases: 1, blocked: null } });
    expect(await ana(teacher, WRITER, weekly)).toMatchObject({ waiting_for_me: false });
    expect(await waiting(coordinator, MANAGER)).toMatchObject([{ kind: ReviewKind.IEP_WEEKLY, act: WaitingAct.REVIEW, month: "2026-09", week: { start: WEEK }, student: { full_name: "Ana" } }]);

    expect((await decideWeek("REVISE", "Say when")).status).toBe(200);
    expect(await waiting(coordinator, MANAGER)).toEqual([]);
    expect(await waiting(teacher, WRITER)).toMatchObject([{ kind: ReviewKind.IEP_WEEKLY, act: WaitingAct.REVISE }]);
    expect(await waiting(teacherTwo, WRITER)).toEqual([]);
    expect(await ana(teacher, WRITER, weekly)).toMatchObject({ narrative_status: "REVISION_REQUESTED", waiting_for: WaitingRole.SE_TEACHER, waiting_for_me: true });

    const evidence = await prismaClient.iepWeeklyEvidence.findFirstOrThrow({ where: { plan_id: plan.id }, select: { version: true } });
    await submit(plan.id, plan.goals[0]!.id, evidence.version);
    // The notes of the month are left to the cards of the monthly report.
    await prismaClient.iepWeeklyEvidence.updateMany({ where: { plan_id: plan.id }, data: { month_observation: null, month_recommendations: [] } });
    expect((await decideWeek("APPROVE")).status).toBe(200);
    const done = await ana(coordinator, MANAGER, weekly);
    expect(done).toMatchObject({ narrative_status: "APPROVED", waiting_for: null, signed_off: false, delivery_state: "SCHEDULED" });
    expect(done.trail.map((row) => row.decision)).toEqual(["SUBMITTED", "REVISION_REQUESTED", "SUBMITTED", "APPROVED"]);
    expect(await waiting(coordinator, MANAGER)).toEqual([]);
  });

  it("follows a monthly report by its cards, the phases of the unit and the sign-off", async () => {
    const monthly = "month=2026-09";
    monthlyId = (await prismaClient.iepReport.findFirstOrThrow({ where: { student_id: world.id("ana"), report_type: "MONTHLY" } })).id;
    const path = `/api/iep/reports/${monthlyId}/narrative`;
    const read = async (who: TestPerson, permissions: Permission[]) => (await call<IepReportNarrativeResponse>("GET", path, await signIn(who, permissions))).body.data!;
    const section = async (part: string) => (await read(teacher, WRITER)).sections.find((row) => row.part === part)!;
    const done = async (part: string) => expect((await call("POST", `${path}/sections/${part}/done`, await signIn(teacher, WRITER), { expected_version: (await section(part)).version })).status).toBe(200);
    const decide = async (who: TestPerson, permissions: Permission[], command: string, comment = "") => expect((await call("POST", `${path}/decision`, await signIn(who, permissions), { command, comment, expected_version: (await read(who, permissions)).version })).status).toBe(200);

    expect((await call("PUT", `${path}/sections/NARRATIVE`, await signIn(teacher, WRITER), { expected_version: (await section("NARRATIVE")).version, value: "A good month." })).status).toBe(200);
    await done("NARRATIVE");
    expect(await ana(teacher, WRITER, monthly)).toMatchObject({ narrative_status: "DRAFT", progress: { done: 1, total: 3 }, waiting_for: WaitingRole.SE_TEACHER, waiting_for_me: false });
    await done("GOAL_NOTES");
    await done("RECOMMENDATIONS");
    // Nobody is set yet: it waits for Report Setup and for no person.
    expect(await ana(coordinator, MANAGER, monthly)).toMatchObject({ narrative_status: "EDITOR_REVIEW", waiting_for: WaitingRole.REPORT_SETUP, waiting_for_me: false, review: { blocked: ReviewBlock.NO_PHASES } });
    expect(await waiting(coordinator, MANAGER)).toEqual([]);

    await setPhases(ReviewKind.IEP_MONTHLY, [await userId(coordinator, MANAGER)], [await userId(director, DIRECTOR)]);
    expect(await ana(coordinator, MANAGER, monthly)).toMatchObject({ waiting_for: WaitingRole.EDITOR, waiting_for_me: true, review: { phase: 0, phases: 2, phase_name: "Editor Review" } });
    expect(await ana(coordinatorTwo, MANAGER, monthly)).toMatchObject({ waiting_for: WaitingRole.EDITOR, waiting_for_me: false });
    expect(await waiting(coordinator, MANAGER)).toMatchObject([{ id: monthlyId, kind: ReviewKind.IEP_MONTHLY, month: "2026-09", act: WaitingAct.REVIEW, phase_name: "Editor Review" }]);
    expect(await waiting(director, DIRECTOR)).toEqual([]);

    await decide(coordinator, MANAGER, "REQUEST_REVISION", "Add an example");
    expect(await waiting(teacher, WRITER)).toMatchObject([{ id: monthlyId, act: WaitingAct.REVISE }]);
    for (const part of ["NARRATIVE", "GOAL_NOTES", "RECOMMENDATIONS"]) if (!(await section(part)).done) await done(part);
    await decide(coordinator, MANAGER, "APPROVE");
    expect(await ana(director, DIRECTOR, monthly)).toMatchObject({ waiting_for: WaitingRole.PRINCIPAL, waiting_for_me: true, review: { phase: 1 } });
    expect(await waiting(director, DIRECTOR)).toMatchObject([{ id: monthlyId, act: WaitingAct.SIGN_OFF, phase_name: "Principal Sign-off" }]);
    await decide(director, DIRECTOR, "APPROVE");
    const signed = await ana(coordinator, MANAGER, monthly);
    expect(signed).toMatchObject({ narrative_status: "APPROVED", signed_off: true, waiting_for: null });
    expect(signed.trail.map((row) => row.decision)).toEqual(["SUBMITTED", "REVISION_REQUESTED", "SUBMITTED", "APPROVED", "APPROVED"]);
  });

  it("marks a report first sent after the day the notes were due", async () => {
    expect((await ana(coordinator, MANAGER, "month=2026-09")).late).toBe(false);
    const author = await userId(coordinator, MANAGER);
    const first = await prismaClient.iepNarrativeReview.findFirstOrThrow({ where: { narrative: { report_id: monthlyId } }, orderBy: { created_at: "asc" } });
    const day = (offset: number) => new Date(first.created_at.getTime() + offset * 86_400_000);
    const portal = await prismaClient.guardianAccessPeriod.create({ data: { name: PORTAL, covers_from: parseIsoDate("2026-09-01"), covers_to: parseIsoDate("2026-09-30"), fill_deadline: day(-3), opens_on: day(1), closes_on: day(5), created_by_id: author } });
    expect((await ana(coordinator, MANAGER, "month=2026-09")).late).toBe(true);
    await prismaClient.guardianAccessPeriod.update({ where: { id: portal.id }, data: { fill_deadline: day(3) } });
    expect((await ana(coordinator, MANAGER, "month=2026-09")).late).toBe(false);
  });

  it("follows a Plan IEP by its sections, with the points of a round in the history", async () => {
    const plan = `month=2026-09&kind=${ReviewKind.IEP_PROGRAM}`;
    const program = await prismaClient.iepProgram.findFirstOrThrow({ where: { student_id: world.id("ana") } });
    await prismaClient.iepProgramChange.deleteMany({ where: { program_id: program.id } });
    await prismaClient.iepProgram.update({ where: { id: program.id }, data: { status: "IN_REVIEW", submitted_at: new Date(), approved_at: null } });
    // The coordinators decide while no phases are set.
    expect(await ana(coordinatorTwo, MANAGER, plan)).toMatchObject({ waiting_for: WaitingRole.REVIEWER, waiting_for_me: true });
    await setPhases(ReviewKind.IEP_PROGRAM, [await userId(coordinator, MANAGER)], [await userId(director, DIRECTOR)]);
    expect(await ana(coordinatorTwo, MANAGER, plan)).toMatchObject({ waiting_for: WaitingRole.EDITOR, waiting_for_me: false });
    expect(await waiting(coordinator, MANAGER)).toMatchObject([{ id: program.id, kind: ReviewKind.IEP_PROGRAM, semester: { id: program.semester_id }, phase_name: "Editor Review" }]);
    expect(await queued(coordinator, MANAGER)).toBe(1);

    for (const text of ["Say how often", "Say who"]) expect((await call("POST", `/api/iep/programs/${program.id}/notes`, await signIn(coordinator, MANAGER), { section: IepProgramSection.HOME, text })).status).toBe(201);
    const { version } = await prismaClient.iepProgram.findUniqueOrThrow({ where: { id: program.id } });
    expect((await call("POST", `/api/iep/programs/${program.id}/commands`, await signIn(coordinator, MANAGER), { expected_version: version, command: IepProgramCommand.REQUEST_REVISION })).status).toBe(200);
    const back = await ana(teacher, WRITER, plan);
    expect(back).toMatchObject({ narrative_status: "REVISION_REQUESTED", waiting_for: WaitingRole.SE_TEACHER, waiting_for_me: true, late: false });
    expect(back.trail.at(-1)).toMatchObject({ decision: "REVISION_REQUESTED", points: 2 });
    expect(await waiting(teacher, WRITER)).toMatchObject([{ id: program.id, act: WaitingAct.REVISE, points: 2 }]);
    expect(await queued(coordinator, MANAGER)).toBe(0);
  });
});
