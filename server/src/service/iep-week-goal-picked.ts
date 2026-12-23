import type { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { planWeeksOf } from "./iep-plan-weeks";

type Db = Prisma.TransactionClient | typeof prismaClient;

// The goals a plan holds for a week, picked or carried over. A plan that has no goal picked for any week still works the way plans did
// before goals were picked, and gives null: every goal written up to the week. Once a plan has one, each week holds only its goals.
// The goals that come from the Plan IEP always wait to be picked: until one is, a week holds only the goals it was already written about.
export async function pickedGoalIds(db: Db, planId: string, week: string): Promise<Set<string> | null> {
  if ((await db.iepWeekGoal.count({ where: { plan_id: planId } })) === 0) {
    const fromPlanIep = await db.iepGoal.count({ where: { plan_id: planId, plan: { academic_year_id: { not: null } }, versions: { some: { short_goal_id: { not: null } } } } });
    if (fromPlanIep === 0) return null;
    const written = await db.iepEvidenceEntry.findMany({ where: { evidence: { plan_id: planId, week_starting: parseIsoDate(week) } }, select: { goal_id: true } });
    return new Set(written.map((entry) => entry.goal_id));
  }
  const rows = await db.iepWeekGoal.findMany({ where: { plan_id: planId, week_starting: parseIsoDate(week) }, select: { goal_id: true } });
  return new Set(rows.map((row) => row.goal_id));
}

type PlanDates = { period_start: Date; period_end: Date; weeks: number };

export const weekUnitsOf = (plan: PlanDates) => planWeeksOf(prismaClient, plan);

// The week a goal is written for when nobody names one: the week of the plan that holds today, the first before it starts, the last after it ends.
export async function currentWeekOf(plan: PlanDates, today: string = todayIn(SCHOOL_TIME_ZONE)): Promise<string> {
  const units = await weekUnitsOf(plan);
  return (units.find((unit) => unit.start <= today && today <= unit.end) ?? (today < units[0]!.start ? units[0]! : units[units.length - 1]!)).start;
}

// The week asked for when it is one of the plan, else the current one.
export const weekIn = async (plan: PlanDates, named: string | undefined) => (named !== undefined && (await weekUnitsOf(plan)).some((unit) => unit.start === named) ? named : currentWeekOf(plan));

// A goal belongs to the weeks from the one it was written in; a goal with no week was written for the first week of its plan.
export const goalIsIn = (goal: { introduced_week: Date | null }, plan: { period_start: Date }, week: string) => formatIsoDate(goal.introduced_week ?? plan.period_start) <= week;
