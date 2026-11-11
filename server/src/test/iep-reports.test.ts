import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { web } from "../application/web";
import { AuthErrorMessage } from "../constants/auth";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { CacheKey, cacheKey } from "../constants/cache";
import { IepCoverageStatus, IepErrorMessage, IepReportQueue, IepReviewCommand, IepReviewStage } from "../constants/iep";
import { GUARDIAN_NOTICE_SUBJECT, GUARDIAN_SIGN_IN_PATH } from "../constants/guardian-auth";
import { LIMITS } from "../constants/limits";
import { IepReportStatus, IepReportType, IepReviewDecision } from "../generated/prisma/client";
import { env } from "../lib/env";
import * as mailer from "../lib/mailer";
import { testOutbox } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { IepDesignResponse, IepProgressResponse, IepStudentListResponse } from "../model/iep-model";
import { toParentSafeReport } from "../model/iep-report-model";
import type { IepCoverageResponse, IepReportListResponse, IepReportResponse } from "../model/iep-report-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { IepProgressService } from "../service/iep-progress-service";
import { StudentSyncService } from "../service/student-sync-service";
import { SupportSyncService } from "../service/support-sync-service";
import { addDays, mondayOf, todayIn } from "../utils/date";
import { centralId } from "./academic-fixtures";
import { closePortalFixture, openPortalToday } from "./portal-fixtures";
import { centralClass, deleteAllTestData, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { centralSpecialEducation, centralStudent, centralSupport } from "./student-fixtures";
import { createPersonTracker, TEST_RUN_ID, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const teacher = people.create("rp-teacher");
const otherTeacher = people.create("rp-teacher-2");
const coordinator = people.create("rp-coordinator");
const director = people.create("rp-director");
const faraway = people.create("rp-director-far");

const UNIT = centralId("primary");
const FAR_UNIT = centralId("elsewhere");
const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const READER = [Permission.USE, Permission.IEP_READ];
const MANAGER = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
const DIRECTOR = [Permission.USE, Permission.IEP_READ, Permission.IEP_APPROVE];

// Semester 1 of the test year runs 13 July to 18 December, with its mid point on 30 September.
const WEEK_A = "2026-09-14";
const WEEK_B = "2026-10-12";
const SEMESTER_START = "2026-07-13";
const WEEK_SEPT_7 = "2026-09-07";

let ids: Record<string, string> = {};
let goalId = "";

async function signIn(person: TestPerson, permissions: Permission[], unit = UNIT) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  FakeCentral.employeeUnit(person.sub, unit);
  return hubCookie(person);
}

async function call<T>(method: string, path: string, cookie: string, body: unknown = {}) {
  const res = await web.request(path, {
    method,
    headers: { cookie, ...(method === "GET" ? {} : { "content-type": "application/json" }) },
    ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const reportsPath = (student: string) => `/api/iep/students/${ids[student]}/reports`;
const generate = (cookie: string, body: Record<string, unknown> = {}, student = "ana") => call<IepReportResponse>("POST", reportsPath(student), cookie, { report_type: IepReportType.WEEKLY, period_start: WEEK_A, expected_version: 0, ...body });
const getReport = (cookie: string, id: string) => call<IepReportResponse>("GET", `/api/iep/reports/${id}`, cookie);
const listReports = (cookie: string, query = "", student = "ana") => call<IepReportListResponse>("GET", `${reportsPath(student)}${query}`, cookie);
const submit = (cookie: string, report: IepReportResponse, over: Record<string, unknown> = {}) =>
  call<IepReportResponse>("POST", `/api/iep/reports/${report.id}/submit`, cookie, { expected_version: report.version, expected_report_version_id: report.current.id, ...over });
const decide = (cookie: string, stage: "coordinator" | "director", report: IepReportResponse, over: Record<string, unknown> = {}) =>
  call<IepReportResponse>("POST", `/api/iep/reports/${report.id}/${stage}-decision`, cookie, { command: IepReviewCommand.APPROVE, expected_version: report.version, expected_report_version_id: report.current.id, ...over });
const queue = (cookie: string, query: string) => call<IepReportListResponse>("GET", `/api/iep/report-queue?${query}`, cookie);

const entry = (over: Record<string, unknown> = {}) => ({
  goal_id: goalId,
  expected_goal_lifecycle_version: 1,
  score: 3,
  achievement_confirmed: false,
  strategy_support: "Picture cards",
  response_outcome: "Greeted two classmates",
  strengths: "Warm",
  support_needs: "A reminder",
  home_school_connection: "Practise at home",
  ...over,
});

// Writes and submits the evidence of a week, as the teacher.
async function submitWeek(week: string, over: Record<string, unknown> = {}) {
  const cookie = await signIn(teacher, WRITER);
  const base = `/api/iep/students/${ids.ana}/evidence`;
  const saved = await call("PUT", base, cookie, { week_starting: week, expected_version: 0, entries: [entry(over)] });
  expect(saved.status).toBe(200);
  const done = await call("POST", `${base}/submit`, cookie, { week_starting: week, expected_version: 1, entries: [entry(over)] });
  expect(done.status).toBe(200);
}

async function readyPlan() {
  const manager = await signIn(coordinator, MANAGER);
  const added = await call<IepDesignResponse>("POST", `/api/iep/students/${ids.ana}/goals`, await signIn(teacher, WRITER), {
    goal_points: ["Greets a classmate"],
    strategy_points: ["Visual schedule"],
    criteria_points: ["Four days of five"],
    effective_from: "2026-08-01",
    effective_to: "2027-12-31",
  });
  const ready = await call<IepDesignResponse>("PUT", `/api/iep/students/${ids.ana}/readiness`, manager, { expected_version: added.body.data!.version, readiness: "READY" });
  expect(ready.status).toBe(200);
  goalId = ready.body.data!.goals[0]!.id;
  // Weeks before the plan was ready are not asked for. These tests use weeks of the past, so the plan is ready from far on
  // unless a test says otherwise with readySince.
  await readySince("2027-01-01");
}

const readySince = (date: string) =>
  prismaClient.iepChange.updateMany({ where: { plan: { student_id: ids.ana }, action: "READINESS_CHANGED" }, data: { created_at: new Date(`${date}T03:00:00Z`) } });

// Ready plan, with weeks A and B of evidence submitted.
async function seedEvidence() {
  await readyPlan();
  await submitWeek(WEEK_A);
  await submitWeek(WEEK_B, { score: 5 });
}

const weekly = async () => (await generate(await signIn(teacher, WRITER))).body.data!;
// Changes the evidence of week A: the manager opens it again and the teacher submits a different score.
const changeWeekA = async () => {
  await reopenWeekA();
  const cookie = await signIn(teacher, WRITER);
  const base = `/api/iep/students/${ids.ana}/evidence`;
  const week = await call<{ version: number }>("GET", `${base}?week_starting=${WEEK_A}`, cookie);
  const body = { week_starting: WEEK_A, expected_version: week.body.data!.version, entries: [entry({ score: 4 })] };
  expect((await call("PUT", base, cookie, body)).status).toBe(200);
  expect((await call("POST", `${base}/submit`, cookie, { ...body, expected_version: body.expected_version + 1 })).status).toBe(200);
};

const reopenWeekA = async () => {
  const manager = await signIn(coordinator, MANAGER);
  const week = await call<{ version: number }>("GET", `/api/iep/students/${ids.ana}/evidence?week_starting=${WEEK_A}`, manager);
  return call("POST", `/api/iep/students/${ids.ana}/evidence/reopen`, manager, { week_starting: WEEK_A, expected_version: week.body.data!.version, reason: "Fix", confirmed: true });
};

describe("IEP reports", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a")]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([centralStudent("ana", { full_name: "Ana" }), centralStudent("dee", { full_name: "Dee" })]);
    FakeCentral.specialEducation([centralSpecialEducation("ana", { need_types: ["LEARNING"] }), centralSpecialEducation("dee", { need_types: ["SENSORY"] })]);
    await StudentSyncService.syncStudents();
    const supportBy = (student: string, member: TestPerson) =>
      centralSupport(student, `rp-${student}`, { workforce_member: { ...centralSupport(student, `rp-${student}`).workforce_member, person_id: member.sub, email: member.email } });
    FakeCentral.supports([supportBy("ana", teacher), supportBy("dee", otherTeacher)]);
    await SupportSyncService.syncSupports();
    const students = await prismaClient.student.findMany({ where: { central_id: { in: ["ana", "dee"].map((label) => centralId(label)) } } });
    ids = Object.fromEntries(students.map((student) => [student.nick_name, student.id]));
  });

  const clear = async () => {
    const studentIds = Object.values(ids);
    await prismaClient.iepReportPublication.deleteMany({ where: { report: { student_id: { in: studentIds } } } });
    await prismaClient.iepReport.deleteMany({ where: { student_id: { in: studentIds } } });
    await prismaClient.guardian.deleteMany({ where: { student_id: { in: studentIds } } });
    await prismaClient.iepWeeklyEvidence.deleteMany({ where: { student_id: { in: studentIds } } });
    await prismaClient.attendanceRecord.deleteMany({ where: { student_id: { in: studentIds } } });
    await prismaClient.schoolHoliday.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
    await prismaClient.iepPlan.deleteMany({ where: { student_id: { in: studentIds } } });
    await prismaClient.iepChange.deleteMany({ where: { plan_id: null } });
    await prismaClient.iepIncompleteAllowance.deleteMany();
  };

  beforeEach(async () => {
    await clear();
    await seedEvidence();
  });

  afterAll(async () => {
    await closePortalFixture();
    FakeCentral.resetStudents();
    FakeCentral.specialEducation([]);
    FakeCentral.resetSupports();
    FakeCentral.resetClasses();
    await clear();
    await deleteAllTestData();
    await people.cleanup();
  });

  describe("making a report", () => {
    it("builds a weekly report from the evidence submitted in that week", async () => {
      const res = await generate(await signIn(teacher, WRITER));

      expect(res.status).toBe(200);
      const report = res.body.data!;
      expect(report).toMatchObject({ report_type: IepReportType.WEEKLY, period_start: WEEK_A, period_end: addDays(WEEK_A, 6), status: IepReportStatus.GENERATED, version: 1, is_stale: false, can_generate: false, can_submit: true, can_review: false });
      expect(report.current).toMatchObject({ version_number: 1, generated_by: teacher.email });
      expect(report.current.snapshot).toMatchObject({ student: { full_name: "Ana" }, report_type: IepReportType.WEEKLY, period_start: WEEK_A });
      expect(report.current.snapshot.goals).toMatchObject([{ goal_id: goalId, goal_text: "Greets a classmate", latest_score: 3, evidence_count: 1, status: "ACTIVE" }]);
      expect(report.current.snapshot.entries.map((item) => [item.week_starting, item.score])).toEqual([[WEEK_A, 3]]);
      expect(report.reviews).toEqual([]);
    });

    it("builds a monthly report of the weeks inside the month, and a semester report of both weeks", async () => {
      const cookie = await signIn(teacher, WRITER);
      // A semester is made once it ended, so this one ends before today.
      const semesterRow = { start_date: new Date(`${SEMESTER_START}T00:00:00Z`) };
      const { end_date: semesterEnd } = await prismaClient.semester.findFirstOrThrow({ where: semesterRow, select: { end_date: true } });
      await prismaClient.semester.updateMany({ where: semesterRow, data: { end_date: new Date("2026-10-30T00:00:00Z") } });

      let month: IepReportResponse;
      let semester: IepReportResponse;
      try {
        month = (await generate(cookie, { report_type: IepReportType.MONTHLY, period_start: "2026-09-01" })).body.data!;
        semester = (await generate(cookie, { report_type: IepReportType.SEMESTER, period_start: SEMESTER_START })).body.data!;
      } finally {
        await prismaClient.semester.updateMany({ where: semesterRow, data: { end_date: semesterEnd } });
      }

      expect(month).toMatchObject({ period_start: "2026-09-01", period_end: "2026-09-30" });
      expect(month.current.snapshot.entries.map((item) => item.week_starting)).toEqual([WEEK_A]);
      expect(semester).toMatchObject({ period_end: "2026-10-30" });
      expect(semester.current.snapshot.entries.map((item) => item.week_starting)).toEqual([WEEK_A, WEEK_B]);
      expect(semester.current.snapshot.goals[0]).toMatchObject({ latest_score: 5, evidence_count: 2 });
    });

    it("ends a mid semester report at the mid point of the semester", async () => {
      const res = await generate(await signIn(teacher, WRITER), { report_type: IepReportType.MID_SEMESTER, period_start: SEMESTER_START });

      expect(res.body.data).toMatchObject({ period_start: SEMESTER_START, period_end: "2026-09-30" });
      expect(res.body.data!.current.snapshot.entries.map((item) => item.week_starting)).toEqual([WEEK_A]);
    });

    it("follows the calendar: a weekly report starts on a Monday, a monthly one on the first, a semester one on its first day", async () => {
      const cookie = await signIn(teacher, WRITER);
      expect((await generate(cookie, { period_start: addDays(WEEK_A, 1) })).body.errors).toBe(IepErrorMessage.PERIOD_NOT_WEEK);
      expect((await generate(cookie, { report_type: IepReportType.MONTHLY, period_start: "2026-09-02" })).body.errors).toBe(IepErrorMessage.PERIOD_NOT_MONTH);
      expect((await generate(cookie, { report_type: IepReportType.SEMESTER, period_start: "2026-07-14" })).body.errors).toBe(IepErrorMessage.PERIOD_NOT_SEMESTER);
      expect((await generate(cookie, { report_type: IepReportType.MID_SEMESTER, period_start: "2026-07-14" })).status).toBe(400);
    });

    it("refuses a mid semester report while Central has sent no mid point", async () => {
      await prismaClient.semester.updateMany({ where: { start_date: new Date(`${SEMESTER_START}T00:00:00Z`) }, data: { half_end_date: null } });
      const res = await generate(await signIn(teacher, WRITER), { report_type: IepReportType.MID_SEMESTER, period_start: SEMESTER_START });
      await prismaClient.semester.updateMany({ where: { start_date: new Date(`${SEMESTER_START}T00:00:00Z`) }, data: { half_end_date: new Date("2026-09-30T00:00:00Z") } });

      expect(res.status).toBe(400);
      expect(res.body.errors).toBe(IepErrorMessage.PERIOD_NO_HALF);
    });

    it("refuses a period that has not started", async () => {
      const res = await generate(await signIn(teacher, WRITER), { report_type: IepReportType.SEMESTER, period_start: "2027-01-04" });
      expect(res.status).toBe(400);
      expect(res.body.errors).toBe(IepErrorMessage.PERIOD_NOT_STARTED);
    });

    it("needs submitted evidence in the period, and leaves drafts out", async () => {
      const cookie = await signIn(teacher, WRITER);
      const empty = await generate(cookie, { period_start: addDays(WEEK_A, 21) });
      await call("PUT", `/api/iep/students/${ids.ana}/evidence`, cookie, { week_starting: addDays(WEEK_A, 21), expected_version: 0, entries: [entry()] });
      const draftOnly = await generate(cookie, { period_start: addDays(WEEK_A, 21) });

      expect(empty.status).toBe(400);
      expect(empty.body.errors).toBe(IepErrorMessage.REPORT_NO_EVIDENCE);
      expect(draftOnly.status).toBe(400);
    });

    it("needs a ready IEP", async () => {
      await prismaClient.iepPlan.updateMany({ where: { student_id: ids.ana }, data: { readiness: "DRAFT" } });
      const res = await generate(await signIn(teacher, WRITER));
      expect(res.status).toBe(409);
      expect(res.body.errors).toBe(IepErrorMessage.REPORT_NEEDS_READY_PLAN);
    });

    it("builds the same period again as a new version, and refuses a stale version number", async () => {
      const cookie = await signIn(teacher, WRITER);
      const first = (await generate(cookie)).body.data!;
      await changeWeekA();

      const stale = await generate(cookie, { expected_version: 0 });
      const again = await generate(cookie, { expected_version: first.version });

      expect(stale.status).toBe(409);
      expect(stale.body.errors).toBe(IepErrorMessage.VERSION_CONFLICT);
      expect(again.body.data).toMatchObject({ version: 2, status: IepReportStatus.GENERATED });
      expect(again.body.data!.current.version_number).toBe(2);
      expect(await prismaClient.iepReportVersion.count({ where: { report_id: first.id } })).toBe(2);
    });

    it("does not build a report again while nothing changed, whether it was only generated or sent back", async () => {
      const cookie = await signIn(teacher, WRITER);
      const first = (await generate(cookie)).body.data!;

      const same = await generate(cookie, { expected_version: first.version });
      expect(same.status).toBe(409);
      expect(same.body.errors).toBe(IepErrorMessage.REPORT_UNCHANGED);

      const sent = (await submit(cookie, first)).body.data!;
      const asked = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Add detail" })).body.data!;
      const afterRevision = await generate(cookie, { expected_version: asked.version });
      expect(afterRevision.body.errors).toBe(IepErrorMessage.REPORT_UNCHANGED);
    });

    it("refuses a teacher who does not support the student, and a reader", async () => {
      expect((await generate(await signIn(otherTeacher, WRITER))).status).toBe(403);
      expect((await generate(await signIn(teacher, READER))).status).toBe(403);
    });

    it("keeps the coordinator from building it, who reviews what the teacher builds", async () => {
      expect((await generate(await signIn(coordinator, MANAGER))).status).toBe(403);
      expect(await prismaClient.iepReport.count({ where: { student_id: ids.ana! } })).toBe(0);
    });

    it("rejects an unknown field, a bad type and a bad date", async () => {
      const cookie = await signIn(teacher, WRITER);
      expect((await generate(cookie, { surprise: true })).status).toBe(400);
      expect((await generate(cookie, { report_type: "DAILY" })).body.errors).toBeDefined();
      expect((await generate(cookie, { period_start: "2026-9-14" })).status).toBe(400);
    });
  });

  describe("reading reports", () => {
    it("lists the reports of a student with their state, and filters by type and status", async () => {
      const cookie = await signIn(teacher, WRITER);
      await generate(cookie);
      await generate(cookie, { report_type: IepReportType.MONTHLY, period_start: "2026-09-01" });

      const all = await listReports(cookie);
      const monthly = await listReports(cookie, `?report_type=${IepReportType.MONTHLY}`);
      const approved = await listReports(cookie, `?status=${IepReportStatus.APPROVED}`);

      expect(all.body.data!.items).toHaveLength(2);
      expect(all.body.data!.items[0]).toMatchObject({ student: { full_name: "Ana" }, status: IepReportStatus.GENERATED, is_stale: false, version_number: 1 });
      expect(monthly.body.data!.items.map((item) => item.report_type)).toEqual([IepReportType.MONTHLY]);
      expect(approved.body.data!.items).toEqual([]);
      expect(all.body.data!.paging).toEqual({ page: 1, size: LIMITS.IEP_REPORT_SIZE_DEFAULT, total: 2, total_pages: 1 });
    });

    it("refuses a student out of reach, a bad size and an unknown report", async () => {
      const report = await weekly();
      expect((await listReports(await signIn(otherTeacher, READER))).status).toBe(403);
      expect((await getReport(await signIn(otherTeacher, READER), report.id)).status).toBe(403);
      expect((await listReports(await signIn(teacher, READER), `?size=${LIMITS.IEP_REPORT_SIZE_MAX + 1}`)).status).toBe(400);
      expect((await getReport(await signIn(teacher, READER), crypto.randomUUID())).status).toBe(404);
    });

    it("shows a reader the report without any action", async () => {
      const report = await weekly();
      const res = await getReport(await signIn(teacher, READER), report.id);
      expect(res.body.data).toMatchObject({ can_generate: false, can_submit: false, can_review: false });
    });
  });

  describe("when the evidence changes", () => {
    it("marks the report stale, in the list too, and refuses to send it", async () => {
      const report = await weekly();
      await reopenWeekA();
      const cookie = await signIn(teacher, WRITER);

      const detail = await getReport(cookie, report.id);
      const list = await listReports(cookie);
      const send = await submit(cookie, report);

      expect(detail.body.data).toMatchObject({ is_stale: true, can_submit: false, can_generate: true });
      expect(list.body.data!.items[0]!.is_stale).toBe(true);
      expect(send.status).toBe(409);
      expect(send.body.errors).toBe(IepErrorMessage.REPORT_STALE);
    });

    it("is fresh again when the report is built again from the new evidence", async () => {
      const report = await weekly();
      await reopenWeekA();
      await submitWeekAgain();
      const cookie = await signIn(teacher, WRITER);

      const again = await generate(cookie, { expected_version: report.version });

      expect(again.body.data).toMatchObject({ is_stale: false, version: 2 });
    });

    async function submitWeekAgain() {
      const cookie = await signIn(teacher, WRITER);
      const base = `/api/iep/students/${ids.ana}/evidence`;
      const week = await call<{ version: number }>("GET", `${base}?week_starting=${WEEK_A}`, cookie);
      const body = { week_starting: WEEK_A, expected_version: week.body.data!.version, entries: [entry({ score: 4 })] };
      expect((await call("PUT", base, cookie, body)).status).toBe(200);
      expect((await call("POST", `${base}/submit`, cookie, { ...body, expected_version: body.expected_version + 1 })).status).toBe(200);
    }
  });

  describe("review", () => {
    it("sends a report to the coordinator, and keeps it in the trail", async () => {
      const report = await weekly();
      const res = await submit(await signIn(teacher, WRITER), report);

      expect(res.body.data).toMatchObject({ status: IepReportStatus.COORDINATOR_REVIEW, version: 2, can_submit: false, can_generate: false });
      expect(res.body.data!.reviews.map((review) => [review.decision, review.actor])).toEqual([[IepReviewDecision.SUBMITTED, teacher.email]]);
    });

    it("refuses a send with an old version, a report that was generated again, or one already in review", async () => {
      const report = await weekly();
      const cookie = await signIn(teacher, WRITER);

      expect((await submit(cookie, report, { expected_version: 9 })).body.errors).toBe(IepErrorMessage.VERSION_CONFLICT);
      expect((await submit(cookie, report, { expected_report_version_id: crypto.randomUUID() })).body.errors).toBe(IepErrorMessage.REPORT_VERSION_MISMATCH);
      const sent = (await submit(cookie, report)).body.data!;
      const again = await submit(cookie, sent);
      expect(again.status).toBe(409);
      expect(again.body.errors).toBe(IepErrorMessage.REPORT_NOT_SUBMITTABLE);
    });

    it("ends a weekly report with the coordinator", async () => {
      const sent = (await submit(await signIn(teacher, WRITER), await weekly())).body.data!;

      const res = await decide(await signIn(coordinator, MANAGER), "coordinator", sent);

      expect(res.body.data).toMatchObject({ status: IepReportStatus.APPROVED, can_review: false });
      expect(res.body.data!.reviews.map((review) => review.decision)).toEqual([IepReviewDecision.SUBMITTED, IepReviewDecision.COORDINATOR_APPROVED]);
    });

    it("sends a periodic report on to the director, who ends it", async () => {
      const cookie = await signIn(teacher, WRITER);
      const month = (await generate(cookie, { report_type: IepReportType.MONTHLY, period_start: "2026-09-01" })).body.data!;
      const sent = (await submit(cookie, month)).body.data!;

      const coordinated = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;
      const finished = await decide(await signIn(director, DIRECTOR), "director", coordinated);

      expect(coordinated).toMatchObject({ status: IepReportStatus.DIRECTOR_REVIEW, can_review: false });
      expect(finished.body.data).toMatchObject({ status: IepReportStatus.APPROVED });
      expect(finished.body.data!.reviews.map((review) => review.decision)).toEqual([IepReviewDecision.SUBMITTED, IepReviewDecision.COORDINATOR_APPROVED, IepReviewDecision.DIRECTOR_APPROVED]);
    });

    it("tells each reviewer whether it is their turn", async () => {
      const cookie = await signIn(teacher, WRITER);
      const sent = (await submit(cookie, await weekly())).body.data!;

      expect((await getReport(await signIn(coordinator, MANAGER), sent.id)).body.data!.can_review).toBe(true);
      expect((await getReport(await signIn(director, DIRECTOR), sent.id)).body.data!.can_review).toBe(false);
    });

    it("asks for a revision with a comment, and the teacher builds the report again and sends it anew", async () => {
      const cookie = await signIn(teacher, WRITER);
      const sent = (await submit(cookie, await weekly())).body.data!;
      const manager = await signIn(coordinator, MANAGER);

      const noComment = await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION });
      const asked = await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Add the home connection" });
      const teacherView = (await getReport(cookie, sent.id)).body.data!;
      await changeWeekA();
      const rebuilt = await generate(cookie, { expected_version: asked.body.data!.version });
      const resent = await submit(cookie, rebuilt.body.data!);

      expect(teacherView).toMatchObject({ can_submit: true });
      expect(noComment.status).toBe(400);
      expect(noComment.body.errors).toContain(IepErrorMessage.COMMENT_REQUIRED);
      expect(asked.body.data).toMatchObject({ status: IepReportStatus.REVISION_REQUESTED, can_submit: false });
      expect(asked.body.data!.reviews.at(-1)).toMatchObject({ decision: IepReviewDecision.COORDINATOR_REVISION_REQUESTED, comment: "Add the home connection" });
      expect(resent.body.data!.status).toBe(IepReportStatus.COORDINATOR_REVIEW);
      expect(resent.body.data!.reviews.map((review) => review.report_version)).toEqual([1, 1, 2]);
    });

    it("lets the director ask for a revision too, which goes back to the teacher", async () => {
      const cookie = await signIn(teacher, WRITER);
      const month = (await generate(cookie, { report_type: IepReportType.MONTHLY, period_start: "2026-09-01" })).body.data!;
      const sent = (await submit(cookie, month)).body.data!;
      const coordinated = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;

      const res = await decide(await signIn(director, DIRECTOR), "director", coordinated, { command: IepReviewCommand.REQUEST_REVISION, comment: "Too short" });

      expect(res.body.data!.status).toBe(IepReportStatus.REVISION_REQUESTED);
      expect(res.body.data!.reviews.at(-1)!.decision).toBe(IepReviewDecision.DIRECTOR_REVISION_REQUESTED);
    });

    it("refuses an approval when the evidence changed, but still lets a revision be asked", async () => {
      const sent = (await submit(await signIn(teacher, WRITER), await weekly())).body.data!;
      await reopenWeekA();
      const manager = await signIn(coordinator, MANAGER);

      const approve = await decide(manager, "coordinator", sent);
      const revise = await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "The week was reopened" });

      expect(approve.status).toBe(409);
      expect(approve.body.errors).toBe(IepErrorMessage.REPORT_STALE);
      expect(revise.status).toBe(200);
    });

    it("refuses a decision on a report that is not waiting for that review, or with an old version", async () => {
      const report = await weekly();
      const manager = await signIn(coordinator, MANAGER);
      const notSent = await decide(manager, "coordinator", report);
      const sent = (await submit(await signIn(teacher, WRITER), report)).body.data!;

      expect(notSent.status).toBe(409);
      expect(notSent.body.errors).toBe(IepErrorMessage.REPORT_NOT_IN_REVIEW);
      expect((await decide(manager, "coordinator", sent, { expected_version: 99 })).body.errors).toBe(IepErrorMessage.VERSION_CONFLICT);
      expect((await decide(manager, "coordinator", sent, { expected_report_version_id: crypto.randomUUID() })).body.errors).toBe(IepErrorMessage.REPORT_VERSION_MISMATCH);
      expect((await decide(await signIn(director, DIRECTOR), "director", sent)).body.errors).toBe(IepErrorMessage.REPORT_NOT_IN_REVIEW);
    });

    it("refuses a decision from someone without the permission of that stage", async () => {
      const sent = (await submit(await signIn(teacher, WRITER), await weekly())).body.data!;

      for (const [person, permissions, stage] of [
        [teacher, WRITER, "coordinator"],
        [director, DIRECTOR, "coordinator"],
        [coordinator, MANAGER, "director"],
        [teacher, WRITER, "director"],
      ] as const) {
        const res = await decide(await signIn(person, permissions), stage, sent);
        expect(res.status).toBe(403);
      }
    });

    it("keeps a director of another unit away from the students of this one", async () => {
      const sent = (await submit(await signIn(teacher, WRITER), await weekly())).body.data!;
      const res = await decide(await signIn(faraway, DIRECTOR, FAR_UNIT), "director", sent);
      expect(res.status).toBe(403);
      expect((await getReport(await signIn(faraway, DIRECTOR, FAR_UNIT), sent.id)).status).toBe(403);
    });

    it("keeps a report in review, or approved with unchanged evidence, from being built again", async () => {
      const cookie = await signIn(teacher, WRITER);
      const sent = (await submit(cookie, await weekly())).body.data!;
      const inReview = await generate(cookie, { expected_version: sent.version });
      const approved = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;
      const current = await generate(cookie, { expected_version: approved.version });

      expect(inReview.status).toBe(409);
      expect(inReview.body.errors).toBe(IepErrorMessage.REPORT_IN_REVIEW);
      expect(current.status).toBe(409);
      expect(current.body.errors).toBe(IepErrorMessage.REPORT_APPROVED_CURRENT);
    });

    it("lets an approved report be built again once its evidence changed, which starts the review over", async () => {
      const cookie = await signIn(teacher, WRITER);
      const sent = (await submit(cookie, await weekly())).body.data!;
      const approved = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;
      await reopenWeekA();
      const base = `/api/iep/students/${ids.ana}/evidence`;
      const week = await call<{ version: number }>("GET", `${base}?week_starting=${WEEK_A}`, cookie);
      const body = { week_starting: WEEK_A, expected_version: week.body.data!.version, entries: [entry({ score: 5 })] };
      await call("PUT", base, cookie, body);
      await call("POST", `${base}/submit`, cookie, { ...body, expected_version: body.expected_version + 1 });

      const again = await generate(cookie, { expected_version: approved.version });

      expect(again.status).toBe(200);
      expect(again.body.data).toMatchObject({ status: IepReportStatus.GENERATED, is_stale: false });
    });
  });

  describe("the weeks a report asks for", () => {
    const coverage = (cookie: string, type: string, start: string) =>
      call<IepCoverageResponse>("GET", `/api/iep/students/${ids.ana}/report-coverage?report_type=${type}&period_start=${start}`, cookie);
    const statuses = async (type: string, start: string) => (await coverage(await signIn(teacher, READER), type, start)).body.data!.weeks.map((week) => [week.week_starting, week.status]);
    const holiday = async (name: string, from: string, to: string) =>
      prismaClient.schoolHoliday.create({ data: { name: `${TEST_RUN_ID}-${name}`, start_date: new Date(`${from}T00:00:00Z`), end_date: new Date(`${to}T00:00:00Z`), created_by_id: (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: coordinator.sub } })).id } });
    const away = async (status: "SICK" | "EXCUSED_ABSENCE", days: string[]) => {
      const student = await prismaClient.student.findUniqueOrThrow({ where: { id: ids.ana! }, select: { class_id: true } });
      const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: teacher.sub } });
      await prismaClient.attendanceRecord.createMany({ data: days.map((day) => ({ student_id: ids.ana!, class_id: student.class_id!, date: new Date(`${day}T00:00:00Z`), status, recorded_by_id: user.id })) });
    };
    const SEPTEMBER = [WEEK_SEPT_7, WEEK_A, "2026-09-21", "2026-09-28"];
    const monthly = async () => generate(await signIn(teacher, WRITER), { report_type: IepReportType.MONTHLY, period_start: "2026-09-01" });

    it("asks for every week of a month once the plan was ready, and refuses the report while one is missing", async () => {
      await readySince("2026-08-01");

      expect(await statuses(IepReportType.MONTHLY, "2026-09-01")).toEqual([[WEEK_SEPT_7, IepCoverageStatus.MISSING], [WEEK_A, IepCoverageStatus.SUBMITTED], ["2026-09-21", IepCoverageStatus.MISSING], ["2026-09-28", IepCoverageStatus.MISSING]]);
      const res = await monthly();
      expect(res.status).toBe(409);
      expect(res.body.errors).toBe(IepErrorMessage.REPORT_COVERAGE_INCOMPLETE);
      expect((await coverage(await signIn(teacher, READER), IepReportType.MONTHLY, "2026-09-01")).body.data!.complete).toBe(false);
    });

    it("counts a draft week as owed, and builds the report once every week is submitted", async () => {
      await readySince("2026-08-01");
      for (const week of [WEEK_SEPT_7, "2026-09-21"]) await submitWeek(week);
      const cookie = await signIn(teacher, WRITER);
      await call("PUT", `/api/iep/students/${ids.ana}/evidence`, cookie, { week_starting: "2026-09-28", expected_version: 0, entries: [entry()] });

      expect((await statuses(IepReportType.MONTHLY, "2026-09-01")).at(-1)).toEqual(["2026-09-28", IepCoverageStatus.DRAFT]);
      expect((await monthly()).status).toBe(409);

      expect((await call("POST", `/api/iep/students/${ids.ana}/evidence/submit`, cookie, { week_starting: "2026-09-28", expected_version: 1, entries: [entry()] })).status).toBe(200);
      const done = await monthly();
      expect(done.status).toBe(200);
      expect(done.body.data!.current.snapshot.entries.map((item) => item.week_starting)).toEqual(SEPTEMBER);
      expect((await coverage(cookie, IepReportType.MONTHLY, "2026-09-01")).body.data!.complete).toBe(true);
    });

    describe("going on before every week was written", () => {
      const REASON = "The teacher was away for two weeks";
      const MONTHLY = { report_type: IepReportType.MONTHLY, period_start: "2026-09-01" };
      const allow = (cookie: string, over: Record<string, unknown> = {}) => call<IepCoverageResponse>("POST", `/api/iep/students/${ids.ana}/incomplete-allowance`, cookie, { ...MONTHLY, reason: REASON, ...over });
      const revoke = (cookie: string, query = "report_type=MONTHLY&period_start=2026-09-01") => call<IepCoverageResponse>("DELETE", `/api/iep/students/${ids.ana}/incomplete-allowance?${query}`, cookie);
      const build = (cookie: string, over: Record<string, unknown> = {}) => generate(cookie, { ...MONTHLY, ...over });

      it("refuses a build before every week was written, unless the coordinator allowed it", async () => {
        await readySince("2026-08-01");

        const refused = await build(await signIn(teacher, WRITER));

        expect(refused.status).toBe(409);
        expect(refused.body.errors).toBe(IepErrorMessage.REPORT_COVERAGE_INCOMPLETE);
        expect(await prismaClient.iepReport.count({ where: { student_id: ids.ana!, report_type: IepReportType.MONTHLY } })).toBe(0);
      });

      it("no longer takes the reason in the build: the coordinator gives it with the permission", async () => {
        await readySince("2026-08-01");

        const res = await build(await signIn(teacher, WRITER), { incomplete_reason: REASON });

        expect(res.status).toBe(400);
      });

      it("lets the coordinator allow it with a reason, and shows the permission in the coverage of the period", async () => {
        await readySince("2026-08-01");

        const res = await allow(await signIn(coordinator, MANAGER));

        expect(res.status).toBe(200);
        expect(res.body.data!.incomplete_allowance).toMatchObject({ reason: REASON, granted_by: coordinator.email });
        const seen = await coverage(await signIn(teacher, WRITER), IepReportType.MONTHLY, "2026-09-01");
        expect(seen.body.data!.incomplete_allowance).toMatchObject({ reason: REASON });
        expect(await prismaClient.iepChange.count({ where: { action: "INCOMPLETE_ALLOWED", student_id: ids.ana! } })).toBe(1);
      });

      it("is the coordinator's to give: not the teacher, not a reader", async () => {
        await readySince("2026-08-01");

        expect((await allow(await signIn(teacher, WRITER))).status).toBe(403);
        expect((await allow(await signIn(teacher, READER))).status).toBe(403);
        expect(await prismaClient.iepIncompleteAllowance.count({ where: { student_id: ids.ana! } })).toBe(0);
      });

      it("needs a reason, a monthly or semester period that is over, a week written, and a week owed", async () => {
        await readySince("2026-08-01");
        const cookie = await signIn(coordinator, MANAGER);

        expect((await allow(cookie, { reason: "  " })).status).toBe(400);
        expect((await allow(cookie, { reason: undefined })).body.errors).toBe(IepErrorMessage.ALLOWANCE_REASON_REQUIRED);
        expect((await allow(cookie, { report_type: IepReportType.WEEKLY, period_start: WEEK_A })).body.errors).toBe(IepErrorMessage.ALLOWANCE_WEEKLY);
        const now = todayIn(SCHOOL_TIME_ZONE);
        expect((await allow(cookie, { period_start: `${now.slice(0, 7)}-01` })).body.errors).toBe(IepErrorMessage.REPORT_PERIOD_NOT_ENDED);
        for (const week of [WEEK_SEPT_7, "2026-09-14", "2026-09-21", "2026-09-28"]) await prismaClient.iepWeeklyEvidence.deleteMany({ where: { student_id: ids.ana!, week_starting: new Date(`${week}T00:00:00Z`) } });
        expect((await allow(cookie)).body.errors).toBe(IepErrorMessage.ALLOWANCE_NOT_NEEDED);
      });

      it("builds the report with how many weeks were written of those asked for, and the reason of the coordinator", async () => {
        await readySince("2026-08-01");
        await submitWeek("2026-09-28");
        await allow(await signIn(coordinator, MANAGER));

        const res = await build(await signIn(teacher, WRITER));

        expect(res.status).toBe(200);
        expect(res.body.data!.current.snapshot).toMatchObject({ weeks_expected: 4, weeks_written: 2, incomplete: { reason: REASON } });
        const note = await prismaClient.iepChange.findFirstOrThrow({ where: { action: "REPORT_INCOMPLETE_ACKNOWLEDGED" } });
        expect(note.reason).toContain(REASON);
      });

      it("changes the reason when the coordinator allows it again, and takes the permission back", async () => {
        await readySince("2026-08-01");
        const cookie = await signIn(coordinator, MANAGER);
        await allow(cookie);

        expect((await allow(cookie, { reason: "A new reason" })).body.data!.incomplete_allowance).toMatchObject({ reason: "A new reason" });
        expect(await prismaClient.iepIncompleteAllowance.count({ where: { student_id: ids.ana! } })).toBe(1);
        const taken = await revoke(cookie);

        expect(taken.body.data!.incomplete_allowance).toBeNull();
        expect((await build(await signIn(teacher, WRITER))).status).toBe(409);
        expect(await prismaClient.iepChange.count({ where: { action: "INCOMPLETE_REVOKED", student_id: ids.ana! } })).toBe(1);
        expect((await revoke(await signIn(teacher, WRITER))).status).toBe(403);
      });

      it("lets it go to review and be approved, since the coordinator already allowed it, and still waits for the period to end", async () => {
        await readySince("2026-08-01");
        await allow(await signIn(coordinator, MANAGER));
        const cookie = await signIn(teacher, WRITER);
        const report = (await build(cookie)).body.data!;

        const sent = await submit(cookie, report);
        expect(sent.status).toBe(200);
        const approved = await decide(await signIn(coordinator, MANAGER), "coordinator", sent.body.data!);
        expect(approved.status).toBe(200);

        const now = todayIn(SCHOOL_TIME_ZONE);
        const running = await generate(cookie, { report_type: IepReportType.MONTHLY, period_start: `${now.slice(0, 7)}-01` });
        expect(running.status).toBe(409);
        expect(running.body.errors).toBe(IepErrorMessage.REPORT_PERIOD_NOT_ENDED);
      });

      it("leaves no mark when every week was written after all, even with a permission", async () => {
        await readySince("2026-08-01");
        for (const week of [WEEK_SEPT_7, "2026-09-21", "2026-09-28"]) await submitWeek(week);
        await prismaClient.iepIncompleteAllowance.create({ data: { student_id: ids.ana!, report_type: IepReportType.MONTHLY, period_start: new Date("2026-09-01T00:00:00Z"), reason: REASON, granted_by_id: (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: coordinator.sub } })).id } });

        const complete = (await build(await signIn(teacher, WRITER))).body.data!;

        expect(complete.current.snapshot).toMatchObject({ weeks_expected: 4, weeks_written: 4 });
        expect(complete.current.snapshot.incomplete).toBeUndefined();
        expect(await prismaClient.iepChange.count({ where: { action: "REPORT_INCOMPLETE_ACKNOWLEDGED" } })).toBe(0);
      });

      it("hands the guardian only the count of weeks, not the reason", async () => {
        await readySince("2026-08-01");
        await allow(await signIn(coordinator, MANAGER));
        const report = (await build(await signIn(teacher, WRITER))).body.data!;

        const safe = toParentSafeReport(report.current.snapshot, new Date());

        expect(safe).toMatchObject({ weeks_expected: 4, weeks_written: 1 });
        expect(JSON.stringify(safe)).not.toContain(REASON);
      });
    });

    describe("the students whose notes are late", () => {
      const students = (cookie: string) => call<IepStudentListResponse>("GET", "/api/iep/students", cookie);
      const periodRow = async (over: Record<string, unknown>) => {
        const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: coordinator.sub } });
        return prismaClient.guardianAccessPeriod.create({
          data: { name: `${TEST_RUN_ID} late`, opens_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), 1)}T00:00:00Z`), closes_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), 5)}T00:00:00Z`), fill_deadline: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), -1)}T00:00:00Z`), created_by_id: user.id, ...over },
        });
      };
      afterEach(async () => {
        await prismaClient.guardianAccessPeriod.deleteMany({ where: { name: `${TEST_RUN_ID} late` } });
      });

      it("counts the weeks still empty in the days the period covers, once the deadline has passed", async () => {
        await readySince("2026-08-01");
        await signIn(coordinator, MANAGER);
        await periodRow({ covers_from: new Date("2026-09-07T00:00:00Z"), covers_to: new Date("2026-09-27T00:00:00Z") });

        const list = (await students(await signIn(coordinator, MANAGER))).body.data!.items;

        // Weeks of 7, 14 and 21 September: the 14th was written.
        expect(list.find((item) => item.student.full_name === "Ana")!.overdue_weeks).toBe(2);
      });

      it("counts nothing before the deadline, after the portal closed, or when the period covers no days", async () => {
        await readySince("2026-08-01");
        await signIn(coordinator, MANAGER);
        const covers = { covers_from: new Date("2026-09-07T00:00:00Z"), covers_to: new Date("2026-09-27T00:00:00Z") };
        const overdueOf = async () => (await students(await signIn(coordinator, MANAGER))).body.data!.items.find((item) => item.student.full_name === "Ana")!.overdue_weeks;

        const before = await periodRow({ ...covers, fill_deadline: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), 1)}T00:00:00Z`), opens_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), 3)}T00:00:00Z`) });
        expect(await overdueOf()).toBe(0);
        await prismaClient.guardianAccessPeriod.delete({ where: { id: before.id } });

        await periodRow({ ...covers, opens_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), -9)}T00:00:00Z`), closes_on: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), -5)}T00:00:00Z`), fill_deadline: new Date(`${addDays(todayIn(SCHOOL_TIME_ZONE), -11)}T00:00:00Z`) });
        expect(await overdueOf()).toBe(0);
        await prismaClient.guardianAccessPeriod.deleteMany({ where: { name: `${TEST_RUN_ID} late` } });

        await periodRow({});
        expect(await overdueOf()).toBe(0);
      });
    });

    it("does not ask for a week with no school day, and a holiday of some days still leaves the week owed", async () => {
      await readySince("2026-08-01");
      await holiday("break", "2026-09-21", "2026-09-25");
      await holiday("monday", "2026-09-28", "2026-09-28");

      const weeks = (await coverage(await signIn(teacher, READER), IepReportType.MONTHLY, "2026-09-01")).body.data!.weeks;

      expect(weeks.map((week) => week.status)).toEqual([IepCoverageStatus.MISSING, IepCoverageStatus.SUBMITTED, IepCoverageStatus.HOLIDAY, IepCoverageStatus.MISSING]);
      expect(weeks[2]!.note).toBe(`${TEST_RUN_ID}-break`);
    });

    it("does not ask for a week the student was away every school day, sick or excused, and still asks when one day was spent at school", async () => {
      await readySince("2026-08-01");
      await away("SICK", ["2026-09-07", "2026-09-08", "2026-09-09"]);
      await away("EXCUSED_ABSENCE", ["2026-09-10", "2026-09-11"]);
      await away("SICK", ["2026-09-21", "2026-09-22", "2026-09-23", "2026-09-24"]);

      expect((await statuses(IepReportType.MONTHLY, "2026-09-01")).map(([, status]) => status)).toEqual([IepCoverageStatus.EXCUSED, IepCoverageStatus.SUBMITTED, IepCoverageStatus.MISSING, IepCoverageStatus.MISSING]);
    });

    it("does not count an unexcused absence, and lets the report through once the other weeks are done", async () => {
      await readySince("2026-08-01");
      await away("SICK", ["2026-09-07", "2026-09-08", "2026-09-09", "2026-09-10", "2026-09-11"]);
      await holiday("break", "2026-09-21", "2026-09-25");
      await submitWeek("2026-09-28");
      const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: teacher.sub } });
      const student = await prismaClient.student.findUniqueOrThrow({ where: { id: ids.ana! }, select: { class_id: true } });
      await prismaClient.attendanceRecord.updateMany({ where: { student_id: ids.ana!, date: new Date("2026-09-11T00:00:00Z") }, data: { status: "UNEXCUSED_ABSENCE", recorded_by_id: user.id, class_id: student.class_id! } });
      expect((await monthly()).status).toBe(409);

      await prismaClient.attendanceRecord.updateMany({ where: { student_id: ids.ana!, date: new Date("2026-09-11T00:00:00Z") }, data: { status: "SICK" } });

      expect((await monthly()).status).toBe(200);
    });

    it("asks for nothing before the plan was ready, or when no goal was in effect, or after the goal was achieved", async () => {
      await readySince("2026-09-16");
      expect((await statuses(IepReportType.MONTHLY, "2026-09-01")).map(([, status]) => status)).toEqual([IepCoverageStatus.NOT_READY, IepCoverageStatus.SUBMITTED, IepCoverageStatus.MISSING, IepCoverageStatus.MISSING]);

      await readySince("2026-07-01");
      expect((await statuses(IepReportType.MONTHLY, "2026-07-01")).map(([, status]) => status)).toEqual([IepCoverageStatus.NO_GOAL, IepCoverageStatus.NO_GOAL, IepCoverageStatus.NO_GOAL, IepCoverageStatus.MISSING]);

      await prismaClient.iepGoal.update({ where: { id: goalId }, data: { achieved_at: new Date("2026-09-16T03:00:00Z") } });
      expect((await statuses(IepReportType.MONTHLY, "2026-09-01")).map(([, status]) => status)).toEqual([IepCoverageStatus.MISSING, IepCoverageStatus.SUBMITTED, IepCoverageStatus.NO_GOAL, IepCoverageStatus.NO_GOAL]);
    });

    it("does not ask for a week that has not started, and makes no report of a period that has not ended", async () => {
      await readySince("2026-08-01");
      const today = todayIn(SCHOOL_TIME_ZONE);
      const month = `${today.slice(0, 7)}-01`;
      const cookie = await signIn(teacher, WRITER);

      const { body } = await coverage(cookie, IepReportType.MONTHLY, month);
      const upcoming = body.data!.weeks.filter((week) => week.week_starting > today);
      const res = await generate(cookie, { report_type: IepReportType.MONTHLY, period_start: month });

      expect(body.data).toMatchObject({ period_ended: false, complete: false });
      expect(upcoming.every((week) => week.status === IepCoverageStatus.UPCOMING)).toBe(true);
      expect(res.status).toBe(409);
      expect(res.body.errors).toBe(IepErrorMessage.REPORT_PERIOD_NOT_ENDED);
      expect((await coverage(cookie, IepReportType.MONTHLY, "2026-09-01")).body.data!.period_ended).toBe(true);
    });

    it("refuses to send a periodic report for review, or approve it, while a week of it is owed, but lets a revision be asked", async () => {
      await readySince("2026-08-01");
      for (const week of [WEEK_SEPT_7, "2026-09-21", "2026-09-28"]) await submitWeek(week);
      const cookie = await signIn(teacher, WRITER);
      const month = (await monthly()).body.data!;
      const sent = (await submit(cookie, month)).body.data!;
      // The week is taken back to a draft, as a report made before this rule would have it.
      await prismaClient.iepWeeklyEvidence.updateMany({ where: { student_id: ids.ana!, week_starting: new Date(`${WEEK_SEPT_7}T00:00:00Z`) }, data: { status: "DRAFT" } });
      const reviewer = await signIn(coordinator, MANAGER);

      const approve = await decide(reviewer, "coordinator", sent);
      const revision = await decide(reviewer, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "Write the week first" });

      expect(approve.status).toBe(409);
      expect(approve.body.errors).toBe(IepErrorMessage.REPORT_COVERAGE_INCOMPLETE);
      expect(revision.status).toBe(200);
      const again = (await submit(cookie, revision.body.data!)).body;
      expect(again.errors).toBe(IepErrorMessage.REPORT_COVERAGE_INCOMPLETE);
    });

    it("lets the report through when no week was submitted at all, so it refuses for that reason", async () => {
      await readySince("2027-01-01");
      await prismaClient.iepWeeklyEvidence.deleteMany({ where: { student_id: ids.ana! } });

      const res = await generate(await signIn(teacher, WRITER), { report_type: IepReportType.MONTHLY, period_start: "2026-09-01" });

      expect(res.body.errors).toBe(IepErrorMessage.REPORT_NO_EVIDENCE);
    });

    it("refuses a weekly report and weekly evidence for a week with no school, and says why on the week", async () => {
      await holiday("break", "2026-09-21", "2026-09-25");
      const cookie = await signIn(teacher, WRITER);

      const report = await generate(cookie, { period_start: "2026-09-21" });
      const save = await call("PUT", `/api/iep/students/${ids.ana}/evidence`, cookie, { week_starting: "2026-09-21", expected_version: 0, entries: [entry()] });
      const week = await call<{ no_school: boolean; holiday_names: string[]; can_write: boolean }>("GET", `/api/iep/students/${ids.ana}/evidence?week_starting=2026-09-21`, cookie);

      expect(report.body.errors).toBe(IepErrorMessage.PERIOD_NO_SCHOOL);
      expect(save.body.errors).toBe(IepErrorMessage.WEEK_NO_SCHOOL);
      expect(week.body.data).toMatchObject({ no_school: true, holiday_names: [`${TEST_RUN_ID}-break`], can_write: false });
      const open = await call<{ no_school: boolean; can_write: boolean }>("GET", `/api/iep/students/${ids.ana}/evidence?week_starting=${WEEK_A}`, cookie);
      expect(open.body.data).toMatchObject({ no_school: false });
    });

    it("lets a reader see the weeks, refuses a student out of reach, and rejects bad input", async () => {
      const reader = await signIn(teacher, READER);
      expect((await coverage(reader, IepReportType.MONTHLY, "2026-09-01")).status).toBe(200);
      expect((await coverage(await signIn(faraway, MANAGER, FAR_UNIT), IepReportType.MONTHLY, "2026-09-01")).status).toBe(403);
      expect((await coverage(reader, IepReportType.MONTHLY, "2026-09-02")).body.errors).toBe(IepErrorMessage.PERIOD_NOT_MONTH);
      expect((await coverage(reader, "NOPE", "2026-09-01")).status).toBe(400);
      expect((await call("GET", `/api/iep/students/${ids.ana}/report-coverage?report_type=MONTHLY`, reader)).status).toBe(400);
    });
  });

  describe("deleting a report", () => {
    const remove = (cookie: string, id: string) => call<{ deleted: boolean }>("DELETE", `/api/iep/reports/${id}`, cookie);

    it("removes a report nobody has sent for review, so it can be built from nothing again, and keeps a note in the plan", async () => {
      const cookie = await signIn(teacher, WRITER);
      const first = (await generate(cookie)).body.data!;

      const res = await remove(cookie, first.id);

      expect(res).toEqual({ status: 200, body: { data: { deleted: true } } });
      expect((await getReport(cookie, first.id)).status).toBe(404);
      expect(await prismaClient.iepReportVersion.count({ where: { report_id: first.id } })).toBe(0);
      const note = await prismaClient.iepChange.findFirstOrThrow({ where: { action: "REPORT_DELETED" } });
      expect(note.reason).toBe(`WEEKLY report of ${WEEK_A}`);
      expect((await generate(cookie)).body.data).toMatchObject({ version: 1, status: IepReportStatus.GENERATED });
    });

    it("keeps the coordinator from removing it", async () => {
      const first = await weekly();

      expect((await remove(await signIn(coordinator, MANAGER), first.id)).status).toBe(403);
    });

    it("refuses a report that is in review, was sent back, or is approved", async () => {
      const cookie = await signIn(teacher, WRITER);
      const manager = await signIn(coordinator, MANAGER);
      const sent = (await submit(cookie, await weekly())).body.data!;
      expect(await remove(cookie, sent.id)).toEqual({ status: 409, body: { errors: IepErrorMessage.REPORT_NOT_DELETABLE } });

      const asked = (await decide(manager, "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "More detail" })).body.data!;
      expect((await remove(cookie, asked.id)).status).toBe(409);

      await changeWeekA();
      const rebuilt = (await generate(cookie, { expected_version: asked.version })).body.data!;
      const resent = (await submit(cookie, rebuilt)).body.data!;
      const approved = (await decide(manager, "coordinator", resent)).body.data!;
      expect((await remove(cookie, approved.id)).status).toBe(409);
      expect(await prismaClient.iepReport.count({ where: { id: approved.id } })).toBe(1);
    });

    it("refuses a report that was built again after a revision, because it has been reviewed", async () => {
      const cookie = await signIn(teacher, WRITER);
      const sent = (await submit(cookie, await weekly())).body.data!;
      const asked = (await decide(await signIn(coordinator, MANAGER), "coordinator", sent, { command: IepReviewCommand.REQUEST_REVISION, comment: "More detail" })).body.data!;
      await changeWeekA();
      const rebuilt = (await generate(cookie, { expected_version: asked.version })).body.data!;
      expect(rebuilt.status).toBe(IepReportStatus.GENERATED);

      expect((await remove(cookie, rebuilt.id)).body.errors).toBe(IepErrorMessage.REPORT_NOT_DELETABLE);
    });

    it("refuses a report that is not only generated, even when nothing was reviewed", async () => {
      const cookie = await signIn(teacher, WRITER);
      const first = await weekly();
      await prismaClient.iepReport.update({ where: { id: first.id }, data: { status: IepReportStatus.REVISION_REQUESTED } });

      expect((await remove(cookie, first.id)).status).toBe(409);
    });

    it("refuses a report that has a publication", async () => {
      await prismaClient.guardian.create({ data: { central_id: centralId("del-guardian"), student_id: ids.ana!, full_name: "Siti Ibu", email: "siti.del@parents.example.com", relationship: "MOTHER", is_primary: true, synced_at: new Date() } });
      const cookie = await signIn(teacher, WRITER);
      const manager = await signIn(coordinator, MANAGER);
      const approved = (await decide(manager, "coordinator", (await submit(cookie, await weekly())).body.data!)).body.data!;
      await call("POST", `/api/iep/reports/${approved.id}/publish`, manager, { expected_version: approved.version, expected_report_version_id: approved.current.id });
      await prismaClient.iepReport.update({ where: { id: approved.id }, data: { status: IepReportStatus.GENERATED } });

      expect((await remove(cookie, approved.id)).body.errors).toBe(IepErrorMessage.REPORT_NOT_DELETABLE);
    });

    it("is for someone who writes reports of the student, and refuses an unknown or malformed report", async () => {
      const first = await weekly();

      expect((await remove(await signIn(otherTeacher, WRITER), first.id)).status).toBe(403);
      expect((await remove(await signIn(teacher, READER), first.id)).status).toBe(403);
      expect((await remove(await signIn(faraway, MANAGER, FAR_UNIT), first.id)).status).toBe(403);
      expect((await remove(await signIn(teacher, WRITER), crypto.randomUUID())).status).toBe(404);
      expect((await remove(await signIn(teacher, WRITER), "nope")).status).toBe(400);
    });
  });

  describe("progress and the review marker", () => {
    const progress = (cookie: string, student = "ana") => call<IepProgressResponse>("GET", `/api/iep/students/${ids[student]}/progress`, cookie);
    const students = (cookie: string, query = "") => call<IepStudentListResponse>("GET", `/api/iep/students${query}`, cookie);
    const awaitingOf = (list: IepStudentListResponse) => Object.fromEntries(list.items.map((item) => [item.student.full_name, item.awaiting_review]));
    const sendWeekly = async () => (await submit(await signIn(teacher, WRITER), await weekly())).body.data!;

    it("gives each goal the score of every submitted week, oldest first, and counts the goals", async () => {
      const recent = addDays(mondayOf(todayIn("Asia/Jakarta")), -14);
      await submitWeek(recent, { score: 4 });

      const res = (await progress(await signIn(teacher, READER))).body.data!;

      expect(res.goals).toHaveLength(1);
      expect(res.goals[0]).toMatchObject({ goal_id: goalId, goal_text: "Greets a classmate", status: "ACTIVE" });
      expect(res.goals[0]!.points.at(-1)).toEqual({ week_starting: recent, score: 4 });
      expect(res.goals[0]!.points.map((point) => point.week_starting)).toEqual([...res.goals[0]!.points.map((point) => point.week_starting)].sort());
      expect(res.summary).toMatchObject({ active_goals: 1, achieved_goals: 0, reports_awaiting_review: 0 });
    });

    it("leaves out a week that was only a draft, and counts a goal that was achieved", async () => {
      const recent = addDays(mondayOf(todayIn("Asia/Jakarta")), -7);
      const cookie = await signIn(teacher, WRITER);
      await call("PUT", `/api/iep/students/${ids.ana}/evidence`, cookie, { week_starting: recent, expected_version: 0, entries: [entry({ score: 1 })] });
      await prismaClient.iepGoal.update({ where: { id: goalId }, data: { status: "ACHIEVED", achieved_at: new Date() } });

      const res = (await progress(cookie)).body.data!;

      expect(res.goals[0]!.points.some((point) => point.week_starting === recent)).toBe(false);
      expect(res.summary).toMatchObject({ active_goals: 0, achieved_goals: 1 });
    });

    it("counts the weeks of the semester that were written against the weeks that are asked for", async () => {
      await readySince("2026-08-01");

      expect(await IepProgressService.semesterWeeks(ids.ana!, "2026-10-14")).toEqual({ submitted: 2, expected: 12 });
      expect(await IepProgressService.semesterWeeks(ids.ana!, "2027-08-01")).toBeNull();
    });

    it("counts the reports that wait for the stage of the caller, and nothing for anyone else", async () => {
      await sendWeekly();

      expect((await progress(await signIn(coordinator, MANAGER))).body.data!.summary.reports_awaiting_review).toBe(1);
      expect((await progress(await signIn(teacher, WRITER))).body.data!.summary.reports_awaiting_review).toBe(0);
      expect((await progress(await signIn(director, DIRECTOR))).body.data!.summary.reports_awaiting_review).toBe(0);
    });

    it("refuses a student out of reach, and one that does not exist", async () => {
      expect((await progress(await signIn(faraway, MANAGER, FAR_UNIT))).status).toBe(403);
      expect((await call("GET", `/api/iep/students/${crypto.randomUUID()}/progress`, await signIn(teacher, READER))).status).toBe(404);
      expect((await call("GET", "/api/iep/students/nope/progress", await signIn(teacher, READER))).status).toBe(400);
    });

    it("marks in the student list the reports waiting for the stage of the caller", async () => {
      await sendWeekly();

      const coordinatorList = (await students(await signIn(coordinator, MANAGER))).body.data!;
      const teacherList = (await students(await signIn(teacher, WRITER))).body.data!;

      expect(awaitingOf(coordinatorList).Ana).toBe(1);
      expect(awaitingOf(teacherList).Ana).toBe(0);
    });

    it("filters the student list to those with a report waiting, by stage, and to nobody for a caller who reviews nothing", async () => {
      await sendWeekly();
      const manager = await signIn(coordinator, MANAGER);

      expect((await students(manager, "?awaiting_review=true")).body.data!.items.map((item) => item.student.full_name)).toEqual(["Ana"]);
      expect((await students(manager, "?awaiting_review=false")).body.data!.items.length).toBeGreaterThanOrEqual(1);
      expect((await students(await signIn(director, DIRECTOR), "?awaiting_review=true")).body.data!.items).toEqual([]);
      expect((await students(await signIn(teacher, WRITER), "?awaiting_review=true")).body.data!.items).toEqual([]);
      expect((await students(manager, "?awaiting_review=maybe")).status).toBe(400);
    });

    it("moves a periodic report to the director's list once the coordinator approved it", async () => {
      const cookie = await signIn(teacher, WRITER);
      const month = (await generate(cookie, { report_type: IepReportType.MONTHLY, period_start: "2026-09-01" })).body.data!;
      const sent = (await submit(cookie, month)).body.data!;
      const manager = await signIn(coordinator, MANAGER);
      expect(awaitingOf((await students(manager)).body.data!).Ana).toBe(1);

      await decide(manager, "coordinator", sent);

      expect(awaitingOf((await students(manager)).body.data!).Ana).toBe(0);
      const director_ = await signIn(director, DIRECTOR);
      expect((await students(director_, "?awaiting_review=true")).body.data!.items.map((item) => item.student.full_name)).toEqual(["Ana"]);
    });
  });

  describe("publishing to guardians", () => {
    const publish = (cookie: string, report: IepReportResponse, over: Record<string, unknown> = {}) =>
      call<IepReportResponse>("POST", `/api/iep/reports/${report.id}/publish`, cookie, { expected_version: report.version, expected_report_version_id: report.current.id, ...over });
    const publications = (cookie: string, reportId: string) =>
      call<{ items: { id: string; number: number; status: string; report_version: number; guardians: { id: string; full_name: string; relationship: string; acknowledged_at: string | null }[] }[] }>("GET", `/api/iep/reports/${reportId}/publications`, cookie);

    const addGuardian = (name: string, over: Record<string, unknown> = {}) =>
      prismaClient.guardian.create({
        data: { central_id: centralId(`pub-${name}`), student_id: ids.ana!, full_name: name, email: `${name.toLowerCase().replace(" ", ".")}@parents.example.com`, relationship: "MOTHER", is_primary: false, synced_at: new Date(), ...over },
      });

    async function approvedWeekly() {
      const cookie = await signIn(teacher, WRITER);
      const sent = (await submit(cookie, await weekly())).body.data!;
      return (await decide(await signIn(coordinator, MANAGER), "coordinator", sent)).body.data!;
    }

    it("shows the guardians a parent-safe copy of an approved report, and says how many can read it", async () => {
      await addGuardian("Siti Ibu", { is_primary: true });
      await addGuardian("Budi Wali", { relationship: "GUARDIAN" });
      const report = await approvedWeekly();

      const res = await publish(await signIn(coordinator, MANAGER), report);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ status: IepReportStatus.APPROVED, can_publish: false });
      expect(res.body.data!.publication).toMatchObject({ number: 1, report_version: 1, published_by: coordinator.email, guardian_count: 2, acknowledged_count: 0 });
      const stored = await prismaClient.iepReportPublication.findFirstOrThrow({ where: { report_id: report.id } });
      const text = JSON.stringify(stored.snapshot);
      expect(stored.snapshot).toMatchObject({ student: { full_name: "Ana" }, report_type: IepReportType.WEEKLY, period_start: WEEK_A });
      expect(text).toContain("Greeted two classmates");
      expect(text).toContain("Warm");
      for (const hidden of ["Picture cards", "score", "strategy_support", "activity", "author", teacher.email, coordinator.email, "evidence_count_secret"]) expect(text).not.toContain(hidden);
    });

    it("mails each guardian address once that a report is ready, without saying what is in it", async () => {
      await openPortalToday();
      await addGuardian("Siti Ibu");
      await addGuardian("Budi Wali");
      await addGuardian("Siti Ibu Dua", { email: "siti.ibu@parents.example.com" });
      await addGuardian("Gone Away", { is_active: false });
      const report = await approvedWeekly();
      testOutbox.length = 0;

      await publish(await signIn(coordinator, MANAGER), report);

      expect(testOutbox.map((mail) => mail.to).sort()).toEqual(["budi.wali@parents.example.com", "siti.ibu@parents.example.com"]);
      const mail = testOutbox[0]!;
      expect(mail.subject).toBe(GUARDIAN_NOTICE_SUBJECT);
      expect(mail.text).toContain("Ana");
      expect(mail.text).toContain(`${env.APP_BASE_URL}${GUARDIAN_SIGN_IN_PATH}`);
      for (const hidden of ["Greeted two classmates", "Warm", "score", teacher.email]) expect(mail.text).not.toContain(hidden);
    });

    it("sends no mail for a report shared while the portal is closed, since the mail of the day it opens covers it", async () => {
      await closePortalFixture();
      await addGuardian("Siti Ibu");
      const report = await approvedWeekly();
      testOutbox.length = 0;

      const res = await publish(await signIn(coordinator, MANAGER), report);

      expect(res.status).toBe(200);
      expect(testOutbox).toHaveLength(0);
    });

    it("sends no mail for a publish that was refused", async () => {
      await addGuardian("Siti Ibu");
      const report = await approvedWeekly();
      testOutbox.length = 0;

      await publish(await signIn(coordinator, MANAGER), report, { expected_version: 99 });

      expect(testOutbox).toHaveLength(0);
    });

    it("still publishes when the mail cannot be sent", async () => {
      await openPortalToday();
      await addGuardian("Siti Ibu");
      const report = await approvedWeekly();
      const failing = spyOn(mailer, "sendMail").mockRejectedValue(new Error("smtp down"));

      const res = await publish(await signIn(coordinator, MANAGER), report);
      failing.mockRestore();

      expect(res.status).toBe(200);
      expect(res.body.data!.publication).toMatchObject({ number: 1 });
    });

    it("tells the coordinator a report can be published, and nobody else", async () => {
      await addGuardian("Siti Ibu");
      const report = await approvedWeekly();

      expect((await getReport(await signIn(coordinator, MANAGER), report.id)).body.data!.can_publish).toBe(true);
      expect((await getReport(await signIn(teacher, WRITER), report.id)).body.data!.can_publish).toBe(false);
    });

    it("refuses a report that is not approved", async () => {
      await addGuardian("Siti Ibu");
      const manager = await signIn(coordinator, MANAGER);
      const notApproved = await publish(manager, await weekly());
      expect(notApproved.status).toBe(409);
      expect(notApproved.body.errors).toBe(IepErrorMessage.REPORT_NOT_APPROVED);
    });

    it("refuses a stale approved report", async () => {
      await addGuardian("Siti Ibu");
      const report = await approvedWeekly();
      await reopenWeekA();

      const res = await publish(await signIn(coordinator, MANAGER), report);

      expect(res.status).toBe(409);
      expect(res.body.errors).toBe(IepErrorMessage.REPORT_STALE);
    });

    it("refuses a student with no guardian, and the same version twice", async () => {
      const report = await approvedWeekly();
      const manager = await signIn(coordinator, MANAGER);
      const none = await publish(manager, report);
      expect(none.status).toBe(409);
      expect(none.body.errors).toBe(IepErrorMessage.REPORT_NO_GUARDIAN);
      expect((await getReport(manager, report.id)).body.data!.can_publish).toBe(false);

      await addGuardian("Siti Ibu");
      expect((await publish(manager, report)).status).toBe(200);
      const again = await publish(manager, (await getReport(manager, report.id)).body.data!);
      expect(again.status).toBe(409);
      expect(again.body.errors).toBe(IepErrorMessage.REPORT_ALREADY_PUBLISHED);
    });

    it("counts only guardians who are active, and refuses when none is", async () => {
      await addGuardian("Gone", { is_active: false });
      const report = await approvedWeekly();
      expect((await publish(await signIn(coordinator, MANAGER), report)).body.errors).toBe(IepErrorMessage.REPORT_NO_GUARDIAN);
    });

    it("refuses old versions, and anyone who is not a manager of the unit", async () => {
      await addGuardian("Siti Ibu");
      const report = await approvedWeekly();

      expect((await publish(await signIn(coordinator, MANAGER), report, { expected_version: 99 })).body.errors).toBe(IepErrorMessage.VERSION_CONFLICT);
      expect((await publish(await signIn(coordinator, MANAGER), report, { expected_report_version_id: crypto.randomUUID() })).body.errors).toBe(IepErrorMessage.REPORT_VERSION_MISMATCH);
      expect((await publish(await signIn(teacher, WRITER), report)).status).toBe(403);
      expect((await publish(await signIn(director, DIRECTOR), report)).status).toBe(403);
      expect((await publish(await signIn(faraway, MANAGER, FAR_UNIT), report)).status).toBe(403);
      expect(await prismaClient.iepReportPublication.count({ where: { report_id: report.id } })).toBe(0);
    });

    it("supersedes the earlier publication when a new version is approved and published, and keeps the first", async () => {
      await addGuardian("Siti Ibu");
      const manager = await signIn(coordinator, MANAGER);
      const first = await approvedWeekly();
      await publish(manager, first);
      await reopenWeekA();
      const cookie = await signIn(teacher, WRITER);
      const base = `/api/iep/students/${ids.ana}/evidence`;
      const week = await call<{ version: number }>("GET", `${base}?week_starting=${WEEK_A}`, cookie);
      const body = { week_starting: WEEK_A, expected_version: week.body.data!.version, entries: [entry({ score: 5, response_outcome: "Greeted everyone" })] };
      await call("PUT", base, cookie, body);
      await call("POST", `${base}/submit`, cookie, { ...body, expected_version: body.expected_version + 1 });
      const rebuilt = (await generate(cookie, { expected_version: first.version })).body.data!;
      const sent = (await submit(cookie, rebuilt)).body.data!;
      const approved = (await decide(manager, "coordinator", sent)).body.data!;

      const res = await publish(manager, approved);

      expect(res.body.data!.publication).toMatchObject({ number: 2, report_version: 2 });
      const list = (await publications(manager, first.id)).body.data!.items;
      expect(list.map((item) => [item.number, item.status, item.report_version])).toEqual([[2, "PUBLISHED", 2], [1, "SUPERSEDED", 1]]);
    });

    it("lists each publication with the guardians and who has read it, and keeps a reader who left", async () => {
      const mother = await addGuardian("Siti Ibu", { is_primary: true });
      const left = await addGuardian("Dewi Bibi", { is_active: false });
      await addGuardian("Gone Silent", { is_active: false, central_id: centralId("pub-silent") });
      const report = await approvedWeekly();
      const manager = await signIn(coordinator, MANAGER);
      await publish(manager, report);
      const stored = await prismaClient.iepReportPublication.findFirstOrThrow({ where: { report_id: report.id } });
      await prismaClient.iepReportAcknowledgment.create({ data: { publication_id: stored.id, guardian_id: mother.id } });
      await prismaClient.iepReportAcknowledgment.create({ data: { publication_id: stored.id, guardian_id: left.id } });

      const res = await publications(await signIn(teacher, READER), report.id);
      const guardians = res.body.data!.items[0]!.guardians;

      expect(guardians.map((guardian) => [guardian.full_name, guardian.acknowledged_at !== null])).toEqual([["Siti Ibu", true], ["Dewi Bibi", true]]);
      expect(JSON.stringify(res.body)).not.toContain("@parents.example.com");
      expect((await getReport(manager, report.id)).body.data!.publication).toMatchObject({ guardian_count: 1, acknowledged_count: 2 });
    });

    it("shows when a report was published in the lists, and refuses a reader out of reach", async () => {
      await addGuardian("Siti Ibu");
      const report = await approvedWeekly();
      const manager = await signIn(coordinator, MANAGER);
      await publish(manager, report);

      const list = await listReports(await signIn(teacher, WRITER));
      const inQueue = await queue(manager, `stage=${IepReviewStage.COORDINATOR}&queue=${IepReportQueue.APPROVED}`);

      expect(list.body.data!.items[0]!.published_at).not.toBeNull();
      expect(inQueue.body.data!.items[0]!.published_at).not.toBeNull();
      expect((await publications(await signIn(otherTeacher, READER), report.id)).status).toBe(403);
    });
  });

  describe("the review queue", () => {
    async function sentReports() {
      const cookie = await signIn(teacher, WRITER);
      const week = (await generate(cookie)).body.data!;
      const month = (await generate(cookie, { report_type: IepReportType.MONTHLY, period_start: "2026-09-01" })).body.data!;
      await submit(cookie, week);
      await submit(cookie, month);
      return { week, month };
    }

    it("lists what waits for the coordinator, and filters by type", async () => {
      await sentReports();
      const manager = await signIn(coordinator, MANAGER);

      const all = await queue(manager, `stage=${IepReviewStage.COORDINATOR}`);
      const monthly = await queue(manager, `stage=${IepReviewStage.COORDINATOR}&report_type=${IepReportType.MONTHLY}`);

      expect(all.body.data!.items.map((item) => item.report_type).sort()).toEqual([IepReportType.MONTHLY, IepReportType.WEEKLY]);
      expect(all.body.data!.items[0]).toMatchObject({ student: { full_name: "Ana" }, status: IepReportStatus.COORDINATOR_REVIEW });
      expect(monthly.body.data!.items.map((item) => item.report_type)).toEqual([IepReportType.MONTHLY]);
    });

    it("lists for the director only the periodic reports that the coordinator approved", async () => {
      const { month } = await sentReports();
      const manager = await signIn(coordinator, MANAGER);
      const waiting = await queue(await signIn(director, DIRECTOR), `stage=${IepReviewStage.DIRECTOR}`);
      const sent = (await getReport(manager, month.id)).body.data!;
      await decide(manager, "coordinator", sent);

      const after = await queue(await signIn(director, DIRECTOR), `stage=${IepReviewStage.DIRECTOR}`);
      const asWeekly = await queue(await signIn(director, DIRECTOR), `stage=${IepReviewStage.DIRECTOR}&queue=${IepReportQueue.ALL}&report_type=${IepReportType.WEEKLY}`);

      expect(waiting.body.data!.items).toEqual([]);
      expect(after.body.data!.items.map((item) => item.report_type)).toEqual([IepReportType.MONTHLY]);
      expect(asWeekly.body.data!.items).toEqual([]);
    });

    it("lists the approved and the revision requested ones on request", async () => {
      const { week, month } = await sentReports();
      const manager = await signIn(coordinator, MANAGER);
      await decide(manager, "coordinator", (await getReport(manager, week.id)).body.data!);
      await decide(manager, "coordinator", (await getReport(manager, month.id)).body.data!, { command: IepReviewCommand.REQUEST_REVISION, comment: "More detail" });

      const approved = await queue(manager, `stage=${IepReviewStage.COORDINATOR}&queue=${IepReportQueue.APPROVED}`);
      const revision = await queue(manager, `stage=${IepReviewStage.COORDINATOR}&queue=${IepReportQueue.REVISION_REQUESTED}`);
      const all = await queue(manager, `stage=${IepReviewStage.COORDINATOR}&queue=${IepReportQueue.ALL}`);

      expect(approved.body.data!.items.map((item) => item.report_type)).toEqual([IepReportType.WEEKLY]);
      expect(revision.body.data!.items.map((item) => item.report_type)).toEqual([IepReportType.MONTHLY]);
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
      const far = await queue(await signIn(faraway, DIRECTOR, FAR_UNIT), `stage=${IepReviewStage.DIRECTOR}&queue=${IepReportQueue.ALL}`);
      expect(far.body.data!.items).toEqual([]);
    });
  });
});

void AuthErrorMessage;
