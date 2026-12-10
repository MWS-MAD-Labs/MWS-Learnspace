import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { SchoolSummaryText } from "#lib/constants/copy.ts";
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

export type SummaryStat = { label: string; value: string; change?: string };

const percent = (value: number | null) => (value === null ? "-" : `${value}%`);

// The four figures of the summary, each with the line that says what is behind it. There is no earlier period to compare with yet.
export function summaryStats(kpis: SummaryKpis, incompleteClasses: number): SummaryStat[] {
  const scope = [
    `${kpis.classes} ${kpis.classes === 1 ? SchoolSummaryText.CLASS_WORD : SchoolSummaryText.CLASSES_WORD}`,
    kpis.homeroomTeachers === null ? null : `${kpis.homeroomTeachers} ${SchoolSummaryText.HOMEROOM_WORD}`,
    kpis.seTeachers === null ? null : `${kpis.seTeachers} ${SchoolSummaryText.SE_WORD}`,
  ].filter((part): part is string => part !== null);
  return [
    { label: SchoolSummaryText.ATTENDANCE_RATE, value: percent(kpis.rate) },
    {
      label: SchoolSummaryText.RECORDING_COVERAGE,
      value: percent(kpis.coverage),
      change: incompleteClasses === 0 ? undefined : `${incompleteClasses} ${incompleteClasses === 1 ? SchoolSummaryText.CLASS_INCOMPLETE : SchoolSummaryText.CLASSES_INCOMPLETE}`,
    },
    { label: SchoolSummaryText.NOT_RECORDED, value: String(kpis.notRecorded) },
    { label: SchoolSummaryText.STUDENTS, value: String(kpis.students), change: scope.join(" · ") },
  ];
}
