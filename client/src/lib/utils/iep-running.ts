import { IepClosingText, IepMonthlyText, IepRunningText } from "#lib/constants/copy.ts";
import { IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import type { IepCalendarWeek, IepPlanItem } from "#lib/validation/iep.ts";
import { planHolding } from "./iep.ts";
import type { IepReport, IepReportItem } from "#lib/validation/iep-report.ts";
import { goalScores, type GoalScore } from "./iep-report.ts";
import { firstPoint } from "./points.ts";
import { monthYearLabel } from "./school-date.ts";

// One of the reports kept up for the week looked at: the week, its month, and its semester (the first half too, once it exists).
export type RunningSlot = { type: IepReportType; title: string; item: IepReportItem | null };

const within = (item: IepReportItem, day: string) => item.period_start <= day && day <= item.period_end;

// The report of each period the week belongs to. The titles say "This" while the week looked at is the one of today.
export function runningSlots(reports: readonly IepReportItem[], plan: { id: string; period_start: string }, isThisWeek: boolean): RunningSlot[] {
  const pick = (type: IepReportType) => reports.find((item) => item.report_type === type && within(item, plan.period_start)) ?? null;
  const mid = pick(IepReportType.MID_SEMESTER);
  return [
    { type: IepReportType.WEEKLY, title: isThisWeek ? IepRunningText.THIS_WEEK : IepRunningText.WEEK, item: reports.find((item) => item.report_type === IepReportType.WEEKLY && item.period_start === plan.period_start) ?? null },
    { type: IepReportType.MONTHLY, title: isThisWeek ? IepRunningText.THIS_MONTH : IepRunningText.MONTH, item: pick(IepReportType.MONTHLY) },
    ...(mid ? [{ type: IepReportType.MID_SEMESTER, title: IepRunningText.MID_SEMESTER, item: mid }] : []),
    { type: IepReportType.SEMESTER, title: isThisWeek ? IepRunningText.THIS_SEMESTER : IepRunningText.SEMESTER, item: pick(IepReportType.SEMESTER) },
  ];
}

// What a goal of a report says, in plain words: its name, how it is going now, and how many weeks that rests on.
export type RunningGoal = { id: string; number: number; title: string; achieved: boolean; progress: string; weeks: number; scores: GoalScore[] };

export function runningGoals(report: IepReport): RunningGoal[] {
  const latest = new Map<string, { week: string; outcome: string }>();
  for (const entry of report.current.snapshot.entries) {
    const seen = latest.get(entry.goal_id);
    if (!seen || entry.week_starting >= seen.week) latest.set(entry.goal_id, { week: entry.week_starting, outcome: entry.response_outcome });
  }
  return report.current.snapshot.goals.map((goal, index) => ({
    id: goal.goal_id,
    number: goal.goal_number ?? index + 1,
    title: firstPoint(goal.goal_text),
    achieved: goal.status === "ACHIEVED",
    progress: latest.get(goal.goal_id)?.outcome ?? "",
    weeks: goal.evidence_count,
    scores: goalScores(report.current.snapshot, goal.goal_id),
  }));
}

// A report nobody sent yet is sent as soon as it can be, with no wait for the last day; a summary says what it still waits for, the weekly
// reports of its weeks that are not approved.
export const canSendRunning = (report: IepReport | null) => report !== null && report.can_submit;
export const waitsForWeeks = (report: IepReport | null) =>
  report !== null && report.plan_id === null && !report.can_submit && !report.is_stale && (report.status === IepReportStatus.GENERATED || report.status === IepReportStatus.REVISION_REQUESTED);

// The title of the summary the closing week shows.
export const CLOSING_TITLE: Record<"MONTH" | "MID_SEMESTER" | "SEMESTER", IepClosingText> = {
  MONTH: IepClosingText.MONTH,
  MID_SEMESTER: IepClosingText.MID_SEMESTER,
  SEMESTER: IepClosingText.SEMESTER,
};

export const CLOSING_TYPE: Record<"MONTH" | "MID_SEMESTER" | "SEMESTER", IepReportType> = {
  MONTH: IepReportType.MONTHLY,
  MID_SEMESTER: IepReportType.MID_SEMESTER,
  SEMESTER: IepReportType.SEMESTER,
};

// The month of a monthly report, for the table of the school year.
export type MonthRow = { month: string; label: string; item: IepReportItem | null };

// With `today`, the months still to come that have no report are left out: a row of "no report yet" for each is only noise.
export function monthRows(calendar: readonly { month: string }[], reports: readonly IepReportItem[], today: string | null = null): MonthRow[] {
  const rows = [...new Set(calendar.map((week) => week.month))].sort().map((month) => ({
    month,
    label: monthYearLabel(`${month}-01`),
    item: reports.find((item) => item.report_type === IepReportType.MONTHLY && item.period_start.startsWith(month)) ?? null,
  }));
  return today === null ? rows : rows.filter((row) => row.item !== null || row.month <= today.slice(0, 7));
}

// The months of the school year for the card of months, each with the report of the month when the system has made one. Before the calendar is
// known, the months of the plans.
export const monthRowsOf = (calendar: readonly { month: string }[], plans: readonly { month: string }[], reports: readonly IepReportItem[]): MonthRow[] =>
  monthRows(calendar.length > 0 ? calendar : plans, reports);

// ---- A month by its weeks

// The months of the school year in order, and the one before and the one after a month, for the page of a month to move by.
export function monthNeighbours(calendar: readonly { month: string }[], month: string): { previous: string | null; next: string | null } {
  const months = [...new Set(calendar.map((week) => week.month))].sort();
  const at = months.indexOf(month);
  return { previous: at > 0 ? months[at - 1]! : null, next: at >= 0 && at < months.length - 1 ? months[at + 1]! : null };
}


export enum WeekReportGap {
  NOT_STARTED = "NOT_STARTED",
  NO_PLAN = "NO_PLAN",
  NOT_SUBMITTED = "NOT_SUBMITTED",
}

export type MonthWeekRow = {
  start: string;
  end: string;
  number: number;
  plan: IepPlanItem | null;
  // The weekly report of the week, when it has one; else why it has none.
  report: { id: string; status: string } | null;
  gap: WeekReportGap | null;
};

// The weeks of a month in order, each with its plan and weekly report, and for one with no report why: it has not started, the student has no
// plan for it (no school, or no SE teacher), or its evidence is not submitted yet.
export function monthWeekRows(calendar: readonly IepCalendarWeek[], plans: readonly IepPlanItem[], month: string, today: string): MonthWeekRow[] {
  return calendar
    .filter((week) => week.month === month)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .map((week) => {
      const plan = planHolding(plans, week.start_date);
      const report = plan?.units.find((unit) => unit.week_starting === week.start_date)?.report ?? null;
      const gap = report ? null : week.start_date > today ? WeekReportGap.NOT_STARTED : plan ? WeekReportGap.NOT_SUBMITTED : WeekReportGap.NO_PLAN;
      return { start: week.start_date, end: week.end_date, number: week.week_number, plan, report, gap };
    });
}

// How many weeks of the month have a weekly report, of those that have started.
export const weeksReported = (rows: readonly MonthWeekRow[]) => ({ reported: rows.filter((row) => row.report !== null).length, started: rows.filter((row) => row.gap !== WeekReportGap.NOT_STARTED).length });

export const WEEK_GAP_TEXT: Record<WeekReportGap, IepMonthlyText> = {
  [WeekReportGap.NOT_STARTED]: IepMonthlyText.GAP_NOT_STARTED,
  [WeekReportGap.NO_PLAN]: IepMonthlyText.GAP_NO_PLAN,
  [WeekReportGap.NOT_SUBMITTED]: IepMonthlyText.GAP_NOT_SUBMITTED,
};

// A row of the table of months: the monthly report, and how many weeks of the month have their weekly report of those that started.
export type MonthTableRow = MonthRow & { reported: number; started: number };

export function monthTableRows(calendar: readonly IepCalendarWeek[], plans: readonly IepPlanItem[], reports: readonly IepReportItem[], today: string): MonthTableRow[] {
  return monthRows(calendar, reports, today).map((row) => ({ ...row, ...weeksReported(monthWeekRows(calendar, plans, row.month, today)) }));
}
