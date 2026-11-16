import { addDays, daysBetween, mondayOf } from "./date";

const WEEK = 7;
const WEEKS_PER_MONTH = 4;

export type CalendarSemester = { start: string; end: string; half_end: string | null };
// A week of the master data: where it starts and ends and which month and place in the month it has.
export type CalendarWeek = { month: string; week_number: number; start: string; end: string };

export enum IepClosing {
  MONTH = "MONTH",
  MID_SEMESTER = "MID_SEMESTER",
  SEMESTER = "SEMESTER",
}

const monthKey = (isoDate: string) => isoDate.slice(0, 7);

const lastDayOf = (month: string): string => {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
};

// Four weeks for a month: the first runs from the first day of the month to the Sunday after its first Monday, the next two take
// seven days each, and the last runs to the end of the month. Cut to the first and last day of the semester.
export function weeksOfMonth(month: string, semester: Pick<CalendarSemester, "start" | "end">): CalendarWeek[] {
  const first = `${month}-01`;
  const last = lastDayOf(month);
  const from = first < semester.start ? semester.start : first;
  const to = last > semester.end ? semester.end : last;
  if (from > to) return [];
  const monday = addDays(mondayOf(first), mondayOf(first) < first ? WEEK : 0);
  const ends = [addDays(monday, WEEK - 1), addDays(monday, 2 * WEEK - 1), addDays(monday, 3 * WEEK - 1), last];
  const weeks: CalendarWeek[] = [];
  let start = from;
  ends.forEach((end, index) => {
    const stop = index === WEEKS_PER_MONTH - 1 || end > to ? to : end;
    if (start > stop) return;
    weeks.push({ month, week_number: index + 1, start, end: stop });
    start = addDays(stop, 1);
  });
  return weeks;
}

// Every week of a semester, month by month.
export function weeksOfSemester(semester: Pick<CalendarSemester, "start" | "end">): CalendarWeek[] {
  const weeks: CalendarWeek[] = [];
  for (let month = monthKey(semester.start); month <= monthKey(semester.end); month = monthKey(addDays(lastDayOf(month), 1))) weeks.push(...weeksOfMonth(month, semester));
  return weeks;
}

// What a week closes: the month when no later week is in it, the first half of the semester when the middle falls in it, the
// semester when its last day does. `weeks` are all the weeks the week is counted with.
export function closingOf(week: Pick<CalendarWeek, "month" | "start" | "end">, weeks: readonly Pick<CalendarWeek, "month" | "start">[], semesters: readonly CalendarSemester[]): IepClosing[] {
  const closing: IepClosing[] = [];
  if (!weeks.some((other) => other.month === week.month && other.start > week.start)) closing.push(IepClosing.MONTH);
  if (semesters.some((semester) => semester.half_end !== null && week.start <= semester.half_end && semester.half_end <= week.end)) closing.push(IepClosing.MID_SEMESTER);
  if (semesters.some((semester) => week.start <= semester.end && semester.end <= week.end)) closing.push(IepClosing.SEMESTER);
  return closing;
}

// The week a day falls in, or null.
export const weekOfDay = <T extends Pick<CalendarWeek, "start" | "end">>(weeks: readonly T[], day: string): T | null => weeks.find((week) => week.start <= day && day <= week.end) ?? null;

export const daysInWeek = (week: Pick<CalendarWeek, "start" | "end">): number => daysBetween(week.start, week.end) + 1;

export type SummaryWindow = { type: "MONTHLY" | "MID_SEMESTER" | "SEMESTER"; start: string; end: string };

// The summaries a day counts toward: its month (all the weeks of the month in the semester), the first half of its semester when the
// day is in it, and the semester. Nothing for a day outside every semester.
export function summaryWindowsOf(day: string, weeks: readonly CalendarWeek[], semesters: readonly CalendarSemester[]): SummaryWindow[] {
  const semester = semesters.find((entry) => entry.start <= day && day <= entry.end);
  const week = weekOfDay(weeks, day);
  if (!semester || !week) return [];
  const month = weeks.filter((other) => other.month === week.month && other.start >= semester.start && other.end <= semester.end);
  const windows: SummaryWindow[] = [{ type: "MONTHLY", start: month.reduce((min, other) => (other.start < min ? other.start : min), week.start), end: month.reduce((max, other) => (other.end > max ? other.end : max), week.end) }];
  if (semester.half_end !== null && day <= semester.half_end) windows.push({ type: "MID_SEMESTER", start: semester.start, end: semester.half_end });
  windows.push({ type: "SEMESTER", start: semester.start, end: semester.end });
  return windows;
}
