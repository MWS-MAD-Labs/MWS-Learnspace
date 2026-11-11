import { addDays, daysBetween } from "./date";

// A stretch of days, as ISO dates, in which the portal can be opened.
export type PortalPeriod = { opens_on: string; closes_on: string };

export enum PeriodState {
  UPCOMING = "UPCOMING",
  OPEN = "OPEN",
  CLOSED = "CLOSED",
}

export const periodState = (period: PortalPeriod, today: string): PeriodState =>
  today < period.opens_on ? PeriodState.UPCOMING : today > period.closes_on ? PeriodState.CLOSED : PeriodState.OPEN;

export const openPeriodOn = <T extends PortalPeriod>(periods: readonly T[], today: string): T | null => periods.find((period) => periodState(period, today) === PeriodState.OPEN) ?? null;

// The period that opens next, the nearest first.
export const nextPeriodAfter = <T extends PortalPeriod>(periods: readonly T[], today: string): T | null =>
  [...periods].filter((period) => period.opens_on > today).sort((left, right) => left.opens_on.localeCompare(right.opens_on))[0] ?? null;

// Whether two periods share a day.
export const periodsOverlap = (left: PortalPeriod, right: PortalPeriod) => left.opens_on <= right.closes_on && right.opens_on <= left.closes_on;

export const periodDays = (period: PortalPeriod) => daysBetween(period.opens_on, period.closes_on) + 1;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// "26 Oct".
export const shortDate = (isoDate: string) => `${Number(isoDate.slice(8, 10))} ${MONTHS[Number(isoDate.slice(5, 7)) - 1]}`;

// "26 to 30 Oct", or "28 Oct to 2 Nov" when the months differ, or one day when it is one.
export function describePeriod(period: PortalPeriod): string {
  if (period.opens_on === period.closes_on) return shortDate(period.opens_on);
  const sameMonth = period.opens_on.slice(0, 7) === period.closes_on.slice(0, 7);
  return sameMonth ? `${Number(period.opens_on.slice(8, 10))} to ${shortDate(period.closes_on)}` : `${shortDate(period.opens_on)} to ${shortDate(period.closes_on)}`;
}

// Whether a day is the given number of days before another.
export const isDaysBefore = (today: string, target: string, days: number) => today === addDays(target, -days);
