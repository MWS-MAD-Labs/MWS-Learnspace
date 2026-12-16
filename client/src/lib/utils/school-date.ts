import { WeekdayName } from "#lib/constants/copy.ts";

const MS_PER_DAY = 86_400_000;
const SATURDAY = 6;
const SUNDAY = 0;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const parse = (isoDate: string) => new Date(`${isoDate}T00:00:00.000Z`);
const format = (date: Date) => date.toISOString().slice(0, 10);

export const isIsoDate = (value: string) => ISO_DATE_PATTERN.test(value) && format(parse(value)) === value;

// Today's calendar date in the given time zone; en-CA prints YYYY-MM-DD.
export const todayIn = (timeZone: string, now: Date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

export const isWeekday = (isoDate: string) => {
  const day = parse(isoDate).getUTCDay();
  return day !== SATURDAY && day !== SUNDAY;
};

export const addDays = (isoDate: string, days: number) => format(new Date(parse(isoDate).getTime() + days * MS_PER_DAY));

export function addCalendarMonthsClamped(isoDate: string, months: number): string {
  const date = parse(isoDate);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const day = date.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return format(new Date(Date.UTC(year, month, Math.min(day, lastDay))));
}

export const isWithinCalendarMonths = (from: string, to: string, months: number) => to <= addCalendarMonthsClamped(from, months);

export type HolidayCheck = (isoDate: string) => boolean;

// Holidays cannot overlap and are at most 120 days each, but several can follow one another. The search for the
// next school day stops after this many days, so a list that covers everything can never hang the page.
const MAX_SKIPPED_DAYS = 800;

const noHoliday: HolidayCheck = () => false;

export const isSchoolDay = (isoDate: string, isHoliday: HolidayCheck = noHoliday) => isWeekday(isoDate) && !isHoliday(isoDate);

// The next or previous school day: Monday to Friday, and not a holiday.
export function shiftSchoolDay(isoDate: string, step: 1 | -1, isHoliday: HolidayCheck = noHoliday) {
  let date = addDays(isoDate, step);
  for (let skipped = 0; !isSchoolDay(date, isHoliday) && skipped < MAX_SKIPPED_DAYS; skipped += 1) date = addDays(date, step);
  return date;
}

// The date itself if it is a school day, otherwise the school day before it.
export const lastSchoolDay = (date: string, isHoliday: HolidayCheck = noHoliday) =>
  isSchoolDay(date, isHoliday) ? date : shiftSchoolDay(date, -1, isHoliday);

const FRIDAY_OFFSET = 4;
const DAYS_PER_WEEK = 7;

export type DateRange = { from: string; to: string };

// Monday to Friday of the week holding the date.
export function weekRange(isoDate: string): DateRange {
  const sinceMonday = (parse(isoDate).getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;
  const monday = addDays(isoDate, -sinceMonday);
  return { from: monday, to: addDays(monday, FRIDAY_OFFSET) };
}

// First to last day of the month holding the date.
export function monthRange(isoDate: string): DateRange {
  const start = parse(`${isoDate.slice(0, 7)}-01`);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  return { from: format(start), to: format(end) };
}

// The first day of the month that many months away.
export function shiftMonth(isoDate: string, months: number): string {
  const start = parse(`${isoDate.slice(0, 7)}-01`);
  return format(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, 1)));
}

export const maxDate = (left: string, right: string) => (left > right ? left : right);
export const minDate = (left: string, right: string) => (left < right ? left : right);

export const daysBetween = (from: string, to: string) => Math.round((parse(to).getTime() - parse(from).getTime()) / MS_PER_DAY);

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

// "Mon 26", for a column header.
export const shortDayLabel = (isoDate: string) => `${WEEKDAY_SHORT[parse(isoDate).getUTCDay()]} ${Number(isoDate.slice(8, 10))}`;

export const shortDateLabel = (isoDate: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(parse(isoDate));

// "25 Nov 2026", a date with its year, for what is kept or printed.
export const fullDateLabel = (isoDate: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(parse(isoDate));

// "Nov", the short name of the month of a date.
export const shortMonthLabel = (isoDate: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(parse(isoDate));

// "Mon, 17 Aug 2026", a date with its weekday and year, for a row of a table.
export const weekdayDateLabel = (isoDate: string) => `${WEEKDAY_SHORT[parse(isoDate).getUTCDay()]}, ${fullDateLabel(isoDate)}`;

// "Tue 3 Nov", for the label of a single day.
export const dayMonthWeekdayLabel = (isoDate: string) => `${WEEKDAY_SHORT[parse(isoDate).getUTCDay()]} ${shortDateLabel(isoDate)}`;

// "October", the month of a date alone, where the year is known around it.
export const monthNameLabel = (isoDate: string) => new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(parse(isoDate));

// "October 2026".
export const monthYearLabel = (isoDate: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(parse(isoDate));

export const longDateLabel = (isoDate: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "UTC" }).format(parse(isoDate));

// "30 Oct 2026, 08:12" in the school's time zone, for a moment taken from the server.
export const formatSchoolDateTime = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

// "Monday", so a date can be told apart from the day it falls on without reading it.
export const weekdayName = (isoDate: string): WeekdayName => Object.values(WeekdayName)[parse(isoDate).getUTCDay()]!;

// The months of a school year, as YYYY-MM, from the month it starts to the month it ends (twelve from the start when it has no end yet); none without a year.
export function schoolYearMonths(year: { start_date: string; end_date: string | null } | null): string[] {
  if (!year) return [];
  const first = year.start_date.slice(0, 7);
  const count = year.end_date ? Math.max(1, (Number(year.end_date.slice(0, 4)) - Number(first.slice(0, 4))) * 12 + Number(year.end_date.slice(5, 7)) - Number(first.slice(5, 7)) + 1) : 12;
  return Array.from({ length: count }, (_, index) => addCalendarMonthsClamped(`${first}-01`, index).slice(0, 7));
}

// The months a Mid Semester or Semester report takes the place of the monthly one: the month the first half of a semester ends, and the month it ends.
export const periodMonthsOf = (year: { semesters: readonly { end_date: string; half_end_date: string | null }[] } | null): string[] =>
  [...new Set((year?.semesters ?? []).flatMap((semester) => [...(semester.half_end_date ? [semester.half_end_date.slice(0, 7)] : []), semester.end_date.slice(0, 7)]))].sort();

// A month that has a monthly report: the one asked for, or the last one before it when a Mid Semester or Semester report takes its place.
export function monthlyMonth(month: string, periodMonths: readonly string[]): string {
  let at = month;
  while (periodMonths.includes(at)) at = shiftMonth(`${at}-01`, -1).slice(0, 7);
  return at;
}

// The next or the previous month that has a monthly report.
export function stepMonthly(month: string, step: 1 | -1, periodMonths: readonly string[]): string {
  let at = shiftMonth(`${month}-01`, step).slice(0, 7);
  while (periodMonths.includes(at)) at = shiftMonth(`${at}-01`, step).slice(0, 7);
  return at;
}
