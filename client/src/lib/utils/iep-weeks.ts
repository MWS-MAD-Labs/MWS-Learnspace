import { SchoolWeekText } from "#lib/constants/copy.ts";
import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
import type { IepCalendarWeek } from "#lib/validation/iep.ts";
import { monthNameLabel, monthYearLabel, shortDateLabel } from "./school-date.ts";

export enum WeekColumn {
  MONTH = "month",
  WEEK = "week",
  DATES = "dates",
  DAYS = "days",
  CLOSES = "closes",
  STATUS = "status",
  ACTIONS = "actions",
}

export const WEEK_COLUMNS: readonly TableColumn[] = [
  { key: WeekColumn.MONTH, label: SchoolWeekText.COLUMN_MONTH },
  { key: WeekColumn.WEEK, label: SchoolWeekText.COLUMN_WEEK },
  { key: WeekColumn.DATES, label: SchoolWeekText.COLUMN_DATES },
  { key: WeekColumn.DAYS, label: SchoolWeekText.COLUMN_DAYS, align: TableAlignment.RIGHT },
  { key: WeekColumn.CLOSES, label: SchoolWeekText.COLUMN_CLOSES },
  { key: WeekColumn.STATUS, label: SchoolWeekText.COLUMN_STATUS },
  { key: WeekColumn.ACTIONS, label: "", accessibleLabel: SchoolWeekText.COLUMN_ACTIONS, width: "3rem" },
];

export const CLOSING_LABEL: Record<IepCalendarWeek["closing"][number], SchoolWeekText> = {
  MONTH: SchoolWeekText.CLOSES_MONTH,
  MID_SEMESTER: SchoolWeekText.CLOSES_MID_SEMESTER,
  SEMESTER: SchoolWeekText.CLOSES_SEMESTER,
};

// "Week 2", "Week 2, November 2026", "9 Nov to 15 Nov".
export const weekNumberLabel = (week: Pick<IepCalendarWeek, "week_number">) => `Week ${week.week_number}`;
export const weekMonthLabel = (week: Pick<IepCalendarWeek, "month">) => monthYearLabel(`${week.month}-01`);
// "1 to 7 Jul" inside one month, "28 Dec to 3 Jan" across two.
export const weekDatesLabel = (week: Pick<IepCalendarWeek, "start_date" | "end_date">) =>
  week.start_date.slice(0, 7) === week.end_date.slice(0, 7)
    ? `${Number(week.start_date.slice(8, 10))} to ${shortDateLabel(week.end_date)}`
    : `${shortDateLabel(week.start_date)} to ${shortDateLabel(week.end_date)}`;

// The month is named on the first week of it in the list, and left empty under it, so the months read as groups.
export const weekMonthCell = (weeks: readonly Pick<IepCalendarWeek, "month">[], index: number) =>
  weeks[index - 1]?.month === weeks[index]!.month ? "" : monthNameLabel(`${weeks[index]!.month}-01`);

// A week that is over is greyed in the list.
export const isPastWeek = (week: Pick<IepCalendarWeek, "end_date">, today: string) => week.end_date < today;

// At the end of the bar: "24 weeks · 4 close a period".
export function weekSummary(weeks: readonly Pick<IepCalendarWeek, "closing">[]): string {
  const closing = weeks.filter((week) => week.closing.length > 0).length;
  return `${weeks.length} ${weeks.length === 1 ? SchoolWeekText.WEEK_ONE : SchoolWeekText.WEEK_MANY} · ${closing} ${closing === 1 ? SchoolWeekText.CLOSE_ONE : SchoolWeekText.CLOSE_MANY}`;
}

// What the plain cells say; the periods a week closes, and its state, have their own markup.
export function weekCell(week: IepCalendarWeek, key: string): string {
  switch (key) {
    case WeekColumn.WEEK:
      return weekNumberLabel(week);
    case WeekColumn.DATES:
      return weekDatesLabel(week);
    case WeekColumn.DAYS:
      return String(week.days);
    default:
      return "";
  }
}

// A week that has started, or holds submitted work, keeps its dates.
export const weekIsFixed = (week: Pick<IepCalendarWeek, "locked" | "started">) => week.locked || week.started;

// A week is moved by its first and its last day.
export type WeekForm = { id: string; title: string; start: string; end: string };

export const toWeekForm = (week: IepCalendarWeek): WeekForm => ({ id: week.id, title: `${weekNumberLabel(week)}, ${weekMonthLabel(week)}`, start: week.start_date, end: week.end_date });

export type WeekFormErrors = { dates?: SchoolWeekText };

// The same rules as the server, which keeps the last word: in order, inside the semester.
export function weekFormErrors(form: Pick<WeekForm, "start" | "end">, semester: { start_date: string; end_date: string } | null, today = ""): WeekFormErrors {
  if (form.start === "" || form.end === "") return { dates: SchoolWeekText.ERROR_DATES };
  if (today !== "" && form.start <= today) return { dates: SchoolWeekText.ERROR_PAST };
  if (form.end < form.start) return { dates: SchoolWeekText.ERROR_ORDER };
  if (semester && (form.start < semester.start_date || form.end > semester.end_date)) return { dates: SchoolWeekText.ERROR_OUTSIDE };
  return {};
}

export const hasWeekErrors = (errors: WeekFormErrors) => errors.dates !== undefined;

// The semester a person opens on: the one that holds today, else the first.
export function openingSemester<T extends { id: string; start_date: string; end_date: string }>(semesters: readonly T[], today: string): T | null {
  return semesters.find((semester) => semester.start_date <= today && today <= semester.end_date) ?? semesters[0] ?? null;
}
