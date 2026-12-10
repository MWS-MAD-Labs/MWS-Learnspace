import { ATTENDANCE_STATUS_LABEL, AttendanceStatus } from "#lib/constants/attendance.ts";
import { ChartText } from "#lib/constants/copy.ts";
import type { AttendanceRecap } from "#lib/validation/attendance.ts";
import { shortDateLabel, shortDayLabel } from "./school-date.ts";

const PERCENT = 100;
const ONE_DECIMAL = 10;
const ATTENDING: readonly AttendanceStatus[] = [AttendanceStatus.PRESENT, AttendanceStatus.LATE];

// Bottom to top. The order that keeps the muted status colors furthest apart for neighbours
// (checked with the dataviz validator), so no two similar colors touch.
export const STACK_ORDER: readonly AttendanceStatus[] = [
  AttendanceStatus.PRESENT,
  AttendanceStatus.UNEXCUSED_ABSENCE,
  AttendanceStatus.LATE,
  AttendanceStatus.EXCUSED_ABSENCE,
  AttendanceStatus.SICK,
];

export type DailyRate = { date: string; rate: number | null; recorded: number };

// Present and late over the students recorded that day. A day nobody was recorded has no rate.
export function dailyRates(recap: AttendanceRecap): DailyRate[] {
  return recap.school_days.map((date, index) => {
    const statuses = recap.students.map((row) => row.days[index] ?? null).filter((status): status is AttendanceStatus => status !== null);
    const attending = statuses.filter((status) => ATTENDING.includes(status)).length;
    const rate = statuses.length === 0 ? null : Math.round((attending / statuses.length) * PERCENT * ONE_DECIMAL) / ONE_DECIMAL;
    return { date, rate, recorded: statuses.length };
  });
}

export type DailyComposition = { date: string; counts: Record<AttendanceStatus, number> };

export function dailyComposition(recap: AttendanceRecap): DailyComposition[] {
  return recap.school_days.map((date, index) => {
    const counts = Object.fromEntries(Object.values(AttendanceStatus).map((status) => [status, 0])) as Record<AttendanceStatus, number>;
    for (const row of recap.students) {
      const status = row.days[index];
      if (status) counts[status] += 1;
    }
    return { date, counts };
  });
}

// Clean tick values from 0 up to a little over max, at most about four of them.
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough) ?? power * 10;
  const ticks: number[] = [];
  for (let value = 0; value < max + step; value += step) ticks.push(value);
  return ticks;
}

// Labels along the bottom: every day when there are few, otherwise about five spread across.
export function labelledIndexes(count: number, wanted = 5): Set<number> {
  if (count <= wanted + 2) return new Set(Array.from({ length: count }, (_, index) => index));
  const step = (count - 1) / (wanted - 1);
  return new Set(Array.from({ length: wanted }, (_, index) => Math.round(index * step)));
}

// What a screen reader hears instead of the picture; the table below has every value.
export function trendSummary(points: readonly DailyRate[], title: string = ChartText.TREND_TITLE): string {
  const rated = points.filter((point): point is DailyRate & { rate: number } => point.rate !== null);
  if (rated.length === 0) return ChartText.NO_DATA;
  const low = rated.reduce((best, point) => (point.rate < best.rate ? point : best));
  const high = rated.reduce((best, point) => (point.rate > best.rate ? point : best));
  return `${title}, ${points[0]!.date} to ${points.at(-1)!.date}. ${ChartText.LOWEST} ${low.rate}% on ${shortDayLabel(low.date)}, ${ChartText.HIGHEST} ${high.rate}% on ${shortDayLabel(high.date)}.`;
}

export function compositionSummary(days: readonly DailyComposition[]): string {
  const totals = STACK_ORDER.map((status) => ({ status, count: days.reduce((sum, day) => sum + day.counts[status], 0) }));
  const text = totals.map(({ status, count }) => `${ATTENDANCE_STATUS_LABEL[status]} ${count}`).join(", ");
  return `${ChartText.COMPOSITION_TITLE}, ${days[0]?.date ?? ""} to ${days.at(-1)?.date ?? ""}. ${text}.`;
}

// The class over the period in a few numbers: the mean of the rates of its students, and how many days of each kind there were in all.
export function recapSummary(recap: AttendanceRecap): { rate: number | null; present: number; late: number; sick: number; excused: number; unexcused: number } {
  const rates = recap.students.map((row) => row.attendance_rate).filter((rate): rate is number => rate !== null);
  const sum = (status: AttendanceStatus) => recap.students.reduce((total, row) => total + row.totals[status], 0);
  return {
    rate: rates.length === 0 ? null : Math.round(rates.reduce((total, rate) => total + rate, 0) / rates.length),
    present: sum(AttendanceStatus.PRESENT),
    late: sum(AttendanceStatus.LATE),
    sick: sum(AttendanceStatus.SICK),
    excused: sum(AttendanceStatus.EXCUSED_ABSENCE),
    unexcused: sum(AttendanceStatus.UNEXCUSED_ABSENCE),
  };
}

