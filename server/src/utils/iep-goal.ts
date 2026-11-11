export type GoalPeriod = { goal_text: string; effective_from: string; effective_to: string };

// Words compared without case or extra spaces, so "Greets  a Friend" and "greets a friend" are one goal.
export const goalKey = (text: string) => text.trim().replace(/\s+/g, " ").toLocaleLowerCase();

// The same goal asked for twice: the same words over days that share at least one day. Dates are YYYY-MM-DD.
export const sameGoal = (a: GoalPeriod, b: GoalPeriod) =>
  goalKey(a.goal_text) === goalKey(b.goal_text) && a.effective_from <= b.effective_to && b.effective_from <= a.effective_to;
