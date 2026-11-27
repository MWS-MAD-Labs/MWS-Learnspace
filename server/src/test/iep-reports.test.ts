import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { web } from "../application/web";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { GUARDIAN_NOTICE_SUBJECT, GUARDIAN_SIGN_IN_PATH } from "../constants/guardian-auth";
import { IepCoverageStatus, IepDeliveryAction, IepErrorMessage, IepReportQueue, IepReviewCommand, IepReviewStage, IepRevisionMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { IepReportStatus, IepReportType, IepReviewDecision } from "../generated/prisma/client";
import { env } from "../lib/env";
import * as mailer from "../lib/mailer";
import { testOutbox } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import type { IepProgressResponse, IepStudentListResponse, IepStudentProgressResponse } from "../model/iep-model";
import type { IepProgramResponse } from "../model/iep-program-model";
import { type GuardianCopy, type IepCoverageResponse, type IepReportListResponse, type IepReportResponse } from "../model/iep-report-model";
import { addDays, todayIn } from "../utils/date";
import { centralId } from "./academic-fixtures";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { IepReportAutomationService } from "../service/iep-report-automation-service";
import { IepReportService } from "../service/iep-report-service";
import { IepReportDeliveryService } from "../service/iep-report-delivery-service";
import { DIRECTOR, iepWorld, MANAGER, monday, READER, SECONDARY, WEEK_NOTES, WRITER } from "./iep-world";
import { closePortalFixture, openPortalToday } from "./portal-fixtures";
import { TEST_RUN_ID, type TestPerson } from "./test-utils";

const world = iepWorld("rp");
const { api, signIn, call, teacherOne: teacher, teacherTwo: other, coordinator, director } = world;

// Weeks of the past, so their plans have ended. September 2026 is inside the school year of the tests.
const WEEKS = ["2026-09-07", "2026-09-14", "2026-09-21", "2026-09-28"];
const [W1, W2, W3, W4] = WEEKS as [string, string, string, string];
const MONTH = { report_type: "MONTHLY", period_start: "2026-09-01", expected_version: 0 };
const MID = { report_type: "MID_SEMESTER", period_start: "2026-07-13", expected_version: 0 };

const entry = (goalId: string, score = 3) => ({
  goal_id: goalId,
  expected_goal_lifecycle_version: 1,
  score,
  achievement_confirmed: false,
  strategy_support: "Picture cards",
  response_outcome: "Greeted two classmates"
});

// A ready plan of the week starting on `start`, with its evidence submitted when `written` is true.
// The week after a submitted week has a draft of its own already, with the goals still active: that one is made ready.
async function weekPlan(student: string, who: TestPerson, start: string, written = true) {
  const existing = await prismaClient.iepPlan.findFirst({ where: { student_id: world.id(student), period_start: new Date(`${start}T00:00:00Z`) }, select: { id: true } });
  let planId: string;
  let goalId: string;
  if (existing) {
    const design = (await api.plan(existing.id, await signIn(coordinator, MANAGER))).body.data!;
    const ready = await api.readiness(existing.id, await signIn(coordinator, MANAGER), { expected_version: design.version, readiness: "READY" });
    expect(ready.status).toBe(200);
    planId = existing.id;
    goalId = design.goals[0]!.id;
  } else {
    const made = await api.readyPlan(student, who, { period_start: start });
    planId = made.planId;
    goalId = made.design.goals[0]!.id;
  }
  if (written) await submitEvidence(planId, who, goalId, start);
  return { planId, goalId };
}

async function submitEvidence(planId: string, who: TestPerson, goalId: string, start: string, score = 3) {
  const cookie = await signIn(who, WRITER);
  const body = { week_starting: start, expected_version: 0, entries: [entry(goalId, score)], ...WEEK_NOTES };
  expect((await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body)).status).toBe(200);
  expect((await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: 1 })).status).toBe(200);
}

// Reports are built by the system when a week is submitted and when a weekly report is approved. These read what it built.
const reportOfPlan = async (planId: string, cookie: string) => {
  const found = await prismaClient.iepReport.findFirst({ where: { plan_id: planId }, select: { id: true } });
  return found ? call<IepReportResponse>("GET", `/api/iep/reports/${found.id}`, cookie) : { status: 404, body: {} as { data?: IepReportResponse; errors?: string } };
};
const generate = (planId: string, cookie: string) => reportOfPlan(planId, cookie);
const summaryOf = async (cookie: string, student: string, over: Record<string, unknown> = {}) => {
  const want = { ...MONTH, ...over };
  const found = await prismaClient.iepReport.findFirst({ where: { student_id: world.id(student), report_type: want.report_type as IepReportType, period_start: new Date(`${want.period_start}T00:00:00Z`) }, select: { id: true } });
  return found ? call<IepReportResponse>("GET", `/api/iep/reports/${found.id}`, cookie) : { status: 404, body: {} as { data?: IepReportResponse; errors?: string } };
};
const summarize = async (cookie: string, student: string, over: Record<string, unknown> = {}) => {
  await IepReportAutomationService.syncStudent(world.id(student));
  return summaryOf(cookie, student, over);
};
const submit = (cookie: string, report: IepReportResponse, over: Record<string, unknown> = {}) =>
  call<IepReportResponse>("POST", `/api/iep/reports/${report.id}/submit`, cookie, { expected_version: report.version, expected_report_version_id: report.current.id, ...over });
const decide = (cookie: string, stage: "coordinator" | "director", report: IepReportResponse, over: Record<string, unknown> = {}) =>
  call<IepReportResponse>("POST", `/api/iep/reports/${report.id}/${stage}-decision`, cookie, { command: IepReviewCommand.APPROVE, expected_version: report.version, expected_report_version_id: report.current.id, ...over });
const coverage = (planId: string, cookie: string) => call<IepCoverageResponse>("GET", `/api/iep/plans/${planId}/coverage`, cookie);
const getReport = (cookie: string, id: string) => call<IepReportResponse>("GET", `/api/iep/reports/${id}`, cookie);
const listReports = (cookie: string, query = "", student = "ana") => call<IepReportListResponse>("GET", `/api/iep/students/${world.id(student)}/reports${query}`, cookie);
const queue = (cookie: string, query: string) => call<IepReportListResponse>("GET", `/api/iep/report-queue?${query}`, cookie);
const publish = (cookie: string, report: IepReportResponse, over: Record<string, unknown> = {}) =>
  call<IepReportResponse>("POST", `/api/iep/reports/${report.id}/publish`, cookie, { expected_version: report.version, expected_report_version_id: report.current.id, ...over });
const publications = (cookie: string, reportId: string) =>
  call<{ items: { id: string; number: number; status: string; report_version: number; guardians: { id: string; full_name: string; acknowledged_at: string | null; notice: { state: string; at: string; error: string | null } | null }[] }[] }>("GET", `/api/iep/reports/${reportId}/publications`, cookie);

// A weekly report built, sent and approved by the coordinator, which ends the review.
async function approvedWeek(student: string, who: TestPerson, start: string) {
  const { planId, goalId } = await weekPlan(student, who, start);
  const cookie = await signIn(who, WRITER);
  const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
  const report = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;
  return { planId, goalId, report };
}
const approvedWeeks = async (starts: string[]) => {
  const made = [];
  for (const start of starts) made.push(await approvedWeek("ana", teacher, start));
  return made;
};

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
  const body = { week_starting: start, expected_version: current.body.data!.version, entries: [entry(goalId, score)], ...WEEK_NOTES };
  expect((await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body)).status).toBe(200);
  expect((await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: body.expected_version + 1 })).status).toBe(200);
};
// The week is a draft already (a revision opened it): the teacher writes it again and sends it.
const rewriteDraft = async (planId: string, goalId: string, start: string, score: number) => {
  const cookie = await signIn(teacher, WRITER);
  const current = await call<{ version: number }>("GET", `/api/iep/plans/${planId}/evidence?week_starting=${start}`, cookie);
  const body = { week_starting: start, expected_version: current.body.data!.version, entries: [entry(goalId, score)], ...WEEK_NOTES };
  expect((await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body)).status).toBe(200);
  expect((await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: body.expected_version + 1 })).status).toBe(200);
};
const evidenceOf = (planId: string, start: string) => prismaClient.iepWeeklyEvidence.findUniqueOrThrow({ where: { plan_id_week_starting: { plan_id: planId, week_starting: new Date(`${start}T00:00:00Z`) } }, select: { status: true, submitted_at: true, version: true } });
const addGuardian = (name: string, over: Record<string, unknown> = {}) =>
  prismaClient.guardian.create({ data: { central_id: centralId(`pub-${name}`), student_id: world.id("ana"), full_name: name, email: `${name.toLowerCase().replace(" ", ".")}@parents.example.com`, relationship: "MOTHER", is_primary: false, synced_at: new Date(), ...over } });
const farDirector = () => signIn(world.noIep, DIRECTOR, SECONDARY);

beforeAll(() => world.setup());
afterAll(async () => {
  await world.reset();
  await clearExtras();
  await closePortalFixture();
  await world.teardown();
});
// The weekly report goes to the coordinator by itself when its week is submitted. Most of these tests start from the report as it is built, before
// anyone sends it, so the sending is left aside; the tests of the sending itself bring it back.
let leftAside: ReturnType<typeof spyOn> | null = null;
beforeEach(async () => {
  await world.reset();
  await clearExtras();
  leftAside = spyOn(IepReportService, "sendWeekly").mockResolvedValue(undefined);
});
afterEach(() => {
  leftAside?.mockRestore();
  leftAside = null;
});

// What the tests add around the plans: guardians, absences, holidays and the portal periods.
async function clearExtras() {
  const studentIds = { in: Object.values(world.ids()) };
  await prismaClient.guardian.deleteMany({ where: { student_id: studentIds } });
  await prismaClient.attendanceRecord.deleteMany({ where: { student_id: studentIds } });
  await prismaClient.schoolHoliday.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
  await prismaClient.guardianAccessPeriod.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
}

