import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepCoverageStatus, IepErrorMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { AttendanceStatus, IepAction, IepEvidenceStatus, IepGoalStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepCoverageResponse, IepCoverageWeek, IepIncompleteAllowance } from "../model/iep-report-model";
import { addDays, formatIsoDate, mondayOf, parseIsoDate, schoolDaysBetween, todayIn } from "../utils/date";
import { planMondays } from "../utils/iep-plan-period";
import type { IepReportAllowRequest } from "../validation/iep-report-validation";
import { IepAccessService } from "./iep-access-service";

const SCHOOL_WEEK_LAST_DAY = 4;
const WEEK_SPAN_DAYS = 6;
// A day the student was away for a reason the school accepts.
const EXCUSED = [AttendanceStatus.SICK, AttendanceStatus.EXCUSED_ABSENCE];
// Weeks that still have to be written. Everything else is not asked for.
const OWED = [IepCoverageStatus.DRAFT, IepCoverageStatus.MISSING];
// The weeks a report counts: written, started, or still owed.
const ASKED = [IepCoverageStatus.SUBMITTED, IepCoverageStatus.DRAFT, IepCoverageStatus.MISSING];

type PlanLite = { id: string; student_id: string; period_start: Date; period_end: Date; weeks: number };

// Which weeks of a plan the teacher still owes evidence for. A week is asked for when school is held, a goal is still active,
// and the student was not away every school day for a reason the school accepts.
export class IepCoverageService {
  static async get(planId: string, principal: AuthPrincipal): Promise<IepCoverageResponse> {
    const plan = await IepCoverageService.plan(planId);
    await IepAccessService.assertCanRead(plan.student_id, principal);
    return IepCoverageService.forPlan(plan);
  }

  static async forPlan(planOrId: PlanLite | string): Promise<IepCoverageResponse> {
    const plan = typeof planOrId === "string" ? await IepCoverageService.plan(planOrId) : planOrId;
    const start = formatIsoDate(plan.period_start);
    const end = formatIsoDate(plan.period_end);
    const weeks = await IepCoverageService.weeks(plan);
    const periodEnded = end < todayIn(SCHOOL_TIME_ZONE);
    const complete = periodEnded && weeks.some((week) => week.status === IepCoverageStatus.SUBMITTED) && !weeks.some((week) => OWED.includes(week.status));
    return { plan_id: plan.id, period_start: start, period_end: end, period_ended: periodEnded, complete, weeks, incomplete_allowance: await IepCoverageService.allowanceOf(plan.id) };
  }

  // The coordinator's permission to make the report of a plan before every week was written, if there is one.
  static async allowanceOf(planId: string): Promise<IepIncompleteAllowance | null> {
    const row = await prismaClient.iepIncompleteAllowance.findUnique({ where: { plan_id: planId }, select: { reason: true, created_at: true, granted_by: { select: { email: true } } } });
    return row ? { reason: row.reason, granted_by: row.granted_by.email, granted_at: row.created_at.toISOString() } : null;
  }

  // The coordinator lets the SE teacher go on before every week was written, and says why. It needs a plan whose weeks are
  // over, a week that was written, and a week that was not; saying it again changes the reason.
  static async allow(planId: string, request: IepReportAllowRequest, principal: AuthPrincipal): Promise<IepCoverageResponse> {
    const plan = await IepCoverageService.plan(planId);
    await IepAccessService.assertCanGuide(plan.student_id, principal);
    const { weeks, period_ended: ended } = await IepCoverageService.forPlan(plan);
    if (!ended) throw new ResponseError(409, IepErrorMessage.REPORT_PERIOD_NOT_ENDED);
    if (!weeks.some((week) => week.status === IepCoverageStatus.SUBMITTED) || !weeks.some((week) => OWED.includes(week.status))) throw new ResponseError(409, IepErrorMessage.ALLOWANCE_NOT_NEEDED);
    await prismaClient.iepIncompleteAllowance.upsert({
      where: { plan_id: planId },
      create: { plan_id: planId, reason: request.reason, granted_by_id: principal.user.id },
      update: { reason: request.reason, granted_by_id: principal.user.id },
    });
    await IepCoverageService.note(plan, IepAction.INCOMPLETE_ALLOWED, request.reason, principal);
    return IepCoverageService.forPlan(plan);
  }

