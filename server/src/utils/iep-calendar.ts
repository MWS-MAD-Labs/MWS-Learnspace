import { addDays, daysBetween, mondayOf } from "./date";

// A week runs from Monday to Sunday and belongs to the month that holds its Thursday, so a month has four or five weeks and no
// week is split between two months.
const THURSDAY = 3;
const WEEK = 7;

export type CalendarSemester = { start: string; end: string; half_end: string | null };

export enum IepClosing {
  MONTH = "MONTH",
  MID_SEMESTER = "MID_SEMESTER",
  SEMESTER = "SEMESTER",
}

const thursdayOf = (monday: string) => addDays(monday, THURSDAY);

// "2026-11": the month of the week that starts on this Monday.
export const monthOfWeek = (monday: string): string => thursdayOf(monday).slice(0, 7);

// The Monday of the first week of a month: the week of its first Thursday.
export function firstWeekOf(month: string): string {
  const first = `${month}-01`;
  const thursday = addDays(first, (THURSDAY - ((new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7) + WEEK) % WEEK);
  return addDays(thursday, -THURSDAY);
}

// 1 to 5: the place of a week among the weeks of its month.
export const weekNumberInMonth = (monday: string): number => daysBetween(firstWeekOf(monthOfWeek(monday)), monday) / WEEK + 1;

// The last week of its month closes it, the week that holds the middle of a semester closes the first half, and the week that
// holds the end of a semester closes it. A week can close more than one.
export function closingOf(monday: string, semesters: readonly CalendarSemester[]): IepClosing[] {
  const sunday = addDays(monday, WEEK - 1);
  const closing: IepClosing[] = [];
  if (monthOfWeek(addDays(monday, WEEK)) !== monthOfWeek(monday)) closing.push(IepClosing.MONTH);
  if (semesters.some((semester) => semester.half_end !== null && monday <= semester.half_end && semester.half_end <= sunday)) closing.push(IepClosing.MID_SEMESTER);
  if (semesters.some((semester) => monday <= semester.end && semester.end <= sunday)) closing.push(IepClosing.SEMESTER);
  return closing;
}

// Every Monday from the week of the first day to the week of the last day.
export function mondaysBetween(first: string, last: string): string[] {
  const mondays: string[] = [];
  for (let monday = mondayOf(first); monday <= last; monday = addDays(monday, WEEK)) mondays.push(monday);
  return mondays;
}
