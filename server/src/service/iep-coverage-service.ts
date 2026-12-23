import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepCoverageStatus, IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { AttendanceStatus, IepEvidenceStatus, IepGoalStatus, IepReportStatus, IepReportType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepCoverageResponse, IepCoverageWeek } from "../model/iep-report-model";
import { formatIsoDate, parseIsoDate, schoolDaysBetween, todayIn } from "../utils/date";
import { weekOfDay } from "../utils/iep-calendar";
import { type PlanUnit } from "../utils/iep-plan-period";
import { IN_FORCE_ORDER } from "../utils/iep-goal-version";
import { planIepWeeksOf } from "./iep-plan-iep-weeks";
import { planWeeksOf } from "./iep-plan-weeks";
import { IepAccessService } from "./iep-access-service";
import { IepWeekService } from "./iep-week-service";

// A day the student was away for a reason the school accepts.
const EXCUSED = [AttendanceStatus.SICK, AttendanceStatus.EXCUSED_ABSENCE];
// Weeks that still have to be written. Everything else is not asked for.
const OWED = [IepCoverageStatus.DRAFT, IepCoverageStatus.MISSING];
// The weeks a report counts: written, started, or still owed.
const ASKED = [IepCoverageStatus.SUBMITTED, IepCoverageStatus.DRAFT, IepCoverageStatus.MISSING];

type PlanLite = { id: string; student_id: string; period_start: Date; period_end: Date; weeks: number };

