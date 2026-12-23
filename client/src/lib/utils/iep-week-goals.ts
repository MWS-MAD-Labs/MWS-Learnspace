import { IepProgramFieldText, IepWeekGoalsText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { IepWeekGoalItem, IepWeekGoals } from "#lib/validation/iep-week-goals.ts";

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

// No goal is active: every goal of the plan was achieved, so the Plan IEP needs another short term goal.
export const allGoalsAchieved = (week: IepWeekGoals | null, planGoalCount: number): boolean => week !== null && week.goals.length === 0 && week.available.length === 0 && week.pending_review === 0 && planGoalCount > 0;

export const pendingText = (count: number): string => `${count} ${count === 1 ? "goal is" : "goals are"} waiting for review`;

// A goal of the week, and whether the week already holds it; the others can be picked.
export type WeekGoalRow = { goal: IepWeekGoalItem; held: boolean };
// The goals under one long term goal of the Plan IEP; `statement` is null for the goals written without one.
export type WeekGoalGroup = { key: string; label: string; statement: string | null; rows: WeekGoalRow[] };

const NO_LONG_GOAL = "other";
const byNumber = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

// The goals of the week as the Plan IEP holds them: each long term goal with its short term goals in order (1.2 before 1.10), then those without one.
export function weekGoalGroups(week: IepWeekGoals): WeekGoalGroup[] {
  const rows: WeekGoalRow[] = [...week.goals.map((goal) => ({ goal, held: true })), ...week.available.map((goal) => ({ goal, held: false }))];
  const groups = new Map<string, { long: IepWeekGoalItem["long_goal"]; rows: WeekGoalRow[] }>();
  for (const row of rows) {
    const long = row.goal.long_goal;
    const key = long?.id ?? NO_LONG_GOAL;
    const group = groups.get(key);
    if (group) group.rows.push(row);
    else groups.set(key, { long, rows: [row] });
  }
  return [...groups]
    .sort(([, a], [, b]) => (a.long && b.long ? byNumber(a.long.number, b.long.number) : a.long ? -1 : 1))
    .map(([key, group]) => ({
      key,
      label: group.long ? `${IepProgramFieldText.LONG_GOAL} ${group.long.number}${group.long.area ? ` · ${group.long.area}` : ""}` : IepWeekGoalsText.OTHER_GOALS,
      statement: group.long?.statement ?? null,
      rows: group.rows.sort((a, b) => byNumber(a.goal.short_goal?.number ?? String(a.goal.number), b.goal.short_goal?.number ?? String(b.goal.number))),
    }));
}
