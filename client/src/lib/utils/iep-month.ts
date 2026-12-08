import { IepMonthSectionText, IepWeeklySectionText } from "#lib/constants/copy.ts";
import { IepGoalStatus, IepReportStatus } from "#lib/constants/iep.ts";
import { weekOfMonth } from "./iep-evidence.ts";
import type { MonthWeekRow } from "./iep-running.ts";
import { goalScores, reportGoalSections, type GoalScore, type ReportEntry, type ReportWeekNotes } from "./iep-report.ts";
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

// The notes of the weeks of the month as tabs, the first week first: what the week saw, what was hard, what is for the parents.
export type MonthWeekTab = { week: string; label: string; strengths: string; challenges: string; special_note: string | null; home: string[] };

export const monthWeekTabs = (notes: readonly ReportWeekNotes[]): MonthWeekTab[] =>
  [...notes]
    .sort((a, b) => a.week_starting.localeCompare(b.week_starting))
    .map((week) => ({ week: week.week_starting, label: `Week ${weekOfMonth(week.week_starting)}`, strengths: week.strengths, challenges: week.challenges, special_note: week.special_note, home: week.home_school_points.filter((point) => point.trim() !== "") }));

// The line under the title of the month: how many of its weeks have their weekly report approved, and its goals.
export type MonthSummary = { approved: number; total: number; goals: number; achieved: number };

export const monthSummary = (goals: readonly MonthGoalRow[], weeks: readonly Pick<MonthWeekRow, "report">[]): MonthSummary => ({
  approved: weeks.filter((row) => row.report?.status === IepReportStatus.APPROVED).length,
  total: weeks.length,
  goals: goals.length,
  achieved: goals.filter((goal) => goal.achieved).length,
});

// The goals of the month as rows, as the week reads them: each goal with its strategy, the score of each week, the month score, the first and latest outcome
// and whether it was achieved, one goal under the other; only the goal is numbered, and `start` marks where a goal begins.
export type MonthField = { key: string; label: string; title?: string; kind: "text" | "score" | "achieved"; text: string; score: number | undefined; achieved: boolean; start: boolean };
export function monthFieldRows(goals: readonly MonthGoalRow[], weeks: readonly { key: string; label: string; title: string }[]): MonthField[] {
  const T = IepWeeklySectionText;
  const M = IepMonthSectionText;
  const base = { text: "", score: undefined as number | undefined, achieved: false, start: false };
  return goals.flatMap((goal, index) => {
    const n = goals.length > 1 ? ` ${goal.number}` : "";
    return [
      { ...base, key: `goal-${goal.id}`, label: `${T.COL_GOAL}${n}`, kind: "text" as const, text: goal.text, start: index > 0 },
      { ...base, key: `strategy-${goal.id}`, label: T.COL_STRATEGY, kind: "text" as const, text: goal.latest.strategy_support },
      ...weeks.map((week) => ({ ...base, key: `week-${goal.id}-${week.key}`, label: `${T.COL_SCORE} ${week.label}`, title: week.title, kind: "score" as const, score: goal.byWeek[week.key] })),
      { ...base, key: `month-${goal.id}`, label: M.MONTH_SCORE, kind: "score" as const, score: goal.latest.score },
      { ...base, key: `first-${goal.id}`, label: M.FIRST_WEEK, kind: "text" as const, text: goal.first.response_outcome },
      { ...base, key: `latest-${goal.id}`, label: M.LATEST_WEEK, kind: "text" as const, text: goal.latest.response_outcome },
      { ...base, key: `achieved-${goal.id}`, label: T.COL_ACHIEVED, kind: "achieved" as const, achieved: goal.achieved },
    ];
  });
}