// Which weeks of a plan the teacher still owes evidence for. A week is asked for when school is held, a goal is still active,
// the Plan IEP of the semester was approved by then, and the student was not away every school day for a reason the school accepts.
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
    const complete = weeks.some((week) => week.status === IepCoverageStatus.SUBMITTED) && !weeks.some((week) => OWED.includes(week.status));
    return { plan_id: plan.id, period_start: start, period_end: end, period_ended: periodEnded, complete, weeks };
  }

  // The report of a plan is made, sent for review and approved once the week it asks for is written, without waiting for the last day
  // of the week. With no week submitted at all, the report refuses for that reason instead, so this lets it pass. It returns how many
  // weeks were asked for and written.
  static async assertReady(planId: string, week?: string) {
    const { weeks: all } = await IepCoverageService.forPlan(planId);
    // A report of one week of a plan that holds the weeks of a month waits only for that week.
    const weeks = week ? all.filter((item) => item.week_starting === week) : all;
    if (weeks.some((week) => OWED.includes(week.status))) throw new ResponseError(409, IepErrorMessage.REPORT_COVERAGE_INCOMPLETE);
    const asked = weeks.filter((week) => ASKED.includes(week.status));
    return { expected: asked.length, written: asked.filter((week) => week.status === IepCoverageStatus.SUBMITTED).length };
  }

  // The same, for a report that exists. A summary stands on the weekly reports of its days: it is ready once every plan of its days that
  // asks for evidence has its weekly report approved, with no wait for its last day. A plan of weeks of no school, or with no goal, asks for none.
  static async assertReportReady(report: { plan_id: string | null; student_id: string; period_start: Date; period_end: Date; report_type?: IepReportType }) {
    if (report.plan_id !== null) {
      await IepCoverageService.assertReady(report.plan_id, formatIsoDate(report.period_start));
      return;
    }
    const waiting = await IepCoverageService.weeksWaitedFor(report.student_id, report.period_start, report.period_end);
    if (waiting.length > 0) throw new ResponseError(409, `${IepErrorMessage.REPORT_SUMMARY_NOT_READY} ${waiting.join(", ")}`);
    // The middle of the semester sums up its months: each must have its monthly report approved.
    if (report.report_type === IepReportType.MID_SEMESTER) {
      const months = await IepCoverageService.monthsWaitedFor(report.student_id, report.period_start, report.period_end);
      if (months.length > 0) throw new ResponseError(409, `${IepErrorMessage.REPORT_MID_NEEDS_MONTHS} ${months.join(", ")}`);
    }
  }

  // The months of a student in some days that have an approved weekly report and no approved monthly report over it yet.
  static async monthsWaitedFor(studentId: string, from: Date, to: Date): Promise<string[]> {
    const ofType = (report_type: IepReportType) => ({ student_id: studentId, report_type, status: IepReportStatus.APPROVED });
    const [weekly, monthly, calendar] = await Promise.all([
      prismaClient.iepReport.findMany({ where: { ...ofType(IepReportType.WEEKLY), period_start: { gte: from, lte: to } }, select: { period_start: true }, orderBy: { period_start: "asc" } }),
      prismaClient.iepReport.findMany({ where: { ...ofType(IepReportType.MONTHLY), period_start: { lte: to }, period_end: { gte: from } }, select: { period_start: true, period_end: true } }),
      IepWeekService.calendar(prismaClient),
    ]);
    const waiting = weekly.filter((week) => !monthly.some((month) => month.period_start <= week.period_start && week.period_start <= month.period_end)).map((week) => formatIsoDate(week.period_start));
    // A week belongs to the month the calendar puts it in, which may not be the month of its first day.
    return [...new Set(waiting.map((day) => weekOfDay(calendar.weeks, day)?.month ?? day.slice(0, 7)))];
  }

  // The first days of the weeks of a student in some days that a summary still waits for: they ask for evidence and have no approved weekly
  // report. A plan of a year holds weeks outside those days, which the summary does not wait for.
  static async weeksWaitedFor(studentId: string, from: Date, to: Date): Promise<string[]> {
    const plans = await prismaClient.iepPlan.findMany({
      where: { student_id: studentId, period_start: { lte: to }, period_end: { gte: from } },
      select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true, reports: { where: { report_type: IepReportType.WEEKLY, status: IepReportStatus.APPROVED }, select: { period_start: true } } },
      orderBy: { period_start: "asc" },
    });
    const [first, last] = [formatIsoDate(from), formatIsoDate(to)];
    const waiting: string[] = [];
    for (const plan of plans) {
      const approved = new Set(plan.reports.map((report) => formatIsoDate(report.period_start)));
      const { weeks } = await IepCoverageService.forPlan(plan);
      const inside = weeks.filter((week) => first <= week.week_starting && week.week_starting <= last);
      for (const week of inside) if (ASKED.includes(week.status) && !approved.has(week.week_starting)) waiting.push(week.week_starting);
    }
    return waiting;
  }

  // How many stretches a plan asks for and how many of them were written.
  static async counts(planId: string, week?: string): Promise<{ expected: number; written: number }> {
    const { weeks: all } = await IepCoverageService.forPlan(planId);
    const weeks = week ? all.filter((item) => item.week_starting === week) : all;
    const asked = weeks.filter((week) => ASKED.includes(week.status));
    return { expected: asked.length, written: asked.filter((week) => week.status === IepCoverageStatus.SUBMITTED).length };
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
      const ends = new Map((await planWeeksOf(prismaClient, plan)).map((unit) => [unit.start, unit.end]));
      owed.push(...weeks.filter((week) => OWED.includes(week.status) && ends.get(week.week_starting)! >= from && week.week_starting <= to).map((week) => week.week_starting));
    }
    return owed;
  }

  static async owedWeeksIn(studentId: string, from: string, to: string): Promise<number> {
    return (await IepCoverageService.owedWeekStarts(studentId, from, to)).length;
  }

  // The first days of the stretches among a run of them that have no school day at all.
  static async noSchoolWeeks(units: PlanUnit[]): Promise<string[]> {
    if (units.length === 0) return [];
    const holidays = await IepCoverageService.holidays(units[0]!.start, units[units.length - 1]!.end);
    return units.filter((unit) => schoolDaysBetween(unit.start, unit.end, holidays).length === 0).map((unit) => unit.start);
  }

  // The names of the holidays that leave a stretch without school days; empty when school is held.
  static async holidayNamesOf(unit: PlanUnit): Promise<string[]> {
    const holidays = await IepCoverageService.holidays(unit.start, unit.end);
    return schoolDaysBetween(unit.start, unit.end, holidays).length === 0 ? [...new Set(holidays.map((holiday) => holiday.name))] : [];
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
    const units = await planWeeksOf(prismaClient, plan);
    const from = units[0]!.start;
    const lastDay = units[units.length - 1]!.end;
    const [evidence, goals, away, holidays, planIepOf] = await Promise.all([
      prismaClient.iepWeeklyEvidence.findMany({ where: { plan_id: plan.id }, select: { week_starting: true, status: true } }),
      prismaClient.iepGoal.findMany({ where: { plan_id: plan.id }, select: { status: true, achieved_at: true, versions: { orderBy: IN_FORCE_ORDER, take: 1, select: { short_goal_id: true } } } }),
      prismaClient.attendanceRecord.findMany({ where: { student_id: plan.student_id, status: { in: EXCUSED }, date: { gte: parseIsoDate(from), lte: parseIsoDate(lastDay) } }, select: { date: true } }),
      IepCoverageService.holidays(from, lastDay),
      planIepWeeksOf(prismaClient, plan.id),
    ]);
    const today = todayIn(SCHOOL_TIME_ZONE);
    const written = new Map(evidence.map((row) => [formatIsoDate(row.week_starting), row.status]));
    const awayDays = new Set(away.map((row) => formatIsoDate(row.date)));
    // A goal asks for a stretch until the one it was achieved in; a goal still active asks for every stretch.
    const asking = goals.map((goal) => ({ short: goal.versions[0]?.short_goal_id ?? null, achievedOn: goal.status === IepGoalStatus.ACTIVE || goal.achieved_at === null ? null : todayIn(SCHOOL_TIME_ZONE, goal.achieved_at) }));

    return units.map(({ start, end }) => {
      const state = written.get(start);
      if (state === IepEvidenceStatus.SUBMITTED) return { week_starting: start, status: IepCoverageStatus.SUBMITTED, note: null };
      if (state === IepEvidenceStatus.DRAFT) return { week_starting: start, status: IepCoverageStatus.DRAFT, note: null };
      const days = schoolDaysBetween(start, end, holidays);
      if (days.length === 0) {
        const names = [...new Set(holidays.filter((holiday) => holiday.start_date <= end && holiday.end_date >= start).map((holiday) => holiday.name))];
        return { week_starting: start, status: IepCoverageStatus.HOLIDAY, note: names.join(", ") || null };
      }
      const planIep = planIepOf(start, end);
      const hasGoal = planIep.open && asking.some((goal) => planIep.holds(goal.short) && (goal.achievedOn === null || start <= goal.achievedOn));
      if (!hasGoal) return { week_starting: start, status: IepCoverageStatus.NO_GOAL, note: null };
      if (days.every((day) => awayDays.has(day))) return { week_starting: start, status: IepCoverageStatus.EXCUSED, note: null };
      if (start > today) return { week_starting: start, status: IepCoverageStatus.UPCOMING, note: null };
      return { week_starting: start, status: IepCoverageStatus.MISSING, note: null };
    });
  }
}