describe("the weekly report of a plan", () => {
  it("goes to the coordinator when the SE teacher submits the week, as sent by the teacher, and is sent again when the week is submitted again after a revision", async () => {
    leftAside?.mockRestore();
    const manager = await signIn(coordinator, MANAGER);
    const { planId, goalId } = await weekPlan("ana", teacher, W1);

    const sent = (await generate(planId, await signIn(teacher, WRITER))).body.data!;

    expect(sent.status).toBe(IepReportStatus.COORDINATOR_REVIEW);
    expect(sent.reviews.map((review) => review.decision)).toEqual(["SUBMITTED"]);
    expect(sent.reviews[0]!.actor.email).toBe(teacher.email);
    expect(sent.can_review).toBe(false);
    expect((await generate(planId, manager)).body.data!.can_review).toBe(true);

    // A revision opens the week again; the teacher writes it anew and submits, and it goes once more with a version of its own.
    const asked = await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Add a score" });
    expect(asked.status).toBe(200);
    const cookie = await signIn(teacher, WRITER);
    const week = await call<{ version: number }>("GET", `/api/iep/plans/${planId}/evidence?week_starting=${W1}`, cookie);
    const body = { week_starting: W1, expected_version: week.body.data!.version, entries: [entry(goalId, 4)], ...WEEK_NOTES };
    expect((await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body)).status).toBe(200);
    const saved = await call<{ version: number }>("GET", `/api/iep/plans/${planId}/evidence?week_starting=${W1}`, cookie);
    expect((await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: saved.body.data!.version })).status).toBe(200);

    const again = (await generate(planId, cookie)).body.data!;
    expect(again.status).toBe(IepReportStatus.COORDINATOR_REVIEW);
    expect(again.reviews.map((review) => review.decision)).toEqual(["SUBMITTED", "COORDINATOR_REVISION_REQUESTED", "SUBMITTED"]);
  });

  it("can be sent in the week it is written, before the week is over", async () => {
    const week = monday(0);
    const { planId } = await weekPlan("ana", teacher, week);
    const cookie = await signIn(teacher, WRITER);

    const report = (await generate(planId, cookie)).body.data!;

    expect(report).toMatchObject({ period_ended: false, can_submit: true });
    expect((await submit(cookie, report)).body.data).toMatchObject({ status: IepReportStatus.COORDINATOR_REVIEW });
  });

  it("keeps where a goal sits in the IEP of the semester: the short term goal it follows and the long term goal over it", async () => {
    const { planId, goalId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    const semester = await prismaClient.semester.findFirstOrThrow({ orderBy: { position: "asc" } });
    const program = await call<IepProgramResponse>("POST", `/api/iep/students/${world.id("ana")}/programs`, cookie, { semester_id: semester.id });
    const saved = await call<IepProgramResponse>("PUT", `/api/iep/programs/${program.body.data!.id}/sections/GOALS`, cookie, {
      expected_version: 1,
      data: { goals: [{ area: "Area Membaca", statement: "Reads a text alone", short_goals: [{ statement: "Reads a page alone", strategies: [] }] }], learning: [] },
    });
    const short = saved.body.data!.content.GOALS.goals[0]!.short_goals[0]!;
    await prismaClient.iepGoalVersion.updateMany({ where: { goal_id: goalId }, data: { short_goal_id: short.id } });
    // The report was built when the week was submitted; a touched entry makes it be built again.
    await prismaClient.iepEvidenceEntry.updateMany({ where: { goal_id: goalId }, data: { response_outcome: "Changed after the link" } });
    expect(await IepReportAutomationService.syncWeekly(planId, await userId(teacher))).toBe(true);

    const report = (await generate(planId, cookie)).body.data!;

    expect(report.current.snapshot.goals[0]).toMatchObject({
      short_goal: { id: short.id, number: "1.1" },
      long_goal: { id: saved.body.data!.content.GOALS.goals[0]!.id, number: "1", area: "Area Membaca", statement: "Reads a text alone" },
    });
  });

  it("names around the student what a text may call: the nickname, the teachers of the class, the heads of the IEP and the active guardians", async () => {
    const ana = await prismaClient.student.findUniqueOrThrow({ where: { id: world.id("ana") }, select: { class_id: true, nick_name: true } });
    await prismaClient.student.update({ where: { id: world.id("ana") }, data: { iep_principal_name: "Pak Kepala", iep_se_head_name: "Bu Koordinator" } });
    await addGuardian("Siti Ibu", { is_primary: true });
    await addGuardian("Rina Wali", { relationship: "GUARDIAN", central_id: centralId("pub-rina-wali") });
    await addGuardian("Lama Ayah", { relationship: "FATHER", is_active: false, central_id: centralId("pub-lama-ayah") });
    const subject = await prismaClient.subject.create({ data: { name_key: `${TEST_RUN_ID}-math`, name: "Math", synced_at: new Date() } });
    const assignment = (role: "HOMEROOM" | "SUBJECT_TEACHER", name: string, subjectId: string | null) =>
      prismaClient.teachingAssignment.create({ data: { class_id: ana.class_id!, role, subject_id: subjectId, member_type: "EMPLOYEE", member_central_id: centralId(`ta-${name}`), member_person_id: `ta-${name}`, member_email: `${name}@school.test`, member_name: name, synced_at: new Date() } });
    const rows = [await assignment("HOMEROOM", "Bu Wali Kelas", null), await assignment("SUBJECT_TEACHER", "Pak Math", subject.id)];
    try {
      const { planId } = await weekPlan("ana", teacher, W2);

      const words = (await generate(planId, await signIn(teacher, WRITER))).body.data!.student_words;

      expect(words).toMatchObject({ nick_name: ana.nick_name, principal: "Pak Kepala", se_head: "Bu Koordinator", homeroom_teachers: ["Bu Wali Kelas"], supporting_homeroom_teachers: [], subject_teachers: [{ subject: "Math", name: "Pak Math" }] });
      expect(words.guardians).toEqual([{ name: "Siti Ibu", relationship: "MOTHER" }, { name: "Rina Wali", relationship: "GUARDIAN" }]);
    } finally {
      await prismaClient.teachingAssignment.deleteMany({ where: { id: { in: rows.map((row) => row.id) } } });
      await prismaClient.subject.delete({ where: { id: subject.id } });
    }
  });

  it("has no place in the IEP for a goal that follows no short term goal", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);

    const report = (await generate(planId, await signIn(teacher, WRITER))).body.data!;

    expect(report.current.snapshot.goals[0]).not.toHaveProperty("long_goal");
  });

  it("is built when the week is submitted, and the plan closes once the report is sent", async () => {
    const { planId, goalId } = await weekPlan("ana", teacher, W2);

    const res = await generate(planId, await signIn(teacher, WRITER));

    expect(res.status).toBe(200);
    const report = res.body.data!;
    expect(report).toMatchObject({ plan_id: planId, report_type: IepReportType.WEEKLY, period_start: W2, period_end: addDays(W2, 6), status: IepReportStatus.GENERATED, can_submit: true, period_ended: true });
    expect(report.current.snapshot.goals[0]).toMatchObject({ goal_id: goalId, evidence_count: 1 });
    expect(report.current.snapshot.entries.map((item) => item.week_starting)).toEqual([W2]);
    // The grade and the class, and the SE teachers of the student, as the paper names them.
    expect([report.class_label, report.se_teachers]).toEqual(["Grade 1 Class a", ["Teacher rp-ana"]]);
    expect((await prismaClient.iepPlan.findUniqueOrThrow({ where: { id: planId } })).closed_at).toBeNull();
    await submit(await signIn(teacher, WRITER), report);
    expect((await prismaClient.iepPlan.findUniqueOrThrow({ where: { id: planId } })).closed_at).not.toBeNull();
    expect((await api.plan(planId, await signIn(teacher, WRITER))).body.data).toMatchObject({ plan_status: "CLOSED", can_write: false });
  });

  it("cannot be asked for: the routes to make reports are gone", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);

    expect((await call("POST", `/api/iep/plans/${planId}/report`, cookie, { expected_version: 0 })).status).toBe(404);
    expect((await call("POST", `/api/iep/students/${world.id("ana")}/summary-reports`, cookie, MONTH)).status).toBe(404);
  });

  it("is built again only when the evidence changed, and builds nothing for a week with no submitted evidence", async () => {
    const { planId, goalId } = await weekPlan("ana", teacher, W2);
    const id = await userId(teacher);

    expect(await IepReportAutomationService.syncWeekly(planId, id)).toBe(false);
    await reopenWeek(planId, W2);
    expect(await IepReportAutomationService.syncWeekly(planId, id)).toBe(false);
    await rewrite(planId, goalId, W2, 5);
    const report = (await generate(planId, await signIn(teacher, WRITER))).body.data!;
    expect(report.current.snapshot.entries[0]!.score).toBe(5);
    expect(await prismaClient.iepReport.count({ where: { plan_id: planId } })).toBe(1);
  });

  it("changes where it stands while nobody has sent it, and keeps one version", async () => {
    const { planId, goalId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    const first = (await generate(planId, cookie)).body.data!;

    await reopenWeek(planId, W2);
    await rewrite(planId, goalId, W2, 5);

    const second = (await generate(planId, cookie)).body.data!;
    expect(second.id).toBe(first.id);
    expect(second.current).toMatchObject({ id: first.current.id, version_number: 1 });
    expect(second.version).toBeGreaterThan(first.version);
  });

  it("makes no report for a draft of evidence", async () => {
    const { planId, goalId } = await weekPlan("ana", teacher, W2, false);
    const cookie = await signIn(teacher, WRITER);
    await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, { week_starting: W2, expected_version: 0, entries: [entry(goalId)], ...WEEK_NOTES });

    expect((await generate(planId, cookie)).status).toBe(404);
  });
});

