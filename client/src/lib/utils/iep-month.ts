import { IepGoalStatus } from "#lib/constants/iep.ts";
import { goalScores, reportGoalSections, type GoalScore, type ReportEntry } from "./iep-report.ts";
import type { IepReportSnapshot } from "#lib/validation/iep-report.ts";

// A goal of the monthly report as the document of the month reads it: where it began, what was done and where it stands.
export type MonthGoalRow = {
  id: string;
  number: number;
  text: string;
  achieved: boolean;
  // The first week of the month it was written, and the latest.
  first: ReportEntry;
  latest: ReportEntry;
  scores: GoalScore[];
  // The score of the goal in each week it was written, by the first day of the week.
  byWeek: Record<string, number>;
};

export function monthGoalRows(snapshot: IepReportSnapshot): MonthGoalRow[] {
  return reportGoalSections(snapshot).map((section) => ({
    id: section.goal.goal_id,
    number: section.number,
    text: section.goal.goal_text,
    achieved: section.goal.status === IepGoalStatus.ACHIEVED,
    first: section.earlier.at(-1) ?? section.latest,
    latest: section.latest,
    scores: goalScores(snapshot, section.goal.goal_id),
    byWeek: Object.fromEntries(goalScores(snapshot, section.goal.goal_id).map((item) => [item.week, item.score])),
  }));
}

// The weeks any goal was written in, oldest first: the columns of the table of scores of the month.
export const monthWeeks = (rows: readonly MonthGoalRow[]): string[] => [...new Set(rows.flatMap((row) => Object.keys(row.byWeek)))].sort();

// The score of the goal for the month: the one of the last week it was written, which is where the goal stands at the end of it.
export const monthScore = (row: MonthGoalRow): number => row.latest.score;

// The points for the parents of the weeks of the month, the first week first, the weeks that have none left out.
export const monthParentPoints = (notes: readonly { week_starting: string; home_school_points: string[] }[]) =>
  [...notes].sort((a, b) => a.week_starting.localeCompare(b.week_starting)).filter((week) => week.home_school_points.some((point) => point.trim() !== ""));
