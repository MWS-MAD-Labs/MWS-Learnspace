import { IepProgressText } from "#lib/constants/copy.ts";
import type { IepProgress, IepStudentProgress } from "#lib/validation/iep.ts";

type Goal = IepProgress["goals"][number];

export type GoalScoreRow = { id: string; number: number; text: string; achieved: boolean; score: number | null };

// A row for each goal: its number and first line, and its latest score, or none when the week was not written.
export const goalScoreRows = (goals: readonly Goal[]): GoalScoreRow[] =>
  goals.map((goal) => ({ id: goal.goal_id, number: goal.number, text: goal.goal_text, achieved: goal.status === "ACHIEVED", score: goal.points.at(-1)?.score ?? null }));

// "3 of 12", or a dash when the semester is not known.
export const weeksTile = (submitted: number | null, expected: number | null) =>
  submitted === null || expected === null ? IepProgressText.UNKNOWN : `${submitted} ${IepProgressText.OF} ${expected}`;

// The tiles of the overview. Only a reviewer sees what waits for their review.
export const overviewTiles = (summary: IepProgress["summary"], reviewer: boolean) => [
  { label: IepProgressText.ACTIVE_GOALS, value: String(summary.active_goals) },
  { label: IepProgressText.ACHIEVED_GOALS, value: String(summary.achieved_goals) },
  { label: IepProgressText.WEEKS_SUBMITTED, value: weeksTile(summary.weeks_submitted, summary.weeks_expected) },
  ...(reviewer ? [{ label: IepProgressText.AWAITING_REVIEW, value: String(summary.reports_awaiting_review) }] : []),
];

// ---- The whole school year

type YearGoal = IepStudentProgress["goals"][number];
type YearSemester = IepStudentProgress["semesters"][number];

// The stretch of the year the chart shows: all of it, a semester, or a month.
export type ProgressRange = { kind: "all" } | { kind: "semester"; id: string } | { kind: "month"; month: string };

export const ALL_RANGE: ProgressRange = { kind: "all" };

// The goals with only the weeks inside the range; a goal with none left is left out.
export function filterPoints(goals: readonly YearGoal[], semesters: readonly YearSemester[], range: ProgressRange): YearGoal[] {
  const inside = (week: string): boolean => {
    if (range.kind === "month") return week.startsWith(range.month);
    if (range.kind === "semester") {
      const semester = semesters.find((item) => item.id === range.id);
      return semester ? week >= semester.start_date && week <= semester.end_date : false;
    }
    return true;
  };
  return goals.map((goal) => ({ ...goal, points: goal.points.filter((point) => inside(point.week_starting)) })).filter((goal) => goal.points.length > 0);
}

// The months any goal was written in, oldest first, for the choice of a month.
export const monthsOfGoals = (goals: readonly YearGoal[]): string[] => [...new Set(goals.flatMap((goal) => goal.points.map((point) => point.week_starting.slice(0, 7))))].sort();

// The weeks any of the goals was written in, oldest first: the columns of the chart.
export const weeksOfGoals = (goals: readonly YearGoal[]): string[] => [...new Set(goals.flatMap((goal) => goal.points.map((point) => point.week_starting)))].sort();

// The summary of the year as the tiles of the overview.
export const yearTiles = (summary: IepStudentProgress["summary"], reviewer: boolean) => overviewTiles(summary, reviewer);
