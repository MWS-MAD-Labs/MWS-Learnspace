import { HolidayColumnLabel, HolidayText, RecapText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { TableColumn } from "#lib/constants/ui.ts";
import type { Holiday, HolidayBody } from "#lib/validation/holiday.ts";
import { addDays, isWeekday } from "./school-date.ts";

export type HolidayForm = { id: string | null; name: string; start: string; end: string };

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
  { key: HolidayColumn.DAYS, label: HolidayColumnLabel.DAYS },
  { key: HolidayColumn.ACTIONS, label: HolidayColumnLabel.ACTIONS },
];

export function holidayCell(holiday: Holiday, key: string): string {
  switch (key) {
    case HolidayColumn.NAME:
      return holiday.name;
    case HolidayColumn.FROM:
      return holiday.start_date;
    case HolidayColumn.TO:
      return holiday.end_date;
    case HolidayColumn.DAYS:
      return String(schoolDaysIn(holiday));
    default:
      return "";
  }
}