describe("the week a plan asks for, in the calendar", () => {
  const statusOf = async (planId: string) => (await coverage(planId, await signIn(teacher, READER))).body.data!.weeks.map((item) => item.status);

  it("asks for a week that was not written, and has no report", async () => {
    const { planId } = await weekPlan("ana", teacher, W2, false);
    expect(await statusOf(planId)).toEqual([IepCoverageStatus.MISSING]);
    expect((await generate(planId, await signIn(teacher, WRITER))).status).toBe(404);
  });

  it("does not ask for a week with no school, and says why", async () => {
    const { planId } = await weekPlan("ana", teacher, W3, false);
    await holiday("break", W3, addDays(W3, 4));

    expect(await statusOf(planId)).toEqual([IepCoverageStatus.HOLIDAY]);
    expect((await coverage(planId, await signIn(teacher, READER))).body.data!.weeks[0]!.note).toBe(`${TEST_RUN_ID}-break`);
  });

  it("still asks for a week with a holiday of one day, or when one day was spent at school", async () => {
    const { planId } = await weekPlan("ana", teacher, W3, false);
    await holiday("monday", W3, W3);
    await markAway("SICK", week(W3).slice(1, 4));
    expect(await statusOf(planId)).toEqual([IepCoverageStatus.MISSING]);
  });

  it("does not ask for a week the student was away every school day, sick or excused", async () => {
    const { planId } = await weekPlan("ana", teacher, W4, false);
    await markAway("SICK", week(W4, 3));
    await markAway("EXCUSED_ABSENCE", week(addDays(W4, 3), 2));
    expect(await statusOf(planId)).toEqual([IepCoverageStatus.EXCUSED]);
  });

  it("does not count an unexcused absence", async () => {
    const { planId } = await weekPlan("ana", teacher, W4, false);
    await markAway("SICK", week(W4, 4));
    await markAway("UNEXCUSED_ABSENCE", [addDays(W4, 4)]);
    expect(await statusOf(planId)).toEqual([IepCoverageStatus.MISSING]);
  });

  it("counts a draft as owed, and builds the report once the week is submitted", async () => {
    const { planId, goalId } = await weekPlan("ana", teacher, W2, false);
    const cookie = await signIn(teacher, WRITER);
    const body = { week_starting: W2, expected_version: 0, entries: [entry(goalId)], ...WEEK_NOTES };
    await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body);

    expect(await statusOf(planId)).toEqual([IepCoverageStatus.DRAFT]);
    expect((await generate(planId, cookie)).status).toBe(404);
    await signIn(teacher, WRITER);
    await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: 1 });
    expect((await generate(planId, cookie)).status).toBe(200);
    expect((await coverage(planId, cookie)).body.data).toMatchObject({ complete: true, period_ended: true });
  });

  it("does not ask for a week after the goal was achieved, and the week to come is upcoming", async () => {
    const { planId, goalId } = await weekPlan("ana", teacher, W3, false);
    await prismaClient.iepGoal.update({ where: { id: goalId }, data: { status: "ACHIEVED", achieved_at: new Date("2026-09-15T03:00:00Z") } });
    expect(await statusOf(planId)).toEqual([IepCoverageStatus.NO_GOAL]);

    const future = await api.readyPlan("dee", other, { period_start: monday(1) });
    expect((await coverage(future.planId, await signIn(other, READER))).body.data!.weeks[0]!.status).toBe(IepCoverageStatus.UPCOMING);
  });

  it("lets a reader see the week, refuses a student out of reach, and an unknown plan", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
    expect((await coverage(planId, await signIn(teacher, READER))).status).toBe(200);
    expect((await coverage(planId, await signIn(world.coordinatorSecondary, MANAGER, SECONDARY))).status).toBe(403);
    expect((await coverage(crypto.randomUUID(), await signIn(teacher, READER))).status).toBe(404);
  });

  it("has no route to go on without the week: the permission of the coordinator is gone", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
    expect((await call("POST", `/api/iep/plans/${planId}/incomplete-allowance`, await signIn(coordinator, MANAGER), { reason: "Away" })).status).toBe(404);
  });

  describe("the students whose notes are late", () => {
    const students = (cookie: string) => call<IepStudentListResponse>("GET", "/api/iep/students", cookie);
    const periodRow = async (over: Record<string, unknown>) =>
      prismaClient.guardianAccessPeriod.create({
        data: { name: `${TEST_RUN_ID} late`, opens_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), 1)}T00:00:00Z`), closes_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), 5)}T00:00:00Z`), fill_deadline: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), -1)}T00:00:00Z`), created_by_id: await userId(coordinator), covers_from: new Date(`${W1}T00:00:00Z`), covers_to: new Date("2026-09-27T00:00:00Z"), ...over },
      });
    const overdue = async () => (await students(await signIn(coordinator, MANAGER))).body.data!.items.find((item) => item.student.full_name === "Ana")!.overdue_weeks;
    const threeWeeks = async () => {
      await weekPlan("ana", teacher, W1, false);
      await weekPlan("ana", teacher, W2, true);
      await weekPlan("ana", teacher, W3, false);
    };

    it("counts the weeks still empty in the days the period covers, once the deadline has passed", async () => {
      await threeWeeks();
      await periodRow({});
      expect(await overdue()).toBe(2);
    });

    it("counts nothing before the deadline, after the portal closed, or when the period covers no days", async () => {
      await threeWeeks();
      const before = await periodRow({ fill_deadline: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), 1)}T00:00:00Z`), opens_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), 3)}T00:00:00Z`) });
      expect(await overdue()).toBe(0);
      await prismaClient.guardianAccessPeriod.delete({ where: { id: before.id } });
      await periodRow({ opens_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), -9)}T00:00:00Z`), closes_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), -5)}T00:00:00Z`), fill_deadline: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), -11)}T00:00:00Z`) });
      expect(await overdue()).toBe(0);
    });
  });
});

describe("review of the weekly report", () => {
  it("sends it to the coordinator and keeps it in the trail, refuses an old send, and ends with the coordinator", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    const report = (await generate(planId, cookie)).body.data!;

    expect((await submit(cookie, report, { expected_version: 9 })).body.errors).toBe(IepErrorMessage.VERSION_CONFLICT);
    expect((await submit(cookie, report, { expected_report_version_id: crypto.randomUUID() })).body.errors).toBe(IepErrorMessage.REPORT_VERSION_MISMATCH);
    const sent = await submit(cookie, report);
    expect(sent.body.data!.reviews.map((review) => [review.decision, review.actor])).toEqual([[IepReviewDecision.SUBMITTED, expect.objectContaining({ email: teacher.email, role: expect.any(String), permissions: expect.any(Array) })]]);
    expect((await submit(cookie, sent.body.data!)).body.errors).toBe(IepErrorMessage.REPORT_NOT_SUBMITTABLE);

    const done = await decide(await signIn(coordinator, MANAGER), "coordinator", sent.body.data!);
    expect(done.body.data).toMatchObject({ status: IepReportStatus.APPROVED, can_review: false });
    expect(done.body.data!.reviews.map((review) => review.decision)).toEqual([IepReviewDecision.SUBMITTED, IepReviewDecision.COORDINATOR_APPROVED]);
  });

  it("asks for a revision with a comment, and the teacher builds it again and sends it anew", async () => {
    const { planId, goalId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
    const manager = await signIn(coordinator, MANAGER);

    const noComment = await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION });
    const asked = await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Add the home connection" });
    // The week opened by itself, so the report waits for it to be sent again: it cannot be sent as it is.
    expect((await getReport(cookie, sent.id)).body.data).toMatchObject({ can_submit: false });
    // Nobody reopens the week: it opened when the revision was asked.
    expect((await reopenWeek(planId, W2)).status).toBe(409);
    await rewriteDraft(planId, goalId, W2, 4);
    const rebuilt = await generate(planId, cookie);
    const resent = await submit(cookie, rebuilt.body.data!);

    expect(noComment.body.errors).toContain(IepErrorMessage.COMMENT_REQUIRED);
    expect(asked.body.data).toMatchObject({ status: IepReportStatus.REVISION_REQUESTED, can_submit: false });
    expect(asked.body.data!.reviews.at(-1)).toMatchObject({ decision: IepReviewDecision.COORDINATOR_REVISION_REQUESTED, comment: "Add the home connection" });
    expect(resent.body.data!.reviews.map((review) => review.report_version)).toEqual([1, 1, 2]);
  });

  it("opens the week of a weekly report again when a revision is asked, with the words of the coordinator in the trail, and not when it is approved", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
    const manager = await signIn(coordinator, MANAGER);
    const before = await evidenceOf(planId, W2);
    expect(before.status).toBe("SUBMITTED");

    await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Add the home connection" });

    const after = await evidenceOf(planId, W2);
    expect(after).toMatchObject({ status: "DRAFT", submitted_at: null, version: before.version + 1 });
    const change = await prismaClient.iepChange.findFirstOrThrow({ where: { plan_id: planId, action: "EVIDENCE_REOPENED" } });
    expect(change.reason).toBe(`${IepErrorMessage.REVISION_REASON_PREFIX} Add the home connection`);
  });

  it("keeps the week as it was when a revision is asked and a goal was achieved by it, and when the report is approved", async () => {
    const { planId, goalId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
    const manager = await signIn(coordinator, MANAGER);

    await prismaClient.iepGoal.update({ where: { id: goalId }, data: { status: "ACHIEVED" } });
    await prismaClient.iepEvidenceEntry.updateMany({ where: { evidence: { plan_id: planId } }, data: { achievement_confirmed: true } });
    await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Look again" });

    expect((await evidenceOf(planId, W2)).status).toBe("SUBMITTED");
    expect(await prismaClient.iepChange.count({ where: { plan_id: planId, action: "EVIDENCE_REOPENED" } })).toBe(0);
  });

  it("refuses an approval when the evidence changed, but still lets a revision be asked", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
    await prismaClient.iepEvidenceEntry.updateMany({ where: { evidence: { plan_id: planId } }, data: { score: 1 } });
    const manager = await signIn(coordinator, MANAGER);

    expect((await decide(manager, "coordinator", sent)).body.errors).toBe(IepErrorMessage.REPORT_STALE);
    expect((await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Evidence changed" })).status).toBe(200);
  });

  it("marks the report stale when its week is reopened, and refuses to send it", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    const report = (await generate(planId, cookie)).body.data!;
    await reopenWeek(planId, W2);

    expect((await getReport(cookie, report.id)).body.data!.is_stale).toBe(true);
    expect((await submit(cookie, report)).status).toBe(409);
  });

  it("refuses a decision that is not waiting, with an old version, or from the wrong stage or unit", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    const report = (await generate(planId, cookie)).body.data!;
    const manager = await signIn(coordinator, MANAGER);
    expect((await decide(manager, "coordinator", report)).body.errors).toBe(IepErrorMessage.REPORT_NOT_IN_REVIEW);
    const sent = (await submit(cookie, report)).body.data!;

    expect((await getReport(manager, sent.id)).body.data!.can_review).toBe(true);
    expect((await getReport(await signIn(director, DIRECTOR), sent.id)).body.data!.can_review).toBe(false);
    expect((await decide(manager, "coordinator", sent, { expected_version: 99 })).body.errors).toBe(IepErrorMessage.VERSION_CONFLICT);
    expect((await decide(manager, "coordinator", sent, { expected_report_version_id: crypto.randomUUID() })).body.errors).toBe(IepErrorMessage.REPORT_VERSION_MISMATCH);
    expect((await decide(await signIn(director, DIRECTOR), "director", sent)).body.errors).toBe(IepErrorMessage.REPORT_NOT_IN_REVIEW);
    for (const [who, permissions, stage] of [[teacher, WRITER, "coordinator"], [director, DIRECTOR, "coordinator"], [teacher, WRITER, "director"]] as const) {
      expect((await decide(await signIn(who, permissions), stage, sent)).status).toBe(403);
    }
    expect((await decide(await farDirector(), "director", sent)).status).toBe(403);
    expect((await getReport(await farDirector(), sent.id)).status).toBe(403);
  });

  it("keeps a report in review, or approved with unchanged evidence, as it is, and builds an approved one again once its evidence changed", async () => {
    const { planId, goalId, report } = await approvedWeek("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    const id = await userId(teacher);

    expect(await IepReportAutomationService.syncWeekly(planId, id)).toBe(false);
    await reopenWeek(planId, W2);
    await rewrite(planId, goalId, W2, 5);
    const again = await generate(planId, cookie);
    expect(again.body.data).toMatchObject({ id: report.id, status: IepReportStatus.GENERATED, is_stale: false });
    expect(again.body.data!.current.version_number).toBe(report.current.version_number + 1);
    const sent = (await submit(cookie, again.body.data!)).body.data!;
    // In review, a week opened and written again leaves the report as it is and shows it as stale.
    await reopenWeek(planId, W2);
    await rewrite(planId, goalId, W2, 2);
    const waiting = (await getReport(cookie, sent.id)).body.data!;
    expect(waiting).toMatchObject({ status: IepReportStatus.COORDINATOR_REVIEW, is_stale: true });
    expect(waiting.current.version_number).toBe(sent.current.version_number);
  });
});

