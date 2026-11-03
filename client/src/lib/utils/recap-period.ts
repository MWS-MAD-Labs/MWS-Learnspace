import { AttendanceText, RecapText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import { addCalendarMonthsClamped, addDays, isWithinCalendarMonths, maxDate, minDate, monthRange, shiftMonth, shiftSchoolDay, weekRange, type DateRange, type HolidayCheck } from "./school-date.ts";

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
