import { IepMonthlyText } from "#lib/constants/copy.ts";
import { IepReportType } from "#lib/constants/iep.ts";
import type { IepCalendarWeek, IepPlanItem } from "#lib/validation/iep.ts";
import { planHolding } from "./iep.ts";
import type { IepReportItem } from "#lib/validation/iep-report.ts";
import { monthYearLabel } from "./school-date.ts";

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