describe("the monthly, mid semester and semester reports", () => {
  it("sums up every approved weekly report of the month, and keeps where each came from", async () => {
    // The plans are prepared before the weeks are written, so each week carries the goal of the one before: one chain.
    await IepPlanAutomationService.prepare(world.id("ana"), [W2, W3].map((start) => ({ start, end: addDays(start, 6) })));
    const made = await approvedWeeks([W1, W2, W3]);

    const res = await summaryOf(await signIn(teacher, WRITER), "ana");

    expect(res.status).toBe(200);
    const report = res.body.data!;
    expect(report).toMatchObject({ plan_id: null, report_type: IepReportType.MONTHLY, period_start: "2026-09-01", period_end: "2026-09-30", status: IepReportStatus.GENERATED, is_stale: false });
    const snapshot = report.current.snapshot;
    expect(snapshot.plans!.map((item) => item.period_start)).toEqual([W1, W2, W3]);
    expect(snapshot.sources!.map((item) => [item.report_id, item.report_version])).toEqual(made.map((item) => [item.report.id, item.report.current.version_number]));
    expect(snapshot).toMatchObject({ plans_total: 3, weeks_expected: 3, weeks_written: 3, weeks_missing: [] });
    expect(snapshot.entries.map((item) => item.week_starting)).toEqual([W1, W2, W3]);
    expect(snapshot.goals).toHaveLength(1);
    expect(snapshot.goals[0]).toMatchObject({ evidence_count: 3 });
  });

  it("lets the SE teacher write a narrative over the month, keeps it when the month is built again, and refuses it once the report is in review", async () => {
    await IepPlanAutomationService.prepare(world.id("ana"), [W2, W3].map((start) => ({ start, end: addDays(start, 6) })));
    await approvedWeeks([W1, W2]);
    const cookie = await signIn(teacher, WRITER);
    const month = (await summarize(cookie, "ana")).body.data!;
    const put = (id: string, body: Record<string, unknown>, who = cookie) => call<IepReportResponse>("PUT", `/api/iep/reports/${id}/narrative`, who, body);

    // Only the one who may write the student is offered the writing, and only while the report has not gone to review.
    expect(month.can_edit_narrative).toBe(true);
    const asReader = await call<IepReportResponse>("GET", `/api/iep/reports/${month.id}`, await signIn(coordinator, MANAGER));
    expect(asReader.body.data!.can_edit_narrative).toBe(false);

    const written = await put(month.id, { expected_version: month.version, narrative: "  A steady month: greeting is now a habit.  ", recommendations: ["  Practise names at dinner.  ", "Read together."] });

    expect(written.status).toBe(200);
    expect(written.body.data!.current.snapshot.narrative).toBe("A steady month: greeting is now a habit.");
    expect(written.body.data!.current.snapshot.recommendations).toEqual(["Practise names at dinner.", "Read together."]);
    // Too many points, a point that says nothing, and a point over the limit are refused; words alone leave the recommendations empty.
    expect((await put(month.id, { expected_version: written.body.data!.version, narrative: "x", recommendations: Array(LIMITS.IEP_RECOMMENDATIONS_MAX + 1).fill("A point") })).status).toBe(400);
    expect((await put(month.id, { expected_version: written.body.data!.version, narrative: "x", recommendations: [" "] })).status).toBe(400);
    expect((await put(month.id, { expected_version: written.body.data!.version, narrative: "x", recommendations: ["x".repeat(LIMITS.IEP_RECOMMENDATION_MAX + 1)] })).status).toBe(400);
    expect(written.body.data!.version).toBe(month.version + 1);
    // A stale version, a text over the limit, a field that is not allowed, and the weekly report itself are refused.
    expect((await put(month.id, { expected_version: month.version, narrative: "x" })).status).toBe(409);
    expect((await put(month.id, { expected_version: written.body.data!.version, narrative: "x".repeat(LIMITS.IEP_NARRATIVE_MAX + 1) })).status).toBe(400);
    expect((await put(month.id, { expected_version: written.body.data!.version, narrative: "x", extra: 1 })).status).toBe(400);
    const weekly = await prismaClient.iepReport.findFirstOrThrow({ where: { student_id: world.id("ana"), report_type: IepReportType.WEEKLY }, select: { id: true, version: true } });
    expect((await put(weekly.id, { expected_version: weekly.version, narrative: "x" })).status).toBe(409);

    // The month is built again when another weekly report is approved: the narrative stays.
    await approvedWeeks([W3]);
    const again = (await summarize(cookie, "ana")).body.data!;
    expect(again.current.snapshot.entries.map((item) => item.week_starting)).toEqual([W1, W2, W3]);
    expect(again.current.snapshot.narrative).toBe("A steady month: greeting is now a habit.");
    expect(again.current.snapshot.recommendations).toEqual(["Practise names at dinner.", "Read together."]);

    // Nobody writes it once the report is with the coordinator.
    await prismaClient.iepReport.update({ where: { id: month.id }, data: { status: IepReportStatus.COORDINATOR_REVIEW } });
    expect((await put(month.id, { expected_version: again.version, narrative: "Late" })).status).toBe(409);
    expect((await call<IepReportResponse>("GET", `/api/iep/reports/${month.id}`, cookie)).body.data!.can_edit_narrative).toBe(false);
    expect((await call<IepReportResponse>("GET", `/api/iep/reports/${weekly.id}`, cookie)).body.data!.can_edit_narrative).toBe(false);
  });

  it("names a week that had a plan and no approved report, and never makes one up", async () => {
    // The plans are all there before the weeks are written, as the system prepares them.
    await weekPlan("ana", teacher, W2, false);
    await approvedWeek("ana", teacher, W1);

    const snapshot = (await summarize(await signIn(teacher, WRITER), "ana")).body.data!.current.snapshot;

    expect(snapshot).toMatchObject({ plans_total: 2, weeks_missing: [W2] });
    expect(snapshot.entries.map((item) => item.week_starting)).toEqual([W1]);
  });

  it("keeps a goal achieved in week one in the month, and shows it with the weeks it was written", async () => {
    const { planId, goalId } = await weekPlan("ana", teacher, W1, false);
    const cookie = await signIn(teacher, WRITER);
    const body = { week_starting: W1, expected_version: 0, entries: [{ ...entry(goalId, 5), achievement_confirmed: true }], ...WEEK_NOTES };
    await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body);
    await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: 1 });
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
    await decide(await signIn(coordinator, MANAGER), "coordinator", sent);
    // Nothing carries over to the week after, and nothing makes a plan of it.
    const next = await prismaClient.iepPlan.findFirst({ where: { student_id: world.id("ana"), period_start: new Date(`${W2}T00:00:00Z`) } });
    expect(next).toBeNull();

    const snapshot = (await summarize(cookie, "ana")).body.data!.current.snapshot;

    expect(snapshot.goals[0]).toMatchObject({ goal_id: goalId, status: "ACHIEVED", evidence_count: 1 });
  });

  it("covers the semester from its first day up to its middle in a mid semester report, with every week since", async () => {
    await approvedWeeks([W1, W2]);

    const res = await summarize(await signIn(teacher, WRITER), "ana", MID);

    expect(res.body.data).toMatchObject({ report_type: IepReportType.MID_SEMESTER, period_start: "2026-07-13", period_end: "2026-09-30" });
    expect(res.body.data!.current.snapshot.entries.map((item) => item.week_starting)).toEqual([W1, W2]);
  });

  it("lets the SE teacher say something of each goal in the mid semester report, keeps it when it is built again, and refuses it in any other report", async () => {
    await approvedWeeks([W1]);
    const cookie = await signIn(teacher, WRITER);
    const mid = (await summarize(cookie, "ana", MID)).body.data!;
    const goalId = mid.current.snapshot.goals[0]!.goal_id;
    const put = (id: string, body: Record<string, unknown>) => call<IepReportResponse>("PUT", `/api/iep/reports/${id}/narrative`, cookie, body);

    const written = await put(mid.id, { expected_version: mid.version, narrative: "", recommendations: [], goal_notes: [{ goal_id: goalId, text: "  Kondisi awal, strategi, dan perkembangan.  " }] });

    expect(written.status).toBe(200);
    expect(written.body.data!.current.snapshot.goal_notes).toEqual([{ goal_id: goalId, text: "Kondisi awal, strategi, dan perkembangan." }]);
    // A goal that is not in the report, two notes for one goal, and a text over the limit are refused.
    const version = written.body.data!.version;
    expect((await put(mid.id, { expected_version: version, narrative: "", goal_notes: [{ goal_id: "c4d10000-0000-4000-8000-0000000000ff", text: "x" }] })).status).toBe(400);
    expect((await put(mid.id, { expected_version: version, narrative: "", goal_notes: [{ goal_id: goalId, text: "x" }, { goal_id: goalId, text: "y" }] })).status).toBe(400);
    expect((await put(mid.id, { expected_version: version, narrative: "", goal_notes: [{ goal_id: goalId, text: "x".repeat(LIMITS.IEP_GOAL_NOTE_MAX + 1) }] })).status).toBe(400);
    // The month has no note for a goal.
    const month = (await summarize(cookie, "ana")).body.data!;
    expect((await put(month.id, { expected_version: month.version, narrative: "x", goal_notes: [{ goal_id: goalId, text: "x" }] })).status).toBe(409);

    // Another weekly report approved builds the report again and the note stays.
    await approvedWeeks([W2]);
    const again = (await summarize(cookie, "ana", MID)).body.data!;
    expect(again.current.snapshot.goal_notes).toEqual([{ goal_id: goalId, text: "Kondisi awal, strategi, dan perkembangan." }]);
  });

  it("asks the monthly reports of its months to be approved before the mid semester report goes to review, and is scheduled for the guardians once approved", async () => {
    await approvedWeeks([W1]);
    const cookie = await signIn(teacher, WRITER);
    const mid = (await summarize(cookie, "ana", MID)).body.data!;

    const refused = await submit(cookie, mid);

    expect(refused.status).toBe(409);
    expect(JSON.stringify(refused.body)).toContain("monthly reports");
    const month = (await summarize(cookie, "ana")).body.data!;
    const monthSent = (await submit(cookie, month)).body.data!;
    const monthCoordinated = (await decide(await signIn(coordinator, MANAGER), "coordinator", monthSent)).body.data!;
    await decide(await signIn(director, DIRECTOR), "director", monthCoordinated);
    const fresh = (await summarize(cookie, "ana", MID)).body.data!;
    const sent = (await submit(cookie, fresh)).body.data!;
    expect(sent.status).toBe(IepReportStatus.COORDINATOR_REVIEW);
    const coordinated = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;
    const approved = (await decide(await signIn(director, DIRECTOR), "director", coordinated)).body.data!;

    expect(approved.status).toBe(IepReportStatus.APPROVED);
    expect(approved.delivery).toMatchObject({ state: "SCHEDULED" });
    expect((await getReport(cookie, approved.id)).body.data!.delivery).toMatchObject({ can_send: true });
  });

  it("is made by the system once a weekly report is approved, and grows with every weekly report approved after it", async () => {
    const cookie = await signIn(teacher, WRITER);
    expect((await summaryOf(cookie, "ana")).status).toBe(404);
    await approvedWeeks([W1]);
    const first = (await summaryOf(cookie, "ana")).body.data!;
    expect(first.current.snapshot.plans!.map((item) => item.period_start)).toEqual([W1]);

    await approvedWeeks([W2]);
    const second = (await summaryOf(cookie, "ana")).body.data!;

    expect(second.id).toBe(first.id);
    expect(second.current).toMatchObject({ id: first.current.id, version_number: 1 });
    expect(second.current.snapshot.plans!.map((item) => item.period_start)).toEqual([W1, W2]);
    expect(await prismaClient.iepReport.count({ where: { student_id: world.id("ana"), report_type: IepReportType.MONTHLY } })).toBe(1);
  });

  it("is also made for the mid semester and the semester, from the first day of the semester", async () => {
    await approvedWeeks([W1]);
    const cookie = await signIn(teacher, WRITER);

    const semester = await summaryOf(cookie, "ana", { report_type: "SEMESTER", period_start: "2026-07-13" });

    expect(semester.body.data).toMatchObject({ report_type: IepReportType.SEMESTER, period_start: "2026-07-13", period_end: "2026-12-18", period_ended: false });
  });

  it("is left alone while it is in review, and is marked stale when a weekly report it sums up changes", async () => {
    const [first] = await approvedWeeks([W1]);
    const cookie = await signIn(teacher, WRITER);
    const month = (await summaryOf(cookie, "ana")).body.data!;

    const sent = (await submit(cookie, month)).body.data!;
    await approvedWeeks([W2]);
    const kept = (await summaryOf(cookie, "ana")).body.data!;
    expect(kept).toMatchObject({ id: month.id, status: IepReportStatus.COORDINATOR_REVIEW, is_stale: true });
    expect(kept.current.version_number).toBe(sent.current.version_number);
    await prismaClient.iepReport.updateMany({ where: { plan_id: first!.planId }, data: { status: IepReportStatus.REVISION_REQUESTED } });
    expect((await getReport(cookie, month.id)).body.data!.is_stale).toBe(true);
  });

  it("goes to review as soon as the weekly reports of its days are approved, not at its last day, and waits for a week of its days that is not approved", async () => {
    const cookie = await signIn(teacher, WRITER);
    expect(await IepReportAutomationService.syncStudent(world.id("ana"))).toBe(0);
    await approvedWeeks([W1]);
    const now = (await summaryOf(cookie, "ana", { period_start: `${todayIn(SCHOOL_TIME_ZONE).slice(0, 7)}-01` })).status;
    expect(now).toBe(404);
    const semester = (await summaryOf(cookie, "ana", { report_type: "SEMESTER", period_start: "2026-07-13" })).body.data!;
    expect(semester).toMatchObject({ period_ended: false, can_submit: true });

    // A week of its days with evidence written and the weekly report not yet approved is waited for.
    await weekPlan("ana", teacher, W2);
    const waiting = (await summaryOf(cookie, "ana", { report_type: "SEMESTER", period_start: "2026-07-13" })).body.data!;
    expect(waiting.can_submit).toBe(false);
    const refused = await submit(cookie, waiting);
    expect([refused.status, refused.body.errors]).toEqual([409, `${IepErrorMessage.REPORT_SUMMARY_NOT_READY} ${W2}`]);
  });

  it("is for the SE teacher of the student, and goes to the coordinator, then the director", async () => {
    await approvedWeeks([W1, W2]);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await summarize(cookie, "ana")).body.data!)).body.data!;

    const coordinated = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;
    const asked = await decide(await signIn(director, DIRECTOR), "director", coordinated, { command: IepReviewCommand.REQUEST_REVISION, comment: "Too short" });
    expect(coordinated.status).toBe(IepReportStatus.DIRECTOR_REVIEW);
    expect(asked.body.data!.reviews.at(-1)!.decision).toBe(IepReviewDecision.DIRECTOR_REVISION_REQUESTED);
  });

  it("is approved by the director, and published to the guardians like the others", async () => {
    await addGuardian("Siti Ibu", { is_primary: true });
    await approvedWeeks([W1]);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await summarize(cookie, "ana")).body.data!)).body.data!;
    const coordinated = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;

    const finished = (await decide(await signIn(director, DIRECTOR), "director", coordinated)).body.data!;
    const published = await publish(await signIn(teacher, WRITER), finished);

    expect(finished.status).toBe(IepReportStatus.APPROVED);
    expect(published.body.data!.publication).toMatchObject({ number: 1, guardian_count: 1 });
  });
});

