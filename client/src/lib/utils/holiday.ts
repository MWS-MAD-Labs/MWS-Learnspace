import { CommonHolidayName, HolidayColumnLabel, HolidayText, RecapText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
import type { Holiday, HolidayBody } from "#lib/validation/holiday.ts";
import { addCalendarMonthsClamped, addDays, isWeekday, longDateLabel, weekdayDateLabel, weekdayName } from "./school-date.ts";

export type HolidayForm = { id: string | null; name: string; start: string; end: string };
export type CommonHoliday = { id: string; name: CommonHolidayName; date: string; dateLabel: string };

enum CommonHolidayDate {
  NEW_YEAR = "01-01",
  LABOUR_DAY = "05-01",
  PANCASILA_DAY = "06-01",
  INDEPENDENCE_DAY = "08-17",
  CHRISTMAS_DAY = "12-25",
}

const COMMON_HOLIDAYS: readonly { name: CommonHolidayName; monthDay: CommonHolidayDate }[] = [
  { name: CommonHolidayName.NEW_YEAR, monthDay: CommonHolidayDate.NEW_YEAR },
  { name: CommonHolidayName.LABOUR_DAY, monthDay: CommonHolidayDate.LABOUR_DAY },
  { name: CommonHolidayName.PANCASILA_DAY, monthDay: CommonHolidayDate.PANCASILA_DAY },
  { name: CommonHolidayName.INDEPENDENCE_DAY, monthDay: CommonHolidayDate.INDEPENDENCE_DAY },
  { name: CommonHolidayName.CHRISTMAS_DAY, monthDay: CommonHolidayDate.CHRISTMAS_DAY },
];

export const emptyHolidayForm = (): HolidayForm => ({ id: null, name: "", start: "", end: "" });

export const toHolidayForm = (holiday: Holiday): HolidayForm => ({ id: holiday.id, name: holiday.name, start: holiday.start_date, end: holiday.end_date });

export const toHolidayBody = (form: HolidayForm): HolidayBody => ({ name: form.name.trim(), start_date: form.start, end_date: form.end });

const MS_PER_DAY = 86_400_000;
const calendarDays = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY) + 1;

// Monday to Friday days inside a holiday: the days it takes away from school.
export function schoolDaysIn(holiday: Pick<Holiday, "start_date" | "end_date">): number {
  let count = 0;
  for (let date = holiday.start_date; date <= holiday.end_date; date = addDays(date, 1)) if (isWeekday(date)) count += 1;
  return count;
}

export type HolidayErrors = { name?: string; dates?: string };

export const hasHolidayErrors = (errors: HolidayErrors) => Object.keys(errors).length > 0;

// The same rules as the server, so a bad holiday never leaves the browser. Overlaps and days that already
// have attendance are the server's to say, since they depend on data the form does not hold.
export function holidayErrors(form: HolidayForm, year: { start_date: string; end_date: string | null }): HolidayErrors {
  const errors: HolidayErrors = {};
  if (form.name.trim() === "" || form.name.length > LIMITS.HOLIDAY_NAME_MAX) errors.name = HolidayText.NAME_REQUIRED;
  if (!form.start || !form.end) errors.dates = HolidayText.PICK_DATES;
  else if (form.start > form.end) errors.dates = RecapText.RANGE_ORDER;
  else if (calendarDays(form.start, form.end) > LIMITS.HOLIDAY_DAYS_MAX) errors.dates = HolidayText.TOO_LONG;
  else if (form.start < year.start_date || (year.end_date !== null && form.end > year.end_date)) errors.dates = HolidayText.OUTSIDE_YEAR;
  else if (schoolDaysIn({ start_date: form.start, end_date: form.end }) === 0) errors.dates = HolidayText.NO_SCHOOL_DAY;
  return errors;
}

export const sortHolidays = (items: readonly Holiday[]) =>
  [...items].sort((left, right) => left.start_date.localeCompare(right.start_date) || left.id.localeCompare(right.id));

export function commonHolidays(
  year: { start_date: string; end_date: string | null },
  existing: readonly Pick<Holiday, "start_date" | "end_date">[],
): CommonHoliday[] {
  const end = year.end_date ?? addDays(addCalendarMonthsClamped(year.start_date, 12), -1);
  const firstYear = Number(year.start_date.slice(0, 4));
  const lastYear = Number(end.slice(0, 4));
  const candidates: CommonHoliday[] = [];

  for (let calendarYear = firstYear; calendarYear <= lastYear; calendarYear += 1) {
    for (const holiday of COMMON_HOLIDAYS) {
      const date = `${calendarYear}-${holiday.monthDay}`;
      if (date < year.start_date || date > end || !isWeekday(date)) continue;
      if (existing.some((item) => item.start_date <= date && date <= item.end_date)) continue;
      candidates.push({ id: `${holiday.name}:${date}`, name: holiday.name, date, dateLabel: longDateLabel(date) });
    }
  }

  return candidates.sort((left, right) => left.date.localeCompare(right.date));
}

export enum HolidayColumn {
  NAME = "name",
  FROM = "from",
  TO = "to",
  DAYS = "days",
  ACTIONS = "actions",
}

export const HOLIDAY_COLUMNS: readonly TableColumn[] = [
  { key: HolidayColumn.NAME, label: HolidayColumnLabel.NAME },
  { key: HolidayColumn.FROM, label: HolidayColumnLabel.FROM },
  { key: HolidayColumn.TO, label: HolidayColumnLabel.TO },
  { key: HolidayColumn.DAYS, label: HolidayColumnLabel.DAYS, align: TableAlignment.RIGHT },
  { key: HolidayColumn.ACTIONS, label: "", accessibleLabel: HolidayText.ROW_ACTIONS, width: "3rem" },
];

export function holidayCell(holiday: Holiday, key: string): string {
  switch (key) {
    case HolidayColumn.NAME:
      return holiday.name;
    case HolidayColumn.FROM:
      return weekdayDateLabel(holiday.start_date);
    case HolidayColumn.TO:
      return weekdayDateLabel(holiday.end_date);
    case HolidayColumn.DAYS:
      return String(schoolDaysIn(holiday));
    default:
      return "";
  }
}

// A holiday that is over is greyed in the list.
export const isPastHoliday = (holiday: Pick<Holiday, "end_date">, today: string) => holiday.end_date < today;

// Above the title: "2026/2027 · 14 holidays · 23 school days off".
export function holidaySummary(yearName: string, items: readonly Pick<Holiday, "start_date" | "end_date">[]): string {
  const days = items.reduce((sum, holiday) => sum + schoolDaysIn(holiday), 0);
  return [yearName, `${items.length} ${items.length === 1 ? HolidayText.HOLIDAY_ONE : HolidayText.HOLIDAY_MANY}`, `${days} ${days === 1 ? HolidayText.DAY_OFF : HolidayText.DAYS_OFF}`].join(" · ");
}

// Under the dates of the form: "4 school days, Tuesday to Friday", or nothing while the dates are not right.
export function holidayDaysHint(form: Pick<HolidayForm, "start" | "end">): string {
  if (!form.start || !form.end || form.start > form.end || calendarDays(form.start, form.end) > LIMITS.HOLIDAY_DAYS_MAX) return "";
  const days = schoolDaysIn({ start_date: form.start, end_date: form.end });
  if (days === 0) return "";
  const span = form.start === form.end ? weekdayName(form.start) : `${weekdayName(form.start)} ${HolidayText.TO} ${weekdayName(form.end)}`;
  return `${days} ${days === 1 ? HolidayText.SCHOOL_DAY : HolidayText.SCHOOL_DAYS}, ${span}`;
}
