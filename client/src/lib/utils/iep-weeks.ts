import { SchoolWeekText } from "#lib/constants/copy.ts";
import type { TableColumn } from "#lib/constants/ui.ts";
import type { IepCalendarWeek } from "#lib/validation/iep.ts";
import { monthYearLabel, shortDateLabel } from "./school-date.ts";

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
  { key: WeekColumn.DAYS, label: SchoolWeekText.COLUMN_DAYS },
  { key: WeekColumn.CLOSES, label: SchoolWeekText.COLUMN_CLOSES },
  { key: WeekColumn.STATUS, label: SchoolWeekText.COLUMN_STATUS },
  { key: WeekColumn.ACTIONS, label: SchoolWeekText.COLUMN_ACTIONS },
];

export const CLOSING_LABEL: Record<IepCalendarWeek["closing"][number], SchoolWeekText> = {
  MONTH: SchoolWeekText.CLOSES_MONTH,
  MID_SEMESTER: SchoolWeekText.CLOSES_MID_SEMESTER,
  SEMESTER: SchoolWeekText.CLOSES_SEMESTER,
};

// "Week 2", "Week 2, November 2026", "9 Nov to 15 Nov".
export const weekNumberLabel = (week: Pick<IepCalendarWeek, "week_number">) => `Week ${week.week_number}`;
export const weekMonthLabel = (week: Pick<IepCalendarWeek, "month">) => monthYearLabel(`${week.month}-01`);
export const weekDatesLabel = (week: Pick<IepCalendarWeek, "start_date" | "end_date">) => `${shortDateLabel(week.start_date)} to ${shortDateLabel(week.end_date)}`;

// What the plain cells say; the periods a week closes, and its state, have their own markup.
export function weekCell(week: IepCalendarWeek, key: string): string {
  switch (key) {
    case WeekColumn.MONTH:
      return weekMonthLabel(week);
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