// The rate axis starts a little under the lowest day, so a school that is always near 95% still shows its ups and downs.
export function rateAxis(points: readonly DailyRate[]): { low: number; ticks: number[] } {
  const rated = points.map((point) => point.rate).filter((rate): rate is number => rate !== null);
  if (rated.length === 0) return { low: 0, ticks: [0, 50, PERCENT] };
  const low = Math.max(0, Math.min(94, Math.floor((Math.min(...rated) - 2) / 2) * 2));
  return { low, ticks: [low, Math.round((low + PERCENT) / 2), PERCENT] };
}

export type BreakdownRow = { key: string; label: string; shares: Record<AttendanceStatus, number>; rate: number | null };

const DAY_MS = 86_400_000;
const mondayOf = (isoDate: string) => {
  const day = new Date(`${isoDate}T00:00:00Z`);
  const back = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - back * DAY_MS).toISOString().slice(0, 10);
};

const row = (key: string, label: string, counts: Record<AttendanceStatus, number>): BreakdownRow => {
  const recorded = Object.values(AttendanceStatus).reduce((sum, status) => sum + counts[status], 0);
  const attending = ATTENDING.reduce((sum, status) => sum + counts[status], 0);
  const shares = Object.fromEntries(Object.values(AttendanceStatus).map((status) => [status, recorded === 0 ? 0 : (counts[status] / recorded) * PERCENT])) as Record<AttendanceStatus, number>;
  return { key, label, shares, rate: recorded === 0 ? null : Math.round((attending / recorded) * PERCENT * ONE_DECIMAL) / ONE_DECIMAL };
};

// One row per school day, each bar the share of every status. A day keeps the rate the line shows; a long period is read per week instead, so the list stays short.
export function breakdownRows(days: readonly DailyComposition[], rates: readonly DailyRate[] = [], maxDays = 10): BreakdownRow[] {
  if (days.length <= maxDays) {
    const rateOf = new Map(rates.map((point) => [point.date, point.rate]));
    return days.map((day) => {
      const computed = row(day.date, shortDayLabel(day.date), day.counts);
      return rateOf.has(day.date) ? { ...computed, rate: rateOf.get(day.date) ?? null } : computed;
    });
  }
  const weeks = new Map<string, Record<AttendanceStatus, number>>();
  for (const day of days) {
    const monday = mondayOf(day.date);
    const counts = weeks.get(monday) ?? (Object.fromEntries(Object.values(AttendanceStatus).map((status) => [status, 0])) as Record<AttendanceStatus, number>);
    for (const status of Object.values(AttendanceStatus)) counts[status] += day.counts[status];
    weeks.set(monday, counts);
  }
  return [...weeks].map(([monday, counts]) => row(monday, `${ChartText.WEEK_OF} ${shortDateLabel(monday)}`, counts));
}

// The mean of the rates of the students of a recap, to one decimal; null when no student has a school day in it.
export function meanRate(recap: AttendanceRecap): number | null {
  const rates = recap.students.map((row) => row.attendance_rate).filter((rate): rate is number => rate !== null);
  return rates.length === 0 ? null : Math.round((rates.reduce((total, rate) => total + rate, 0) / rates.length) * ONE_DECIMAL) / ONE_DECIMAL;
}

// The attendance card of a class Overview: the month so far, its mean rate against the month before, and the unexcused days.
export type AttendanceCard = { rate: number | null; change: number | null; unexcused: number; students: number };

export function attendanceCard(current: AttendanceRecap, previous: AttendanceRecap | null): AttendanceCard {
  const rate = meanRate(current);
  const before = previous ? meanRate(previous) : null;
  return {
    rate,
    change: rate === null || before === null ? null : Math.round((rate - before) * ONE_DECIMAL) / ONE_DECIMAL,
    unexcused: current.students.reduce((total, row) => total + row.totals[AttendanceStatus.UNEXCUSED_ABSENCE], 0),
    students: current.students.length,
  };
}

// "+0.8 pts vs November", "-1.2 pts vs November", "No change vs November".
export function rateChangeText(change: number, month: string): string {
  const sign = change > 0 ? "+" : change < 0 ? "-" : "";
  return change === 0 ? `${ChartText.NO_CHANGE} ${ChartText.VERSUS} ${month}` : `${sign}${Math.abs(change).toFixed(1)} ${ChartText.POINTS} ${ChartText.VERSUS} ${month}`;
}
