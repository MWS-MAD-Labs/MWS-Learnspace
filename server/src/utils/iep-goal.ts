import { pointsKey } from "./iep-points";

export type GoalPeriod = { goal_points: readonly string[]; effective_from: string; effective_to: string };

// The same goal asked for twice: the same points over days that share at least one day. Dates are YYYY-MM-DD.
export const sameGoal = (a: GoalPeriod, b: GoalPeriod) =>
  pointsKey(a.goal_points) === pointsKey(b.goal_points) && a.effective_from <= b.effective_to && b.effective_from <= a.effective_to;