describe("asking for a revision point by point", () => {
  const revise = async (items: Record<string, unknown>[], over: Record<string, unknown> = {}) => {
    const { planId, goalId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;
    const manager = await signIn(coordinator, MANAGER);
    const asked = await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, items: items.map((item) => ({ ...item, ref: item.ref === "GOAL" ? goalId : item.ref })), ...over });
    return { planId, goalId, cookie, sent, manager, asked };
  };
  const evidenceRead = (planId: string, cookie: string) => call<{ version: number; revision: { review_id: string; note: string | null; requested_by: string; items: { id: string; target: string; ref: string | null; comment: string; resolved: boolean }[] } | null }>("GET", `/api/iep/plans/${planId}/evidence?week_starting=${W2}`, cookie);

  it("keeps each field the coordinator named, with its words, shows them to the teacher on the week and in the trail, and opens the week", async () => {
    const { planId, cookie, asked } = await revise([{ target: "SCORE", ref: "GOAL", comment: "Is it a 4?" }, { target: "STRENGTHS", comment: "Say more" }, { target: "HOME_POINT", ref: "0", comment: "Too short" }]);

    expect(asked.status).toBe(200);
    expect(asked.body.data).toMatchObject({ status: IepReportStatus.REVISION_REQUESTED });
    expect(asked.body.data!.reviews.at(-1)!.items.map((item) => [item.target, item.comment, item.resolved])).toEqual([["SCORE", "Is it a 4?", false], ["STRENGTHS", "Say more", false], ["HOME_POINT", "Too short", false]]);
    expect(await evidenceOf(planId, W2)).toMatchObject({ status: "DRAFT" });
    const read = (await evidenceRead(planId, cookie)).body.data!;
    expect(read.revision).toMatchObject({ note: null });
    expect(read.revision!.items.map((item) => item.target)).toEqual(["SCORE", "STRENGTHS", "HOME_POINT"]);
  });

  it("refuses to submit the week again until the teacher marked every point fixed, and only the teacher can mark one", async () => {
    const { planId, goalId, cookie, manager } = await revise([{ target: "STRENGTHS", comment: "Say more" }, { target: "CHALLENGES", comment: "Name one" }]);
    const items = (await evidenceRead(planId, cookie)).body.data!.revision!.items;
    const body = async () => ({ week_starting: W2, expected_version: (await evidenceRead(planId, cookie)).body.data!.version, entries: [entry(goalId, 4)], ...WEEK_NOTES });
    const attempt = async () => call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, await body());

    const refused = await attempt();
    expect(refused.status).toBe(400);
    expect(refused.body.errors).toBe(IepErrorMessage.EVIDENCE_REVISIONS_OPEN);
    expect((await call("PUT", `/api/iep/revision-items/${items[0]!.id}/resolved`, manager, { resolved: true })).status).toBe(403);
    expect((await call("PUT", `/api/iep/revision-items/${items[0]!.id}/resolved`, cookie, { resolved: true })).status).toBe(200);
    expect((await call("PUT", `/api/iep/revision-items/${items[1]!.id}/resolved`, cookie, { resolved: true })).status).toBe(200);
    // Marked open again, it holds the week once more.
    expect((await call("PUT", `/api/iep/revision-items/${items[1]!.id}/resolved`, cookie, { resolved: false })).status).toBe(200);
    expect((await attempt()).status).toBe(400);
    expect((await call("PUT", `/api/iep/revision-items/${items[1]!.id}/resolved`, cookie, { resolved: true })).status).toBe(200);
    expect((await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, await body())).status).toBe(200);
    expect((await attempt()).status).toBe(200);
  });

  it("refuses a point that is not in the week, a point named twice, a field with a ref it does not take, and a revision that says nothing", async () => {
    const { planId, goalId, sent, manager } = await revise([{ target: "STRENGTHS", comment: "Say more" }]);
    expect((await getReport(manager, sent.id)).body.data!.status).toBe(IepReportStatus.REVISION_REQUESTED);
    // The week is a draft and the report waits for it: send it again for the checks below.
    const cookie = await signIn(teacher, WRITER);
    const items = (await evidenceRead(planId, cookie)).body.data!.revision!.items;
    expect((await call("PUT", `/api/iep/revision-items/${items[0]!.id}/resolved`, cookie, { resolved: true })).status).toBe(200);
    await rewriteDraft(planId, goalId, W2, 4);
    const resent = await submit(cookie, (await generate(planId, cookie)).body.data!);
    const check = (list: Record<string, unknown>[], over: Record<string, unknown> = {}) => decide(manager, "coordinator", resent.body.data!, { command: IepReviewCommand.REQUEST_REVISION, items: list, ...over });

    expect((await check([{ target: "SCORE", ref: crypto.randomUUID(), comment: "x" }])).status).toBe(400);
    expect((await check([{ target: "STRENGTHS", comment: "x" }, { target: "STRENGTHS", comment: "y" }])).status).toBe(400);
    expect((await check([{ target: "STRENGTHS", ref: goalId, comment: "x" }])).status).toBe(400);
    expect((await check([{ target: "SCORE", comment: "x" }])).status).toBe(400);
    expect((await check([{ target: "HOME_POINT", ref: "9", comment: "x" }])).status).toBe(400);
    expect((await check([{ target: "SPECIAL_NOTE", comment: "x" }])).status).toBe(400);
    expect((await check([{ target: "STRENGTHS", comment: "x".repeat(LIMITS.IEP_REVISION_ITEM_MAX + 1) }])).status).toBe(400);
    expect((await check([], {})).body.errors).toContain(IepErrorMessage.COMMENT_REQUIRED);
    // Words alone are still a revision.
    expect((await check([], { comment: "Look again" })).status).toBe(200);
  });

  it("is for a weekly report: a monthly report is revised in words only", async () => {
    await approvedWeeks([W1]);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await summarize(cookie, "ana")).body.data!)).body.data!;
    const manager = await signIn(coordinator, MANAGER);

    const refused = await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, items: [{ target: "STRENGTHS", comment: "x" }] });
    expect(refused.status).toBe(400);
    expect(refused.body.errors).toBe(IepRevisionMessage.WEEKLY_ONLY);
    expect((await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Narrative is thin" })).status).toBe(200);
  });
});