  // Takes the permission back. A report that was already made keeps its standing; only the next build is affected.
  static async revoke(planId: string, principal: AuthPrincipal): Promise<IepCoverageResponse> {
    const plan = await IepCoverageService.plan(planId);
    await IepAccessService.assertCanGuide(plan.student_id, principal);
    const removed = await prismaClient.iepIncompleteAllowance.deleteMany({ where: { plan_id: planId } });
    if (removed.count > 0) await IepCoverageService.note(plan, IepAction.INCOMPLETE_REVOKED, "", principal);
    return IepCoverageService.forPlan(plan);
  }

  private static note(plan: PlanLite, action: IepAction, reason: string, principal: AuthPrincipal) {
    return prismaClient.iepChange.create({ data: { plan_id: plan.id, action, reason: reason === "" ? null : reason.slice(0, LIMITS.IEP_REASON_MAX), changed_by_id: principal.user.id } });
  }

  // The report of a plan is made, sent for review and approved once its weeks are over and every week it asks for is written,
  // unless the coordinator allowed going on without them and said why. With no week submitted at all, the report refuses for
  // that reason instead, so this lets it pass. It returns how many weeks were asked for and written.
  static async assertReady(planId: string, allowIncomplete = false) {
    const { weeks, period_ended: periodEnded } = await IepCoverageService.forPlan(planId);
    if (!periodEnded) throw new ResponseError(409, IepErrorMessage.REPORT_PERIOD_NOT_ENDED);
    if (!allowIncomplete && weeks.some((week) => OWED.includes(week.status))) throw new ResponseError(409, IepErrorMessage.REPORT_COVERAGE_INCOMPLETE);
    const asked = weeks.filter((week) => ASKED.includes(week.status));
    return { expected: asked.length, written: asked.filter((week) => week.status === IepCoverageStatus.SUBMITTED).length, owed: weeks.some((week) => OWED.includes(week.status)) };
  }

  // The same, for a report that exists. A report made on purpose before every week was written keeps that standing, the
  // weeks of the plan still have to be over. A report of a semester stands on the reports it was made of.
  static async assertReportReady(report: { plan_id: string | null; versions?: { snapshot: unknown }[] }) {
    if (report.plan_id === null) return;
    const incomplete = Boolean((report.versions?.[0]?.snapshot as { incomplete?: unknown } | undefined)?.incomplete);
    await IepCoverageService.assertReady(report.plan_id, incomplete);
  }

