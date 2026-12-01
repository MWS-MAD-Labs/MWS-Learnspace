import { ATTENDANCE_STATUS_LABEL, AttendanceStatus } from "#lib/constants/attendance.ts";
import { ChartText } from "#lib/constants/copy.ts";
import type { AttendanceRecap } from "#lib/validation/attendance.ts";
import { shortDayLabel } from "./school-date.ts";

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
