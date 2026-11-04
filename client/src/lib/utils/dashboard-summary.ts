import { AttendanceStatus } from "#lib/constants/attendance.ts";
import type { AttendanceOverview } from "#lib/validation/attendance.ts";
import type { DailyComposition, DailyRate } from "./recap-chart.ts";

type Day = AttendanceOverview["daily"][number];

const ONE_DECIMAL = 10;
const PERCENT = 100;

const recordedOf = (day: Day) => Object.values(AttendanceStatus).reduce((sum, status) => sum + day.totals[status], 0);

// The rate line of the school: the server's rate per school day, and how many students it rests on.
export const dailyRatePoints = (days: readonly Day[]): DailyRate[] =>
  days.map((day) => ({ date: day.date, rate: day.attendance_rate, recorded: recordedOf(day) }));

export const dailyCompositionPoints = (days: readonly Day[]): DailyComposition[] =>
  days.map((day) => ({
    date: day.date,
    counts: Object.fromEntries(Object.values(AttendanceStatus).map((status) => [status, day.totals[status]])) as Record<AttendanceStatus, number>,
  }));

export type SummaryKpis = {
  rate: number | null;
  coverage: number | null;
  students: number;
  notRecorded: number;
  classes: number;
  homeroomTeachers: number | null;
  seTeachers: number | null;
};

// The four numbers above the charts, from the summary the server worked out for the same period.
export function summaryKpis(summary: AttendanceOverview["summary"], scope: AttendanceOverview["scope"]): SummaryKpis {
  const recorded = Object.values(AttendanceStatus).reduce((sum, status) => sum + summary.totals[status], 0);
  const expected = recorded + summary.totals.NOT_RECORDED;
  return {
    rate: summary.attendance_rate,
    coverage: expected === 0 ? null : Math.round((recorded / expected) * PERCENT * ONE_DECIMAL) / ONE_DECIMAL,
    students: summary.student_count,
    notRecorded: summary.totals.NOT_RECORDED,
    classes: scope.classes,
    homeroomTeachers: scope.homeroom_teachers,
    seTeachers: scope.se_teachers,
  };
}