  // The weeks (Mondays) of the ready plans of a student that are still empty among the days a deadline was about.
  static async owedWeekStarts(studentId: string, from: string, to: string): Promise<string[]> {
    const plans = await prismaClient.iepPlan.findMany({
      where: { student_id: studentId, readiness: "READY", period_start: { lte: parseIsoDate(to) }, period_end: { gte: parseIsoDate(from) } },
      select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true },
    });
    const owed: string[] = [];
    for (const plan of plans) {
      const { weeks } = await IepCoverageService.forPlan(plan);
      owed.push(...weeks.filter((week) => OWED.includes(week.status) && addDays(week.week_starting, WEEK_SPAN_DAYS) >= from && week.week_starting <= to).map((week) => week.week_starting));
    }
    return owed;
  }

  static async owedWeeksIn(studentId: string, from: string, to: string): Promise<number> {
    return (await IepCoverageService.owedWeekStarts(studentId, from, to)).length;
  }

  // The weeks (Mondays) among a run of weeks that have no school day at all.
  static async noSchoolWeeks(mondays: string[]): Promise<string[]> {
    if (mondays.length === 0) return [];
    const holidays = await IepCoverageService.holidays(mondays[0]!, addDays(mondays[mondays.length - 1]!, WEEK_SPAN_DAYS));
    return mondays.filter((monday) => schoolDaysBetween(monday, addDays(monday, SCHOOL_WEEK_LAST_DAY), holidays).length === 0);
  }

  // The names of the holidays that leave a week without school days; empty when school is held.
  static async holidayNamesOfWeek(week: string): Promise<string[]> {
    const holidays = await IepCoverageService.holidays(week, addDays(week, WEEK_SPAN_DAYS));
    const days = schoolDaysBetween(week, addDays(week, SCHOOL_WEEK_LAST_DAY), holidays);
    return days.length === 0 ? [...new Set(holidays.map((holiday) => holiday.name))] : [];
  }

  private static async plan(planId: string): Promise<PlanLite> {
    const plan = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true } });
    if (!plan) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
    return plan;
  }

  private static async holidays(from: string, to: string) {
    const rows = await prismaClient.schoolHoliday.findMany({
      where: { start_date: { lte: parseIsoDate(to) }, end_date: { gte: parseIsoDate(from) } },
      select: { name: true, start_date: true, end_date: true },
    });
    return rows.map((row) => ({ name: row.name, start_date: formatIsoDate(row.start_date), end_date: formatIsoDate(row.end_date) }));
  }

  private static async weeks(plan: PlanLite): Promise<IepCoverageWeek[]> {
    const mondays = planMondays(formatIsoDate(plan.period_start), plan.weeks);
    const from = mondays[0]!;
    const lastDay = addDays(mondays[mondays.length - 1]!, WEEK_SPAN_DAYS);
    const [evidence, goals, away, holidays] = await Promise.all([
      prismaClient.iepWeeklyEvidence.findMany({ where: { plan_id: plan.id }, select: { week_starting: true, status: true } }),
      prismaClient.iepGoal.findMany({ where: { plan_id: plan.id }, select: { status: true, achieved_at: true } }),
      prismaClient.attendanceRecord.findMany({ where: { student_id: plan.student_id, status: { in: EXCUSED }, date: { gte: parseIsoDate(from), lte: parseIsoDate(lastDay) } }, select: { date: true } }),
      IepCoverageService.holidays(from, lastDay),
    ]);
    const today = todayIn(SCHOOL_TIME_ZONE);
    const written = new Map(evidence.map((row) => [formatIsoDate(row.week_starting), row.status]));
    const awayDays = new Set(away.map((row) => formatIsoDate(row.date)));
    // A goal asks for a week until the week it was achieved in; a goal still active asks for every week.
    const asking = goals.map((goal) => (goal.status === IepGoalStatus.ACTIVE || goal.achieved_at === null ? null : mondayOf(todayIn(SCHOOL_TIME_ZONE, goal.achieved_at))));

    return mondays.map((monday) => {
      const state = written.get(monday);
      if (state === IepEvidenceStatus.SUBMITTED) return { week_starting: monday, status: IepCoverageStatus.SUBMITTED, note: null };
      if (state === IepEvidenceStatus.DRAFT) return { week_starting: monday, status: IepCoverageStatus.DRAFT, note: null };
      const sunday = addDays(monday, WEEK_SPAN_DAYS);
      const days = schoolDaysBetween(monday, addDays(monday, SCHOOL_WEEK_LAST_DAY), holidays);
      if (days.length === 0) {
        const names = [...new Set(holidays.filter((holiday) => holiday.start_date <= sunday && holiday.end_date >= monday).map((holiday) => holiday.name))];
        return { week_starting: monday, status: IepCoverageStatus.HOLIDAY, note: names.join(", ") || null };
      }
      const hasGoal = asking.length > 0 && asking.some((achievedWeek) => achievedWeek === null || monday <= achievedWeek);
      if (!hasGoal) return { week_starting: monday, status: IepCoverageStatus.NO_GOAL, note: null };
      if (days.every((day) => awayDays.has(day))) return { week_starting: monday, status: IepCoverageStatus.EXCUSED, note: null };
      if (monday > today) return { week_starting: monday, status: IepCoverageStatus.UPCOMING, note: null };
      return { week_starting: monday, status: IepCoverageStatus.MISSING, note: null };
    });
  }
}
