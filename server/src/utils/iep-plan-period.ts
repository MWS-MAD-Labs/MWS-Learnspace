import { addDays } from "./date";

const WEEK_DAYS = 7;

// The last day of a week that starts on `start`.
export const weekEndOf = (start: string): string => addDays(start, WEEK_DAYS - 1);

export type PlanUnit = { start: string; end: string };

// The stretches of a plan that evidence is written for, first to last. A plan of one week is one stretch from its first to its
// last day, which may be longer than seven days (the last week of a month runs to the end of it). A longer plan keeps a stretch
// for every seven days.
export const planUnits = (start: string, end: string, weeks: number): PlanUnit[] =>
  weeks === 1 ? [{ start, end }] : Array.from({ length: weeks }, (_, index) => ({ start: addDays(start, index * WEEK_DAYS), end: addDays(start, index * WEEK_DAYS + WEEK_DAYS - 1) }));
