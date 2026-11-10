import { IepProgressText } from "#lib/constants/copy.ts";
import type { IepProgress } from "#lib/validation/iep.ts";
import { shortDateLabel } from "./school-date.ts";

type Goal = IepProgress["goals"][number];

// One colour for each goal, in turn, from the colours of the app.
export const GOAL_COLORS = ["var(--color-primary)", "var(--color-info)", "var(--color-success)", "var(--color-warning)", "var(--color-danger-strong)"] as const;

export const goalColor = (index: number) => GOAL_COLORS[index % GOAL_COLORS.length]!;

// The weeks that hold a score, oldest first: the horizontal axis.
export const progressWeeks = (goals: readonly Goal[]): string[] => [...new Set(goals.flatMap((goal) => goal.points.map((point) => point.week_starting)))].sort();

export const hasScores = (goals: readonly Goal[]) => goals.some((goal) => goal.points.length > 0);

// What a screen reader hears instead of the picture: the latest score of each goal and how many weeks it has.
export function progressSummary(goals: readonly Goal[]): string {
  if (!hasScores(goals)) return `${IepProgressText.CHART_TITLE}. ${IepProgressText.NO_POINTS}`;
  const weeks = progressWeeks(goals);
  const parts = goals
    .filter((goal) => goal.points.length > 0)
    .map((goal) => `${goal.goal_text}: ${IepProgressText.SCORE} ${goal.points.at(-1)!.score}, ${goal.points.length}`);
  return `${IepProgressText.CHART_TITLE}, ${shortDateLabel(weeks[0]!)} to ${shortDateLabel(weeks.at(-1)!)}. ${parts.join(". ")}.`;
}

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
