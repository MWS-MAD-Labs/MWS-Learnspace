import { ClockText, WeekdayName } from "#lib/constants/copy.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { Weekday } from "#lib/constants/school-hour.ts";
import type { SchoolHour } from "#lib/validation/school-hour.ts";
import { weekdayName } from "./school-date.ts";

const MINUTES_PER_HOUR = 60;
const SECONDS_PER_MINUTE = 60;

// The school's wall clock at one moment: its date, weekday (null on a weekend), and time of day.
export type SchoolMoment = { date: string; weekday: Weekday | null; minutes: number; seconds: number };

const WEEKDAY_OF: Partial<Record<WeekdayName, Weekday>> = {
  [WeekdayName.MONDAY]: Weekday.MONDAY,
  [WeekdayName.TUESDAY]: Weekday.TUESDAY,
  [WeekdayName.WEDNESDAY]: Weekday.WEDNESDAY,
  [WeekdayName.THURSDAY]: Weekday.THURSDAY,
  [WeekdayName.FRIDAY]: Weekday.FRIDAY,
};

export function schoolMoment(now: Date): SchoolMoment {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SCHOOL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)!.value;
  const date = `${part("year")}-${part("month")}-${part("day")}`;
  return { date, weekday: WEEKDAY_OF[weekdayName(date)] ?? null, minutes: Number(part("hour")) * MINUTES_PER_HOUR + Number(part("minute")), seconds: Number(part("second")) };
}

export const minutesOf = (time: string) => Number(time.slice(0, 2)) * MINUTES_PER_HOUR + Number(time.slice(3, 5));

// The schedule of one unit on one day. A schedule with dates that holds the day replaces the regular one.
export function scheduleFor(entries: readonly SchoolHour[], unitId: string, date: string, weekday: Weekday | null): SchoolHour | null {
  if (weekday === null) return null;
  const today = entries.filter((entry) => entry.unit.id === unitId && entry.days.includes(weekday));
  const dated = today.filter((entry) => entry.start_date !== null && entry.end_date !== null && entry.start_date <= date && date <= entry.end_date);
  return dated.sort((left, right) => right.start_date!.localeCompare(left.start_date!))[0] ?? today.find((entry) => entry.start_date === null) ?? null;
}

export enum UnitState {
  BEFORE = "before",
  IN_SESSION = "in-session",
  DISMISSED = "dismissed",
  NO_SCHOOL = "no-school",
}

export enum NoSchoolReason {
  WEEKEND = "weekend",
  HOLIDAY = "holiday",
  NO_HOURS = "no-hours",
}

export type UnitClock = {
  unit: { id: string; name: string };
  state: UnitState;
  entry: SchoolHour | null;
  // Minutes until the next start or dismissal, rounded up; null when nothing is left today.
  remaining: number | null;
  reason: NoSchoolReason | null;
  holidayName: string | null;
};

const secondsOf = (moment: SchoolMoment) => moment.minutes * SECONDS_PER_MINUTE + moment.seconds;
const minutesUntil = (target: number, moment: SchoolMoment) => Math.ceil((target * SECONDS_PER_MINUTE - secondsOf(moment)) / SECONDS_PER_MINUTE);

function clockOf(unit: UnitClock["unit"], entries: readonly SchoolHour[], moment: SchoolMoment, holidayName: string | null): UnitClock {
  const noSchool = (reason: NoSchoolReason, entry: SchoolHour | null = null): UnitClock => ({
    unit,
    state: UnitState.NO_SCHOOL,
    entry,
    remaining: null,
    reason,
    holidayName: reason === NoSchoolReason.HOLIDAY ? holidayName : null,
  });
  if (moment.weekday === null) return noSchool(NoSchoolReason.WEEKEND);
  if (holidayName !== null) return noSchool(NoSchoolReason.HOLIDAY);
  const entry = scheduleFor(entries, unit.id, moment.date, moment.weekday);
  if (!entry) return noSchool(NoSchoolReason.NO_HOURS);

  const start = minutesOf(entry.start_time);
  const end = minutesOf(entry.end_time);
  if (secondsOf(moment) < start * SECONDS_PER_MINUTE) return { unit, state: UnitState.BEFORE, entry, remaining: minutesUntil(start, moment), reason: null, holidayName: null };
  // The dismissal minute itself is already over.
  if (secondsOf(moment) < end * SECONDS_PER_MINUTE) return { unit, state: UnitState.IN_SESSION, entry, remaining: minutesUntil(end, moment), reason: null, holidayName: null };
  return { unit, state: UnitState.DISMISSED, entry, remaining: null, reason: null, holidayName: null };
}

