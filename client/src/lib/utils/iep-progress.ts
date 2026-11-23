import { IepProgressText } from "#lib/constants/copy.ts";
import type { IepProgress } from "#lib/validation/iep.ts";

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
