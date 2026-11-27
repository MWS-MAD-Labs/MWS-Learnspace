import { IepReportStatus } from "#lib/constants/iep.ts";
import { monthGoalRows, type MonthGoalRow } from "./iep-month.ts";
import { monthRows, type MonthRow } from "./iep-running.ts";
import { firstPoint } from "./points.ts";
import type { IepReportItem, IepReportSnapshot } from "#lib/validation/iep-report.ts";

// A goal of the mid semester report as the document reads it: the goal of the month with its score in each month, the one of the last week it was
// written in the month, which is where it stood when the month ended.
export type MidGoalRow = MonthGoalRow & { byMonth: Record<string, number> };

export function midGoalRows(snapshot: IepReportSnapshot): MidGoalRow[] {
  return monthGoalRows(snapshot).map((row) => {
    const byMonth: Record<string, number> = {};
    for (const item of [...row.scores].sort((a, b) => a.week.localeCompare(b.week))) byMonth[item.week.slice(0, 7)] = item.score;
    return { ...row, byMonth };
  });
}

// The months the goals were written in, oldest first: the columns of the scores.
export const midMonths = (rows: readonly MidGoalRow[]): string[] => [...new Set(rows.flatMap((row) => Object.keys(row.byMonth)))].sort();

// A first draft of what is said of a goal, from how it began, what was done for it and where it stands: for the teacher to put in their own words.
export function draftGoalNote(row: MonthGoalRow): string {
  const lines = [row.first.response_outcome, row.latest.strategy_support.split(/\r?\n/).map((point) => point.trim()).filter((point) => point !== "").join(". "), row.latest.response_outcome];
  return lines.map((line) => line.trim()).filter((line) => line !== "").join("\n");
}

// The months of the school year inside the days of the report, each with its monthly report.
export function midMonthRows(calendar: readonly { month: string }[], reports: readonly IepReportItem[], from: string, to: string): MonthRow[] {
  return monthRows(calendar, reports).filter((row) => row.month >= from.slice(0, 7) && row.month <= to.slice(0, 7));
}

export const midApproved = (rows: readonly MonthRow[]): { approved: number; total: number } => ({ approved: rows.filter((row) => row.item?.status === IepReportStatus.APPROVED).length, total: rows.length });

export const goalTitle = (row: MonthGoalRow): string => firstPoint(row.text);

// The goals of the mid semester as its sheet reads them: the number, the sentence, the score it stands at, and its score in each month.
export type MidSheetRow = { id: string; number: number; text: string; title: string; score: number; byMonth: Record<string, number> };

export const midSheetRows = (snapshot: IepReportSnapshot): MidSheetRow[] => midGoalRows(snapshot).map((row) => ({ id: row.id, number: row.number, text: row.text, title: firstPoint(row.text), score: row.latest.score, byMonth: row.byMonth }));