describe("delivery of the reports of the semester and of the month to the guardians", () => {
  const today = () => todayIn(SCHOOL_TIME_ZONE);
  const approvedSemester = async () => {
    await approvedWeeks([W1]);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await summaryOf(cookie, "ana", { report_type: "SEMESTER", period_start: "2026-07-13" })).body.data!)).body.data!;
    const coordinated = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;
    return { coordinated, finished: (await decide(await signIn(director, DIRECTOR), "director", coordinated)).body.data! };
  };

  it("is scheduled for the end of the semester when the director approves it, and not when only the coordinator has", async () => {
    await IepReportAutomationService.syncStudent(world.id("ana"));
    const { coordinated, finished } = await approvedSemester();

    expect(coordinated.delivery).toBeNull();
    expect(finished.delivery).toMatchObject({ state: "SCHEDULED", sent_at: null, can_send: false });
    // The end of the semester is the day it goes, or today when that day has passed.
    expect(finished.delivery!.send_on! >= finished.period_end || finished.delivery!.send_on === today()).toBe(true);
  });

  it("is sent by the job on its day, and the teacher can send it sooner, not the coordinator", async () => {
    await addGuardian("Siti Ibu", { is_primary: true });
    await IepReportAutomationService.syncStudent(world.id("ana"));
    const { finished } = await approvedSemester();
    const manager = await signIn(coordinator, MANAGER);
    const cookie = await signIn(teacher, WRITER);
    const planned = (await getReport(cookie, finished.id)).body.data!;
    expect(planned.delivery).toMatchObject({ state: "SCHEDULED", can_send: true });

    expect((await call("PUT", `/api/iep/reports/${finished.id}/delivery`, manager, { expected_version: planned.version, action: "SEND_NOW" })).status).toBe(403);
    const now = await call<IepReportResponse>("PUT", `/api/iep/reports/${finished.id}/delivery`, cookie, { expected_version: planned.version, action: "SEND_NOW" });
    expect(now.status).toBe(200);
    expect(now.body.data!.delivery).toMatchObject({ state: "SENT", guardian_count: 1 });
    // The job on a later day does not send it a second time.
    await IepReportDeliveryService.run(addDays(finished.period_end, 1));
    expect(await prismaClient.iepReportPublication.count({ where: { report_id: finished.id } })).toBe(1);
  });

  it("is taken away by a revision asked by the principal, and is made for the monthly report at the end of its month", async () => {
    await IepReportAutomationService.syncStudent(world.id("ana"));
    await approvedWeeks([W1]);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await summaryOf(cookie, "ana", { report_type: "SEMESTER", period_start: "2026-07-13" })).body.data!)).body.data!;
    const coordinated = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;
    const asked = await decide(await signIn(director, DIRECTOR), "director", coordinated, { command: IepReviewCommand.REQUEST_REVISION, comment: "Too short" });
    expect(asked.body.data!.delivery).toBeNull();

    const month = (await summarize(cookie, "ana")).body.data!;
    const monthSent = (await submit(cookie, month)).body.data!;
    const monthDone = (await decide(await signIn(director, DIRECTOR), "director", (await decide(await signIn(coordinator, MANAGER), "coordinator", monthSent)).body.data!)).body.data!;
    expect(monthDone.status).toBe(IepReportStatus.APPROVED);
    // The monthly report is scheduled once the second stage approved it, for the end of the month or today when that day has passed.
    expect(monthDone.delivery).toMatchObject({ state: "SCHEDULED", sent_at: null });
    expect(monthDone.delivery!.send_on! >= monthDone.period_end || monthDone.delivery!.send_on === today()).toBe(true);
    const stored = await prismaClient.iepReport.findUniqueOrThrow({ where: { id: monthDone.id }, select: { delivery_state: true } });
    expect(stored.delivery_state).toBe("SCHEDULED");
  });
});

describe("reading reports", () => {
  it("lists the reports of a student with their state, and filters by type and status", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    await generate(planId, cookie);

    const all = await listReports(cookie);

    expect(all.body.data!.items[0]).toMatchObject({ student: { full_name: "Ana" }, plan_id: planId, status: IepReportStatus.GENERATED, is_stale: false, version_number: 1 });
    expect((await listReports(cookie, "?report_type=MONTHLY")).body.data!.items).toEqual([]);
    expect((await listReports(cookie, `?status=${IepReportStatus.APPROVED}`)).body.data!.items).toEqual([]);
    expect(all.body.data!.paging).toEqual({ page: 1, size: LIMITS.IEP_REPORT_SIZE_DEFAULT, total: 1, total_pages: 1 });
  });

  it("refuses a student out of reach, a bad size and an unknown report, and shows a reader no action", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
    const report = (await generate(planId, await signIn(teacher, WRITER))).body.data!;

    expect((await listReports(await signIn(other, READER))).status).toBe(403);
    expect((await getReport(await signIn(other, READER), report.id)).status).toBe(403);
    expect((await listReports(await signIn(teacher, READER), `?size=${LIMITS.IEP_REPORT_SIZE_MAX + 1}`)).status).toBe(400);
    expect((await getReport(await signIn(teacher, READER), crypto.randomUUID())).status).toBe(404);
    expect((await getReport(await signIn(teacher, READER), report.id)).body.data).toMatchObject({ can_submit: false, can_review: false });
  });
});

describe("deleting a report", () => {
  const remove = (cookie: string, id: string) => call<{ deleted: boolean }>("DELETE", `/api/iep/reports/${id}`, cookie);

  it("keeps a note in the plan, and lets it be built from nothing again", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    const first = (await generate(planId, cookie)).body.data!;

    expect(await remove(cookie, first.id)).toEqual({ status: 200, body: { data: { deleted: true } } });
    expect(await prismaClient.iepReportVersion.count({ where: { report_id: first.id } })).toBe(0);
    expect((await prismaClient.iepChange.findFirstOrThrow({ where: { action: "REPORT_DELETED" } })).reason).toContain(W2);
    expect((await prismaClient.iepPlan.findUniqueOrThrow({ where: { id: planId } })).closed_at).toBeNull();
    expect((await generate(planId, cookie)).status).toBe(404);
    expect(await IepReportAutomationService.syncWeekly(planId, await userId(teacher))).toBe(true);
    expect((await generate(planId, cookie)).body.data).toMatchObject({ version: 1, status: IepReportStatus.GENERATED });
  });

  it("refuses one that was sent back, was reviewed, or has a publication, and for someone who may not", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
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
    // The week the revision opened is sent again, so the report is not stale when it is published below.
    await prismaClient.iepWeeklyEvidence.updateMany({ where: { plan_id: planId }, data: { status: "SUBMITTED", submitted_at: new Date() } });
    await prismaClient.iepReport.update({ where: { id: asked.id }, data: { status: IepReportStatus.GENERATED } });
    expect((await remove(cookie, asked.id)).body.errors).toBe(IepErrorMessage.REPORT_NOT_DELETABLE);
    await prismaClient.iepReportReview.deleteMany({ where: { report_id: asked.id } });
    await addGuardian("Siti Ibu", { is_primary: true });
    await prismaClient.iepReport.update({ where: { id: asked.id }, data: { status: IepReportStatus.APPROVED } });
    await publish(await signIn(teacher, WRITER), (await getReport(manager, asked.id)).body.data!);
    await prismaClient.iepReport.update({ where: { id: asked.id }, data: { status: IepReportStatus.GENERATED } });
    expect((await remove(cookie, asked.id)).body.errors).toBe(IepErrorMessage.REPORT_NOT_DELETABLE);
  });
});

