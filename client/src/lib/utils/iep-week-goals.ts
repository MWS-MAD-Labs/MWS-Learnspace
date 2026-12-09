import { IepWeekGoalsText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { IepWeekGoals } from "#lib/validation/iep-week-goals.ts";

// A teacher picks goals while the week is not sent, the week before it was sent, and there is school.
export const canPickGoals = (week: IepWeekGoals | null): boolean => week !== null && week.can_write && week.state !== "SUBMITTED" && !week.no_school && week.previous_week_to_send === null;

// Save is on when something is ticked and the week would not hold more goals than it may.
export const canSavePick = (week: IepWeekGoals | null, ticked: ReadonlySet<string>): boolean => canPickGoals(week) && ticked.size > 0 && week!.goals.length + ticked.size <= LIMITS.IEP_WEEK_GOALS_MAX;

// The one line that says why the goals cannot be picked now; null when they can, or when there is nothing to say.
export function pickHold(week: IepWeekGoals | null): IepWeekGoalsText | null {
  if (week === null || !week.can_write || week.no_school) return null;
  if (week.state === "SUBMITTED") return IepWeekGoalsText.SUBMITTED;
  if (week.previous_week_to_send !== null) return IepWeekGoalsText.PREVIOUS_UNSENT;
  return null;
}

// No goal is active: every goal of the plan was achieved, so a new one has to be added.
export const allGoalsAchieved = (week: IepWeekGoals | null, planGoalCount: number): boolean => week !== null && week.goals.length === 0 && week.available.length === 0 && week.pending_review === 0 && planGoalCount > 0;

export const pendingText = (count: number): string => `${count} ${count === 1 ? "goal is" : "goals are"} waiting for review`;
