import { addDays } from "./date";

const WEEK_DAYS = 7;

// The Sunday that ends the week that starts on a Monday.
export const weekEndOf = (monday: string): string => addDays(monday, WEEK_DAYS - 1);

// The Mondays of the weeks of a plan, first to last.
export const planMondays = (start: string, weeks: number): string[] => Array.from({ length: weeks }, (_, index) => addDays(start, index * WEEK_DAYS));
