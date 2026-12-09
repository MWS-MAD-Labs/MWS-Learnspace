import { formatIsoDate } from "../utils/date";
import { planUnits, type PlanUnit } from "../utils/iep-plan-period";
import type { CalendarWeek } from "../utils/iep-calendar";
import { IepWeekService } from "./iep-week-service";

type PlanDates = { period_start: Date; period_end: Date; weeks: number };
type Db = Parameters<typeof IepWeekService.calendar>[0];

// A week of a plan, and whether it is the last week of its month: the one that also asks for the observation and the recommendations of the month.
export type PlanWeek = PlanUnit & { last: boolean };

// A plan of a month has at most six weeks, so one that runs longer is a plan of a year.
const MONTH_PLAN_DAYS_MAX = 42;

const daysBetween = (start: string, end: string) => Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000);

// The weeks of a plan of a month are counted from its first day. The weeks of a plan of a year are the weeks of the school that fall in its dates,
// so it has the same weeks as twelve plans of a month.
export function planWeeksFrom(plan: PlanDates, calendar: CalendarWeek[]): PlanWeek[] {
  const start = formatIsoDate(plan.period_start);
  const end = formatIsoDate(plan.period_end);
  // Two years of the calendar should not share days; if they do, a week is counted once.
  const inside = daysBetween(start, end) > MONTH_PLAN_DAYS_MAX ? calendar.filter((week, index, all) => week.start <= end && start <= week.end && all.findIndex((other) => other.start === week.start) === index) : [];
  if (inside.length === 0) return planUnits(start, end, plan.weeks).map((unit, index, all) => ({ ...unit, last: index === all.length - 1 }));
  return inside.map((week, index) => ({ start: week.start < start ? start : week.start, end: week.end > end ? end : week.end, last: inside[index + 1]?.month !== week.month }));
}

export async function planWeeksOf(db: Db, plan: PlanDates): Promise<PlanWeek[]> {
  return planWeeksFrom(plan, (await IepWeekService.calendar(db)).weeks);
}