// What is happening in every unit that has school hours, the unit with the next start or dismissal first.
export function unitClocks(entries: readonly SchoolHour[], now: Date, holidayName: (date: string) => string | null): UnitClock[] {
  const moment = schoolMoment(now);
  const units = new Map(entries.map((entry) => [entry.unit.id, entry.unit]));
  const holiday = holidayName(moment.date);
  return [...units.values()]
    .map((unit) => clockOf(unit, entries, moment, holiday))
    .sort((left, right) => (left.remaining ?? Infinity) - (right.remaining ?? Infinity) || left.unit.name.localeCompare(right.unit.name, undefined, { numeric: true }));
}

// "45 min", "1 h 20 min", "2 h".
export function formatRemaining(minutes: number): string {
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;
  if (hours === 0) return `${rest} ${ClockText.MINUTES}`;
  return rest === 0 ? `${hours} ${ClockText.HOURS}` : `${hours} ${ClockText.HOURS} ${rest} ${ClockText.MINUTES}`;
}

// One short sentence for a unit: what comes next, or why nothing does.
export function clockLine(clock: UnitClock): string {
  switch (clock.state) {
    case UnitState.BEFORE:
      return `${ClockText.STARTS} ${clock.entry!.start_time}, ${ClockText.IN} ${formatRemaining(clock.remaining!)}`;
    case UnitState.IN_SESSION:
      return `${ClockText.DISMISSAL} ${clock.entry!.end_time}, ${ClockText.IN} ${formatRemaining(clock.remaining!)}`;
    case UnitState.DISMISSED:
      return `${ClockText.DISMISSED} ${clock.entry!.end_time}`;
    default:
      if (clock.reason === NoSchoolReason.WEEKEND) return ClockText.NO_SCHOOL_WEEKEND;
      if (clock.reason === NoSchoolReason.HOLIDAY) return `${ClockText.NO_SCHOOL_HOLIDAY} ${clock.holidayName}`;
      return ClockText.NO_HOURS_TODAY;
  }
}

// ---- What the clock says

const pad = (value: number) => String(value).padStart(2, "0");

// "07:42", the school's time.
export const clockTime = (now: Date) => {
  const { minutes } = schoolMoment(now);
  return `${pad(Math.floor(minutes / MINUTES_PER_HOUR))}:${pad(minutes % MINUTES_PER_HOUR)}`;
};

// "Wed, 4 Nov 2026", the school's date, short enough for one line.
export function clockDate(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: SCHOOL_TIME_ZONE, weekday: "short", day: "numeric", month: "short", year: "numeric" }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)!.value;
  return `${part("weekday")}, ${part("day")} ${part("month")} ${part("year")}`;
}

// "Wednesday, 9 December 2026 · 08:42", the school's day and time for the header of every page.
export function headerClockLabel(now: Date): string {
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: SCHOOL_TIME_ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  return `${date} · ${clockTime(now)}`;
}

// One short sentence for the unit with the next start or dismissal ("Kindergarten dismissal 12:00, in 1 h"),
// or null when nothing is left today. The clocks are already sorted, the nearest first.
export function clockHeadline(clocks: readonly UnitClock[]): string | null {
  const next = clocks.find((clock) => clock.remaining !== null);
  if (!next) return null;
  const event = next.state === UnitState.BEFORE ? `${ClockText.HEADLINE_STARTS} ${next.entry!.start_time}` : `${ClockText.HEADLINE_DISMISSAL} ${next.entry!.end_time}`;
  return `${next.unit.name} ${event}, ${ClockText.IN} ${formatRemaining(next.remaining!)}`;
}

// Every unit on its own line, for a tooltip and for a screen reader.
export const clockLines = (clocks: readonly UnitClock[]): string[] => clocks.map((clock) => `${clock.unit.name}: ${clockLine(clock)}`);
