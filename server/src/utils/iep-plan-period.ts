import { addDays, mondayOf } from "./date";

// The first Monday on or after a day.
const mondayOnOrAfter = (day: string): string => {
  const monday = mondayOf(day);
  return monday === day ? day : addDays(monday, 7);
};

const WEEK_DAYS = 7;

// The Sunday that ends the week that starts on a Monday.
export const weekEndOf = (monday: string): string => addDays(monday, WEEK_DAYS - 1);

export type PlanUnit = { start: string; end: string };

// The Sunday that ends the first stretch of a plan of a month: the Sunday after the first Monday on or after its first day, so a month
// that starts in the middle of a week has a short first week (November 2026: 1 to 8), as the weeks of the school are made.
const firstStretchEnd = (start: string): string => {
  const monday = mondayOnOrAfter(start);
  return weekEndOf(monday);
};

// The stretches of a plan that evidence is written for, first to last. A plan of one week is one stretch from its first to its
// last day, which may be longer than seven days (the last week of a month runs to the end of it). A plan of several weeks follows the weeks
// of the school: the first stretch ends on the Sunday after the first Monday, those after it are seven days, and the last one runs to the
// end of the plan.
export const planUnits = (start: string, end: string, weeks: number): PlanUnit[] => {
  if (weeks === 1) return [{ start, end }];
  const units: PlanUnit[] = [];
  let from = start;
  let to = firstStretchEnd(start);
  for (let index = 0; index < weeks; index += 1) {
    const last = index === weeks - 1;
    units.push({ start: from, end: last ? end : to });
    from = addDays(to, 1);
    to = addDays(from, WEEK_DAYS - 1);
  }
  return units;
};

// The first day of each stretch: what the evidence of a stretch is filed under.
export const planMondays = (start: string, end: string, weeks: number): string[] => planUnits(start, end, weeks).map((unit) => unit.start);
