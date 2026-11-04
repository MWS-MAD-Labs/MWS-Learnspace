import { AttendanceText, RecapText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import {
  addCalendarMonthsClamped,
  addDays,
  dayMonthWeekdayLabel,
  isWithinCalendarMonths,
  longDateLabel,
  maxDate,
  minDate,
  monthRange,
  monthYearLabel,
  shiftMonth,
  shiftSchoolDay,
  shortDateLabel,
  weekRange,
  type DateRange,
  type HolidayCheck,
} from "./school-date.ts";

// Choices that are not tied to a semester.
export enum RecapChoice {
  DAY = "day",
  WEEK = "week",
  MONTH = "month",
  CUSTOM = "custom",
  YEAR = "year",
}

export type RecapOption = { value: string; label: string; range?: DateRange };

const semesterValue = (position: number) => `semester-${position}`;
const midValue = (position: number) => `mid-${position}`;
const afterMidValue = (position: number) => `after-mid-${position}`;

// Everything the period picker offers for the active year. A half only appears when Central sent its date.
export function recapOptions(year: AcademicYear): RecapOption[] {
  const options: RecapOption[] = [
    { value: RecapChoice.DAY, label: RecapText.DAY },
    { value: RecapChoice.WEEK, label: RecapText.WEEK },
    { value: RecapChoice.MONTH, label: RecapText.MONTH },
  ];

  if (year.semesters.length === 0) {
    options.push({ value: RecapChoice.YEAR, label: RecapText.ACADEMIC_YEAR, range: { from: year.start_date, to: year.end_date ?? year.start_date } });
  }
  for (const semester of year.semesters) {
    const { position, start_date: from, end_date: to, half_end_date: half } = semester;
    options.push({ value: semesterValue(position), label: `${RecapText.SEMESTER} ${position}`, range: { from, to } });
    if (half) {
      options.push({ value: midValue(position), label: `${RecapText.MID_SEMESTER} ${position}`, range: { from, to: half } });
      options.push({ value: afterMidValue(position), label: `${RecapText.AFTER_MID_SEMESTER} ${position}`, range: { from: addDays(half, 1), to } });
    }
  }
  options.push({ value: RecapChoice.CUSTOM, label: RecapText.CUSTOM });
  return options;
}

export type RecapBounds = { yearStart: string; today: string };

// Keeps a range inside the year and out of the future. Null when nothing is left, such as a period that has not begun.
export function clampRange(range: DateRange, bounds: RecapBounds): DateRange | null {
  const from = maxDate(range.from, bounds.yearStart);
  const clamped = {
    from,
    to: minDate(minDate(range.to, bounds.today), addCalendarMonthsClamped(from, LIMITS.RECAP_MONTHS_MAX)),
  };
  return clamped.from > clamped.to ? null : clamped;
}

// Week and month follow a day picked by the arrows; the other choices have a fixed range.
export function anchoredRange(choice: RecapChoice.DAY | RecapChoice.WEEK | RecapChoice.MONTH, anchor: string): DateRange {
  if (choice === RecapChoice.DAY) return { from: anchor, to: anchor };
  return choice === RecapChoice.WEEK ? weekRange(anchor) : monthRange(anchor);
}

export function shiftAnchor(choice: RecapChoice.DAY | RecapChoice.WEEK | RecapChoice.MONTH, anchor: string, step: 1 | -1, isHoliday?: HolidayCheck): string {
  const week = 7;
  if (choice === RecapChoice.DAY) return shiftSchoolDay(anchor, step, isHoliday);
  return choice === RecapChoice.WEEK ? addDays(weekRange(anchor).from, step * week) : shiftMonth(anchor, step);
}

// The arrows stop at the first period of the year and at the current one.
export function canShiftAnchor(
  choice: RecapChoice.DAY | RecapChoice.WEEK | RecapChoice.MONTH,
  anchor: string,
  step: 1 | -1,
  bounds: RecapBounds,
  isHoliday?: HolidayCheck,
): boolean {
  const next = anchoredRange(choice, shiftAnchor(choice, anchor, step, isHoliday));
  return step === -1 ? next.to >= bounds.yearStart : next.from <= bounds.today;
}

export type RecapRequest = {
  choice: string;
  anchor: string;
  customFrom: string;
  customTo: string;
  options: readonly RecapOption[];
  bounds: RecapBounds;
};

// The dates to ask the server for, or the reason there is nothing to show yet.
// truncated: the period is longer than the allowed range, so only its first part is asked for.
export type ResolvedPeriod = { range: DateRange; truncated?: true } | { problem: string };

export function resolveRecapPeriod({ choice, anchor, customFrom, customTo, options, bounds }: RecapRequest): ResolvedPeriod {
  if (choice === RecapChoice.CUSTOM) {
    if (!customFrom || !customTo) return { problem: RecapText.PICK_RANGE };
    if (customFrom > customTo) return { problem: RecapText.RANGE_ORDER };
    if (customFrom < bounds.yearStart) return { problem: AttendanceText.BEFORE_YEAR };
    if (customTo > bounds.today) return { problem: AttendanceText.FUTURE_DATE };
    if (!isWithinCalendarMonths(customFrom, customTo, LIMITS.RECAP_MONTHS_MAX)) return { problem: RecapText.RANGE_TOO_LONG };
    return { range: { from: customFrom, to: customTo } };
  }

  const wanted = isAnchored(choice) ? anchoredRange(choice, anchor) : options.find((option) => option.value === choice)?.range;
  const clamped = wanted ? clampRange(wanted, bounds) : null;
  if (!wanted || !clamped) return { problem: RecapText.NOT_STARTED };
  return clamped.to < minDate(wanted.to, bounds.today) ? { range: clamped, truncated: true } : { range: clamped };
}

export const isAnchored = (choice: string): choice is RecapChoice.DAY | RecapChoice.WEEK | RecapChoice.MONTH =>
  choice === RecapChoice.DAY || choice === RecapChoice.WEEK || choice === RecapChoice.MONTH;

// ---- Tabs and labels of the period picker

// The tabs of the picker. Every semester option (a whole semester or one half) lives under one tab.
export enum RecapTab {
  DAY = "day",
  WEEK = "week",
  MONTH = "month",
  SEMESTER = "semester",
  YEAR = "year",
  CUSTOM = "custom",
}

const SEMESTER_PREFIXES = ["semester-", "mid-", "after-mid-"] as const;

export function tabOf(choice: string): RecapTab {
  if (SEMESTER_PREFIXES.some((prefix) => choice.startsWith(prefix))) return RecapTab.SEMESTER;
  return Object.values(RecapTab).includes(choice as RecapTab) ? (choice as RecapTab) : RecapTab.CUSTOM;
}

const TAB_LABEL: Record<RecapTab, string> = {
  [RecapTab.DAY]: RecapText.DAY,
  [RecapTab.WEEK]: RecapText.WEEK,
  [RecapTab.MONTH]: RecapText.MONTH,
  [RecapTab.SEMESTER]: RecapText.SEMESTER,
  [RecapTab.YEAR]: RecapText.ACADEMIC_YEAR,
  [RecapTab.CUSTOM]: RecapText.CUSTOM,
};

// One tab per kind of choice the year offers, in the order of the options.
export function tabsFor(options: readonly RecapOption[]): { value: RecapTab; label: string }[] {
  const tabs: RecapTab[] = [];
  for (const option of options) {
    const tab = tabOf(option.value);
    if (!tabs.includes(tab)) tabs.push(tab);
  }
  return tabs.map((tab) => ({ value: tab, label: TAB_LABEL[tab] }));
}

export const semesterChoices = (options: readonly RecapOption[]) => options.filter((option) => tabOf(option.value) === RecapTab.SEMESTER);

// The choice a tab starts with. A semester tab starts on the semester that holds today, else the first one.
export function choiceForTab(tab: string, options: readonly RecapOption[], today: string): string {
  if (tab !== RecapTab.SEMESTER) return tab;
  const semesters = semesterChoices(options);
  const whole = semesters.filter((option) => option.value.startsWith("semester-"));
  const current = whole.find((option) => option.range && option.range.from <= today && today <= option.range.to);
  return (current ?? whole[0] ?? semesters[0])?.value ?? tab;
}

// A short name for an anchored period: "This Week" beats a pair of dates. The dates stay in periodTitle.
export function relativePeriodLabel(choice: RecapChoice.DAY | RecapChoice.WEEK | RecapChoice.MONTH, anchor: string, today: string): string {
  if (choice === RecapChoice.DAY) {
    if (anchor === today) return RecapText.TODAY;
    return anchor === addDays(today, -1) ? RecapText.YESTERDAY : dayMonthWeekdayLabel(anchor);
  }
  if (choice === RecapChoice.WEEK) {
    const thisWeek = weekRange(today).from;
    const from = weekRange(anchor).from;
    if (from === thisWeek) return RecapText.THIS_WEEK;
    return from === addDays(thisWeek, -7) ? RecapText.LAST_WEEK : `${RecapText.WEEK_OF} ${shortDateLabel(from)}`;
  }
  return monthRange(anchor).from === monthRange(today).from ? RecapText.THIS_MONTH : monthYearLabel(anchor);
}

// The exact dates of a period, for a tooltip.
export const periodTitle = (range: DateRange) =>
  range.from === range.to ? longDateLabel(range.from) : `${longDateLabel(range.from)} ${RecapText.DATE_RANGE_JOIN} ${longDateLabel(range.to)}`;