describe("progress and the review marker", () => {
  const progress = (planId: string, cookie: string) => call<IepProgressResponse>("GET", `/api/iep/plans/${planId}/progress`, cookie);
  const students = (cookie: string, query = "") => call<IepStudentListResponse>("GET", `/api/iep/students${query}`, cookie);
  const awaitingOf = (list: IepStudentListResponse) => Object.fromEntries(list.items.map((item) => [item.student.full_name, item.awaiting_review]));

  it("gives each goal the score of the week, counts the goals and the week, and leaves out a draft", async () => {
    const { planId, goalId } = await weekPlan("ana", teacher, W2);

    const res = (await progress(planId, await signIn(teacher, READER))).body.data!;

    expect(res.goals[0]).toMatchObject({ goal_id: goalId, status: "ACTIVE" });
    expect(res.goals[0]!.points.map((point) => point.week_starting)).toEqual([W2]);
    expect(res.summary).toMatchObject({ active_goals: 1, achieved_goals: 0, weeks_submitted: 1, weeks_expected: 1, reports_awaiting_review: 0 });
    await prismaClient.iepGoal.update({ where: { id: goalId }, data: { status: "ACHIEVED", achieved_at: new Date() } });
    expect((await progress(planId, await signIn(teacher, READER))).body.data!.summary).toMatchObject({ active_goals: 0, achieved_goals: 1 });
  });

  it("gives the whole school year of a student, a goal carried into the next plan as one series, and refuses a student out of reach", async () => {
    const { planId, goalId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, READER);
    const ofStudent = (who: string) => call<IepStudentProgressResponse>("GET", `/api/iep/students/${world.id("ana")}/progress`, who);
    // A goal of another plan that carries on this one is the same goal.
    const carried = await prismaClient.iepGoal.findUniqueOrThrow({ where: { id: goalId } });
    const other = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana"), id: { not: planId } } }).catch(() => null);

    const res = (await ofStudent(cookie)).body.data!;

    expect(res.goals).toHaveLength(1);
    expect(res.goals[0]).toMatchObject({ chain_id: carried.origin_goal_id ?? goalId, number: 1, status: "ACTIVE" });
    expect(res.goals[0]!.points.map((point) => point.week_starting)).toEqual([W2]);
    expect(res.summary).toMatchObject({ active_goals: 1, achieved_goals: 0, weeks_submitted: 1, weeks_expected: 1 });
    expect(res.semesters.length).toBeGreaterThan(0);
    expect(other).toBeNull();
    expect((await call<IepStudentProgressResponse>("GET", `/api/iep/students/${world.id("ana")}/progress`, await signIn(world.coordinatorSecondary, MANAGER, SECONDARY))).status).toBe(403);
  });

  it("counts the reports that wait for the stage of the caller, and refuses a student out of reach", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    await submit(cookie, (await generate(planId, cookie)).body.data!);

    expect((await progress(planId, await signIn(coordinator, MANAGER))).body.data!.summary.reports_awaiting_review).toBe(1);
    expect((await progress(planId, cookie)).body.data!.summary.reports_awaiting_review).toBe(0);
    expect((await progress(planId, await signIn(director, DIRECTOR))).body.data!.summary.reports_awaiting_review).toBe(0);
    expect((await progress(planId, await signIn(world.coordinatorSecondary, MANAGER, SECONDARY))).status).toBe(403);
    expect((await progress(crypto.randomUUID(), cookie)).status).toBe(404);
  });

  it("marks in the student list the reports waiting for the caller's stage, and moves a monthly report to the director once the coordinator approved", async () => {
    await approvedWeeks([W1]);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await summarize(cookie, "ana")).body.data!)).body.data!;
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
    const { report } = await approvedWeek("ana", teacher, W2);

    const res = await publish(await signIn(teacher, WRITER), report);

    expect(res.body.data).toMatchObject({ status: IepReportStatus.APPROVED, can_publish: false });
    expect(res.body.data!.publication).toMatchObject({ number: 1, report_version: 1, published_by: expect.objectContaining({ email: teacher.email, name: expect.any(String) }), guardian_count: 2, acknowledged_count: 0 });
    const text = JSON.stringify((await prismaClient.iepReportPublication.findFirstOrThrow({ where: { report_id: report.id } })).snapshot);
    expect(text).toContain("Greeted two classmates");
    // The family gets the sheet as the school keeps it, and not the people behind it or what is kept in storage.
    for (const hidden of ["storage_key", "checksum", teacher.email, coordinator.email]) expect(text).not.toContain(hidden);
  });

  it("mails each guardian address once, without saying what is in it, and sends nothing while the portal is closed or when the publish is refused", async () => {
    await openPortalToday();
    await addGuardian("Siti Ibu");
    await addGuardian("Budi Wali");
    await addGuardian("Siti Ibu Dua", { email: "siti.ibu@parents.example.com" });
    await addGuardian("Gone Away", { is_active: false });
    const { report } = await approvedWeek("ana", teacher, W2);
    testOutbox.length = 0;

    await publish(await signIn(teacher, WRITER), report, { expected_version: 99 });
    expect(testOutbox).toHaveLength(0);
    await publish(await signIn(teacher, WRITER), report);

    expect(testOutbox.map((mail) => mail.to).sort()).toEqual(["budi.wali@parents.example.com", "siti.ibu@parents.example.com"]);
    const mail = testOutbox[0]!;
    expect(mail.subject).toBe(GUARDIAN_NOTICE_SUBJECT);
    expect(mail.text).toContain(`${env.APP_BASE_URL}${GUARDIAN_SIGN_IN_PATH}`);
    for (const hidden of ["Greeted two classmates", "Warm", "score", teacher.email]) expect(mail.text).not.toContain(hidden);

    await world.reset();
    await closePortalFixture();
    const second = await approvedWeek("ana", teacher, W2);
    testOutbox.length = 0;
    expect((await publish(await signIn(teacher, WRITER), second.report)).status).toBe(200);
    expect(testOutbox).toHaveLength(0);
  });

  it("still publishes when the mail cannot be sent, and keeps that the mail failed with the reason", async () => {
    await openPortalToday();
    await addGuardian("Siti Ibu");
    const { report } = await approvedWeek("ana", teacher, W2);
    const failing = spyOn(mailer, "sendMail").mockRejectedValue(new Error("smtp down"));
    const manager = await signIn(coordinator, MANAGER);

    const res = await publish(await signIn(teacher, WRITER), report);
    failing.mockRestore();

    expect(res.status).toBe(200);
    expect(res.body.data!.publication).toMatchObject({ number: 1 });
    const [guardian] = (await publications(manager, report.id)).body.data!.items[0]!.guardians;
    expect(guardian!.notice).toMatchObject({ state: "FAILED" });
    expect(guardian!.notice!.error).toContain("smtp down");
  });

  it("keeps for each guardian whether the mail went, was left for the day the portal opens, or failed, and shows nothing for a publication made before", async () => {
    await openPortalToday();
    await addGuardian("Siti Ibu");
    const { report } = await approvedWeek("ana", teacher, W2);
    const manager = await signIn(coordinator, MANAGER);

    await publish(await signIn(teacher, WRITER), report);
    const sent = (await publications(manager, report.id)).body.data!.items[0]!.guardians[0]!;
    expect(sent.notice).toMatchObject({ state: "SENT", error: null });
    expect(sent.notice!.at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    await world.reset();
    await closePortalFixture();
    await addGuardian("Budi Wali");
    const second = await approvedWeek("ana", teacher, W2);
    await publish(await signIn(teacher, WRITER), second.report);
    expect((await publications(manager, second.report.id)).body.data!.items[0]!.guardians.map((item) => item.notice?.state)).toEqual(expect.arrayContaining(["SKIPPED"]));

    await prismaClient.iepReportNotice.deleteMany({});
    expect((await publications(manager, second.report.id)).body.data!.items[0]!.guardians.every((item) => item.notice === null)).toBe(true);
  });

  it("mails again only the guardians who did not get the email, shows the result in place, and refuses when nobody is left or the portal is closed", async () => {
    await openPortalToday();
    await addGuardian("Siti Ibu");
    await addGuardian("Budi Wali");
    const { report } = await approvedWeek("ana", teacher, W2);
    const manager = await signIn(coordinator, MANAGER);
    const resend = async () => call<IepReportResponse>("POST", `/api/iep/reports/${report.id}/notices/resend`, await signIn(teacher, WRITER));
    const failing = spyOn(mailer, "sendMail").mockRejectedValueOnce(new Error("smtp down"));
    await publish(await signIn(teacher, WRITER), report);
    failing.mockRestore();
    const states = async () => Object.fromEntries((await publications(manager, report.id)).body.data!.items[0]!.guardians.map((item) => [item.full_name, item.notice?.state]));
    expect(Object.values(await states()).sort()).toEqual(["FAILED", "SENT"]);
    expect((await call<IepReportResponse>("GET", `/api/iep/reports/${report.id}`, await signIn(teacher, WRITER))).body.data!.can_resend).toBe(true);
    testOutbox.length = 0;

    const again = await resend();

    expect(again.status).toBe(200);
    expect(testOutbox).toHaveLength(1);
    expect(Object.values(await states())).toEqual(["SENT", "SENT"]);
    expect(again.body.data!.can_resend).toBe(false);
    expect((await resend()).status).toBe(409);
    expect(testOutbox).toHaveLength(1);

    await prismaClient.iepReportNotice.updateMany({ where: {}, data: { state: "SKIPPED" } });
    await closePortalFixture();
    const closed = await resend();
    expect(closed.status).toBe(409);
    expect(closed.body.errors).toBe(IepErrorMessage.NOTICE_PORTAL_CLOSED);
  });

  it("lets only the teacher of the student mail again, and only for a report that is out", async () => {
    await addGuardian("Siti Ibu");
    const { report } = await approvedWeek("ana", teacher, W2);
    const manager = await signIn(coordinator, MANAGER);
    const cookie = await signIn(teacher, WRITER);

    expect((await call("POST", `/api/iep/reports/${report.id}/notices/resend`, cookie)).status).toBe(409);
    await publish(cookie, report);
    expect((await call("POST", `/api/iep/reports/${report.id}/notices/resend`, manager)).status).toBe(403);
    expect((await call("POST", `/api/iep/reports/${crypto.randomUUID()}/notices/resend`, cookie)).status).toBe(404);
    expect((await call<IepReportResponse>("GET", `/api/iep/reports/${report.id}`, manager)).body.data!.can_resend).toBe(false);
  });

  it("shows the staff what the guardians will read before it is sent, the same as what is published, without the scores, strategies or the people", async () => {
    await addGuardian("Siti Ibu");
    const { report } = await approvedWeek("ana", teacher, W2);
    const manager = await signIn(coordinator, MANAGER);

    const preview = await call<GuardianCopy>("GET", `/api/iep/reports/${report.id}/guardian-preview`, manager);

    expect(preview.status).toBe(200);
    expect(preview.body.data!.snapshot.entries[0]!.response_outcome).toBe("Greeted two classmates");
    expect(preview.body.data).toMatchObject({ class_label: expect.anything(), se_teachers: expect.any(Array) });
    const text = JSON.stringify(preview.body.data);
    for (const hidden of ["storage_key", "checksum", teacher.email, coordinator.email]) expect(text).not.toContain(hidden);
    await publish(await signIn(teacher, WRITER), report);
    const published = (await prismaClient.iepReportPublication.findFirstOrThrow({ where: { report_id: report.id } })).snapshot as unknown as GuardianCopy;
    expect({ ...preview.body.data!, published_at: "" }).toEqual({ ...published, published_at: "" });
    const pdf = await web.request(`/api/iep/reports/${report.id}/guardian-preview/pdf`, { headers: { cookie: manager } });
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
    expect(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
    expect((await web.request(`/api/iep/reports/${report.id}/guardian-preview/pdf`, { headers: { cookie: await signIn(other, WRITER) } })).status).toBe(403);
    expect((await call("GET", `/api/iep/reports/${report.id}/guardian-preview`, await signIn(other, WRITER))).status).toBe(403);
    expect((await call("GET", `/api/iep/reports/${crypto.randomUUID()}/guardian-preview`, manager)).status).toBe(404);
  });

  it("tells the teacher a report can be published, and nobody else, and refuses what is not approved or is stale", async () => {
    await addGuardian("Siti Ibu");
    const { planId, report } = await approvedWeek("ana", teacher, W2);
    const manager = await signIn(coordinator, MANAGER);

    expect((await getReport(await signIn(teacher, WRITER), report.id)).body.data!.can_publish).toBe(true);
    expect((await getReport(manager, report.id)).body.data!.can_publish).toBe(false);
    await reopenWeek(planId, W2);
    expect((await publish(await signIn(teacher, WRITER), report)).body.errors).toBe(IepErrorMessage.REPORT_STALE);
    await prismaClient.iepReport.update({ where: { id: report.id }, data: { status: IepReportStatus.GENERATED } });
    expect((await publish(await signIn(teacher, WRITER), report)).body.errors).toBe(IepErrorMessage.REPORT_NOT_APPROVED);
  });

  it("refuses a student with no active guardian, the same version twice, old versions, and anyone who is not the teacher of the student", async () => {
    await addGuardian("Gone", { is_active: false });
    const { report } = await approvedWeek("ana", teacher, W2);
    const manager = await signIn(coordinator, MANAGER);
    expect((await publish(await signIn(teacher, WRITER), report)).body.errors).toBe(IepErrorMessage.REPORT_NO_GUARDIAN);
    expect((await getReport(await signIn(teacher, WRITER), report.id)).body.data!.can_publish).toBe(false);

    await addGuardian("Siti Ibu");
    expect((await publish(await signIn(teacher, WRITER), report, { expected_version: 99 })).body.errors).toBe(IepErrorMessage.VERSION_CONFLICT);
    expect((await publish(await signIn(teacher, WRITER), report, { expected_report_version_id: crypto.randomUUID() })).body.errors).toBe(IepErrorMessage.REPORT_VERSION_MISMATCH);
    expect((await publish(manager, report)).status).toBe(403);
    expect((await publish(await signIn(director, DIRECTOR), report)).status).toBe(403);
    expect((await publish(await signIn(world.coordinatorSecondary, MANAGER, SECONDARY), report)).status).toBe(403);
    expect(await prismaClient.iepReportPublication.count({ where: { report_id: report.id } })).toBe(0);
    expect((await publish(await signIn(teacher, WRITER), report)).status).toBe(200);
    expect((await publish(await signIn(teacher, WRITER), (await getReport(manager, report.id)).body.data!)).body.errors).toBe(IepErrorMessage.REPORT_ALREADY_PUBLISHED);
  });

  it("supersedes the earlier publication when a new version is approved and published, and keeps the first", async () => {
    await addGuardian("Siti Ibu");
    const manager = await signIn(coordinator, MANAGER);
    const { planId, goalId, report: first } = await approvedWeek("ana", teacher, W2);
    await publish(await signIn(teacher, WRITER), first);
    await reopenWeek(planId, W2);
    await rewrite(planId, goalId, W2, 5);
    const cookie = await signIn(teacher, WRITER);
    const rebuilt = (await generate(planId, cookie)).body.data!;
    const approved = (await decide(manager, "coordinator", (await submit(cookie, rebuilt)).body.data!)).body.data!;

    const res = await publish(await signIn(teacher, WRITER), approved);

    expect(res.body.data!.publication).toMatchObject({ number: 2, report_version: 2 });
    expect((await publications(manager, first.id)).body.data!.items.map((item) => [item.number, item.status, item.report_version])).toEqual([[2, "PUBLISHED", 2], [1, "SUPERSEDED", 1]]);
  });

  it("lists each publication with the guardians and who has read it, keeps a reader who left, and shows the date in the lists", async () => {
    const mother = await addGuardian("Siti Ibu", { is_primary: true });
    const left = await addGuardian("Dewi Bibi", { is_active: false });
    const { report } = await approvedWeek("ana", teacher, W2);
    const manager = await signIn(coordinator, MANAGER);
    await publish(await signIn(teacher, WRITER), report);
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
  // Ana's monthly report and Dee's weekly report, both sent to the coordinator.
  async function sentReports() {
    await approvedWeeks([W1]);
    const month = (await summarize(await signIn(teacher, WRITER), "ana")).body.data!;
    const short = await weekPlan("dee", other, W2);
    const weekly = (await generate(short.planId, await signIn(other, WRITER))).body.data!;
    await submit(await signIn(teacher, WRITER), month);
    await submit(await signIn(other, WRITER), weekly);
    return { month, weekly };
  }

  it("lists what waits for the coordinator, and filters by type", async () => {
    await sentReports();
    const manager = await signIn(coordinator, MANAGER);

    const all = await queue(manager, `stage=${IepReviewStage.COORDINATOR}`);

    expect(all.body.data!.items.map((item) => item.report_type).sort()).toEqual([IepReportType.MONTHLY, IepReportType.WEEKLY]);
    expect(all.body.data!.items[0]).toMatchObject({ status: IepReportStatus.COORDINATOR_REVIEW });
    expect((await queue(manager, `stage=${IepReviewStage.COORDINATOR}&report_type=MONTHLY`)).body.data!.items.map((item) => item.student.full_name)).toEqual(["Ana"]);
  });

  it("lists for the director only the monthly, mid semester and semester reports that the coordinator approved", async () => {
    const { month, weekly } = await sentReports();
    const manager = await signIn(coordinator, MANAGER);
    const waiting = await queue(await signIn(director, DIRECTOR), `stage=${IepReviewStage.DIRECTOR}`);
    await decide(manager, "coordinator", (await getReport(manager, month.id)).body.data!);
    await decide(manager, "coordinator", (await getReport(manager, weekly.id)).body.data!);

    const after = await queue(await signIn(director, DIRECTOR), `stage=${IepReviewStage.DIRECTOR}`);

    expect(waiting.body.data!.items).toEqual([]);
    expect(after.body.data!.items.map((item) => item.report_type)).toEqual([IepReportType.MONTHLY]);
  });

  it("lists the approved and the revision requested ones on request", async () => {
    const { month, weekly } = await sentReports();
    const manager = await signIn(coordinator, MANAGER);
    await decide(manager, "coordinator", (await getReport(manager, weekly.id)).body.data!);
    await decide(manager, "coordinator", (await getReport(manager, month.id)).body.data!, { command: IepReviewCommand.REQUEST_REVISION, comment: "More detail" });

    const approved = await queue(manager, `stage=${IepReviewStage.COORDINATOR}&queue=${IepReportQueue.APPROVED}`);
    const revision = await queue(manager, `stage=${IepReviewStage.COORDINATOR}&queue=${IepReportQueue.REVISION_REQUESTED}`);
    const all = await queue(manager, `stage=${IepReviewStage.COORDINATOR}&queue=${IepReportQueue.ALL}`);

    expect(approved.body.data!.items.map((item) => item.student.full_name)).toContain("Dee");
    expect(revision.body.data!.items.map((item) => item.student.full_name)).toEqual(["Ana"]);
    expect(all.body.data!.items.length).toBeGreaterThanOrEqual(3);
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

describe("delivery of a weekly report to the guardians", () => {
  const today = () => todayIn(SCHOOL_TIME_ZONE);
  const deliver = (cookie: string, report: IepReportResponse, body: Record<string, unknown>) => call<IepReportResponse>("PUT", `/api/iep/reports/${report.id}/delivery`, cookie, { expected_version: report.version, ...body });
  const stored = (id: string) => prismaClient.iepReport.findUniqueOrThrow({ where: { id }, select: { delivery_state: true, send_on: true, delivery_note: true } });
  const approved = async () => (await approvedWeek("ana", teacher, W2)).report;

  it("is scheduled for the guardians when the coordinator approves the weekly report, for today when its week is over, and only the teacher can send it", async () => {
    const report = await approved();

    expect(report.delivery).toMatchObject({ state: "SCHEDULED", send_on: today(), sent_at: null, note: null, can_send: false });
    expect((await getReport(await signIn(teacher, WRITER), report.id)).body.data!.delivery).toMatchObject({ state: "SCHEDULED", can_send: true });
    expect(await stored(report.id)).toMatchObject({ delivery_state: "SCHEDULED" });
  });

  it("is sent by the job on the day, on behalf of the coordinator who approved it, and not twice", async () => {
    const report = await approved();
    await addGuardian("Siti Ibu", { is_primary: true });

    expect(await IepReportDeliveryService.run(today())).toBe(1);
    expect(await IepReportDeliveryService.run(today())).toBe(0);

    const after = (await getReport(await signIn(teacher, WRITER), report.id)).body.data!;
    expect(after.delivery).toMatchObject({ state: "SENT", guardian_count: 1, acknowledged_count: 0, can_send: false });
    expect(after.delivery!.sent_at).not.toBeNull();
    const publication = await prismaClient.iepReportPublication.findFirstOrThrow({ where: { report_id: report.id } });
    expect(publication.published_by_id).toBe(await userId(coordinator));
  });

  it("is sent at once by the teacher with Send Now, and not by the coordinator, nor a second time", async () => {
    const first = await approved();
    await addGuardian("Siti Ibu", { is_primary: true });
    const manager = await signIn(coordinator, MANAGER);
    const cookie = await signIn(teacher, WRITER);

    expect((await deliver(manager, first, { action: IepDeliveryAction.SEND_NOW })).status).toBe(403);
    const now = await deliver(cookie, first, { action: IepDeliveryAction.SEND_NOW });

    expect(now.status).toBe(200);
    expect(now.body.data!.delivery).toMatchObject({ state: "SENT", can_send: false });
    expect((await deliver(cookie, now.body.data!, { action: IepDeliveryAction.SEND_NOW })).status).toBe(409);
    const publication = await prismaClient.iepReportPublication.findFirstOrThrow({ where: { report_id: first.id } });
    expect(publication.published_by_id).toBe(await userId(teacher));
  });

  it("is marked sent by a publish made by hand, which is the teacher's too", async () => {
    const second = await approved();
    await addGuardian("Siti Ibu", { is_primary: true });

    expect((await publish(await signIn(coordinator, MANAGER), second)).status).toBe(403);
    const manual = await publish(await signIn(teacher, WRITER), second);

    expect(manual.body.data!.delivery).toMatchObject({ state: "SENT" });
  });

  it("fails with the reason when the student has no guardian, and does not try again every hour", async () => {
    const report = await approved();

    expect(await IepReportDeliveryService.run(today())).toBe(0);

    expect(await stored(report.id)).toMatchObject({ delivery_state: "FAILED", delivery_note: IepErrorMessage.DELIVERY_NOTE_NO_GUARDIAN });
    expect((await getReport(await signIn(coordinator, MANAGER), report.id)).body.data!.delivery).toMatchObject({ state: "FAILED", note: IepErrorMessage.DELIVERY_NOTE_NO_GUARDIAN });
    await addGuardian("Siti Ibu", { is_primary: true });
    expect(await IepReportDeliveryService.run(today())).toBe(0);
  });

  it("is refused for another action, a field it does not know, a stale version, and a report that is not approved", async () => {
    const report = await approved();
    const cookie = await signIn(teacher, WRITER);

    // Holding it and choosing another day are not offered.
    expect((await deliver(cookie, report, { action: "HOLD" })).status).toBe(400);
    expect((await deliver(cookie, report, { action: "SCHEDULE", send_on: addDays(today(), 1) })).status).toBe(400);
    expect((await deliver(cookie, report, { action: IepDeliveryAction.SEND_NOW, extra: 1 })).status).toBe(400);
    expect((await call("PUT", `/api/iep/reports/${report.id}/delivery`, cookie, { action: IepDeliveryAction.SEND_NOW, expected_version: report.version + 5 })).status).toBe(409);
    await prismaClient.iepReport.update({ where: { id: report.id }, data: { status: IepReportStatus.GENERATED } });
    expect((await deliver(cookie, report, { action: IepDeliveryAction.SEND_NOW })).body.errors).toBe(IepErrorMessage.DELIVERY_NOT_ALLOWED);
  });

  it("takes the schedule away when a revision is asked", async () => {
    const { planId } = await weekPlan("ana", teacher, W2);
    const cookie = await signIn(teacher, WRITER);
    const sent = (await submit(cookie, (await generate(planId, cookie)).body.data!)).body.data!;

    const asked = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Look again" })).body.data!;

    expect(asked.delivery).toBeNull();
    expect(await stored(asked.id)).toEqual({ delivery_state: null, send_on: null, delivery_note: null });
  });

  it("has no schedule for a report that is not weekly: it is published by hand after the director", async () => {
    await approvedWeeks([W1, W2]);
    const month = (await summarize(await signIn(teacher, WRITER), "ana")).body.data!;

    expect(month.delivery).toBeNull();
    expect(await stored(month.id)).toEqual({ delivery_state: null, send_on: null, delivery_note: null });
  });
});
