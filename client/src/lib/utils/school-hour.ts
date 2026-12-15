import { ClassText, SchoolHourColumnLabel, SchoolHourText, WeekdayShort } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Weekday, WEEKDAYS } from "#lib/constants/school-hour.ts";
import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
import { TIME_PATTERN, type SchoolHour, type SchoolHourBody } from "#lib/validation/school-hour.ts";
import { daysBetween, weekdayDateLabel } from "./school-date.ts";

export type SchoolHourForm = {
  id: string | null;
  unitId: string;
  name: string;
  start: string;
  end: string;
  days: Weekday[];
  from: string;
  to: string;
};

// The question before school hours are saved: which unit and hours, then what it does.
export const schoolHourMessage = (unit: string, name: string) => `${unit}, ${name}: ${SchoolHourText.SAVE_MESSAGE}`;

export const emptySchoolHourForm = (): SchoolHourForm => ({ id: null, unitId: "", name: "", start: "", end: "", days: [...WEEKDAYS], from: "", to: "" });

export const toSchoolHourForm = (item: SchoolHour): SchoolHourForm => ({
  id: item.id,
  unitId: item.unit.id,
  name: item.name,
  start: item.start_time,
  end: item.end_time,
  days: [...item.days],
  from: item.start_date ?? "",
  to: item.end_date ?? "",
});

export const toSchoolHourBody = (form: SchoolHourForm): SchoolHourBody => ({
  unit_id: form.unitId,
  name: form.name.trim(),
  start_time: form.start,
  end_time: form.end,
  days: WEEKDAYS.filter((day) => form.days.includes(day)),
  start_date: form.from === "" ? null : form.from,
  end_date: form.to === "" ? null : form.to,
});

export type SchoolHourErrors = { unit?: string; name?: string; times?: string; days?: string; dates?: string };

export const hasSchoolHourErrors = (errors: SchoolHourErrors) => Object.keys(errors).length > 0;

// The same rules as the server, so a bad schedule never leaves the browser. Clashes with other schedules are the server's to say.
export function schoolHourErrors(form: SchoolHourForm): SchoolHourErrors {
  const errors: SchoolHourErrors = {};
  if (form.unitId === "") errors.unit = SchoolHourText.UNIT_REQUIRED;
  if (form.name.trim() === "" || form.name.length > LIMITS.SCHOOL_HOUR_NAME_MAX) errors.name = SchoolHourText.NAME_REQUIRED;
  if (!TIME_PATTERN.test(form.start) || !TIME_PATTERN.test(form.end)) errors.times = SchoolHourText.TIME_REQUIRED;
  else if (form.start >= form.end) errors.times = SchoolHourText.TIME_ORDER;
  if (form.days.length === 0) errors.days = SchoolHourText.DAYS_REQUIRED;
  if ((form.from === "") !== (form.to === "")) errors.dates = SchoolHourText.DATES_TOGETHER;
  else if (form.from !== "" && form.from > form.to) errors.dates = SchoolHourText.DATE_ORDER;
  else if (form.from !== "" && daysBetween(form.from, form.to) + 1 > LIMITS.SCHOOL_HOUR_DAYS_MAX) errors.dates = SchoolHourText.TOO_LONG;
  return errors;
}

const SHORT: Record<Weekday, WeekdayShort> = {
  [Weekday.MONDAY]: WeekdayShort.MONDAY,
  [Weekday.TUESDAY]: WeekdayShort.TUESDAY,
  [Weekday.WEDNESDAY]: WeekdayShort.WEDNESDAY,
  [Weekday.THURSDAY]: WeekdayShort.THURSDAY,
  [Weekday.FRIDAY]: WeekdayShort.FRIDAY,
};

export const WEEKDAY_OPTIONS = WEEKDAYS.map((day) => ({ value: day, label: SHORT[day] }));

// "Mon to Fri" for the whole week or a run of days, else the days one by one.
export function daysText(days: readonly Weekday[]): string {
  const picked = WEEKDAYS.filter((day) => days.includes(day));
  const indexes = picked.map((day) => WEEKDAYS.indexOf(day));
  const run = picked.length > 2 && indexes.every((index, position) => position === 0 || index === indexes[position - 1]! + 1);
  return run ? `${SHORT[picked[0]!]} ${SchoolHourText.DAYS_TO} ${SHORT[picked.at(-1)!]}` : picked.map((day) => SHORT[day]).join(", ");
}

// The regular schedule first, then dated ones by date; units by name.
export const sortSchoolHours = (items: readonly SchoolHour[]) =>
  [...items].sort(
    (left, right) =>
      left.unit.name.localeCompare(right.unit.name, undefined, { numeric: true }) ||
      (left.start_date ?? "").localeCompare(right.start_date ?? "") ||
      left.start_time.localeCompare(right.start_time) ||
      left.id.localeCompare(right.id),
  );

export enum SchoolHourColumn {
  UNIT = "unit",
  NAME = "name",
  DAYS = "days",
  STARTS = "starts",
  ENDS = "ends",
  FROM = "from",
  TO = "to",
  ACTIONS = "actions",
}

export const SCHOOL_HOUR_COLUMNS: readonly TableColumn[] = [
  { key: SchoolHourColumn.UNIT, label: SchoolHourColumnLabel.UNIT },
  { key: SchoolHourColumn.NAME, label: SchoolHourColumnLabel.NAME },
  { key: SchoolHourColumn.DAYS, label: SchoolHourColumnLabel.DAYS },
  { key: SchoolHourColumn.STARTS, label: SchoolHourColumnLabel.STARTS, align: TableAlignment.RIGHT },
  { key: SchoolHourColumn.ENDS, label: SchoolHourColumnLabel.ENDS, align: TableAlignment.RIGHT },
  { key: SchoolHourColumn.FROM, label: SchoolHourColumnLabel.FROM },
  { key: SchoolHourColumn.TO, label: SchoolHourColumnLabel.TO },
  { key: SchoolHourColumn.ACTIONS, label: "", accessibleLabel: SchoolHourText.ROW_ACTIONS, width: "3rem" },
];

const EMPTY = ClassText.EMPTY_VALUE;

export function schoolHourCell(item: SchoolHour, key: string): string {
  switch (key) {
    case SchoolHourColumn.UNIT:
      return item.unit.name;
    case SchoolHourColumn.NAME:
      return item.name;
    case SchoolHourColumn.DAYS:
      return daysText(item.days);
    case SchoolHourColumn.STARTS:
      return item.start_time;
    case SchoolHourColumn.ENDS:
      return item.end_time;
    case SchoolHourColumn.FROM:
      return item.start_date ? weekdayDateLabel(item.start_date) : EMPTY;
    case SchoolHourColumn.TO:
      return item.end_date ? weekdayDateLabel(item.end_date) : EMPTY;
    default:
      return "";
  }
}

// Above the title: "3 units · 6 schedules, 2 of them dated".
export function schoolHourSummary(items: readonly Pick<SchoolHour, "unit" | "start_date">[]): string {
  const units = new Set(items.map((item) => item.unit.id)).size;
  const dated = items.filter((item) => item.start_date).length;
  const schedules = `${items.length} ${items.length === 1 ? SchoolHourText.SCHEDULE_ONE : SchoolHourText.SCHEDULE_MANY}`;
  return `${units} ${units === 1 ? SchoolHourText.UNIT_ONE : SchoolHourText.UNIT_MANY} · ${dated > 0 ? `${schedules}, ${dated} ${SchoolHourText.DATED}` : schedules}`;
}
