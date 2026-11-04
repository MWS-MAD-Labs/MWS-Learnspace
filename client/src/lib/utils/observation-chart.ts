import { AttendanceStatusTone } from "#lib/constants/attendance.ts";
import { ObservationChartText, ObservationSummaryText } from "#lib/constants/copy.ts";
import { ObservationStatus } from "#lib/constants/observation.ts";
import type { ObservationSummary } from "#lib/validation/observation.ts";
import { shortDateLabel } from "./school-date.ts";

export type BarSegment = { key: string; label: string; value: number; tone: AttendanceStatusTone };
export type BarRow = { key: string; label: string; segments: BarSegment[] };
export type LegendItem = { key: string; label: string; tone: AttendanceStatusTone };
export type CountPoint = { key: string; label: string; value: number };

export const rowTotal = (row: BarRow) => row.segments.reduce((sum, segment) => sum + segment.value, 0);

// One bar for the whole unit: every observation, split by where it stands.
export const STATUS_LEGEND: readonly LegendItem[] = [
  { key: ObservationStatus.PENDING, label: ObservationSummaryText.WAITING, tone: AttendanceStatusTone.INFO },
  { key: ObservationStatus.IN_PROGRESS, label: ObservationSummaryText.IN_PROGRESS, tone: AttendanceStatusTone.WARNING },
  { key: ObservationStatus.COMPLETED, label: ObservationSummaryText.COMPLETED, tone: AttendanceStatusTone.SUCCESS },
  { key: ObservationStatus.CANCELLED, label: ObservationSummaryText.CANCELLED, tone: AttendanceStatusTone.PRIMARY },
];

export function statusRow(data: ObservationSummary): BarRow {
  return {
    key: "all",
    label: ObservationChartText.ALL,
    segments: STATUS_LEGEND.map((item) => ({ ...item, value: data.by_status[item.key as ObservationStatus] })),
  };
}

// Late ones are part of the open ones, so a teacher's bar shows open on time, late, and done: nothing counted twice.
export const WORKLOAD_LEGEND: readonly LegendItem[] = [
  { key: "open", label: ObservationChartText.OPEN_ON_TIME, tone: AttendanceStatusTone.INFO },
  { key: "overdue", label: ObservationSummaryText.OVERDUE, tone: AttendanceStatusTone.DANGER },
  { key: "completed", label: ObservationSummaryText.COMPLETED, tone: AttendanceStatusTone.SUCCESS },
];

export function workloadRows(teachers: ObservationSummary["teachers"]): BarRow[] {
  return teachers.map((teacher) => {
    const values: Record<string, number> = {
      open: Math.max(teacher.pending + teacher.in_progress - teacher.overdue, 0),
      overdue: teacher.overdue,
      completed: teacher.completed,
    };
    return { key: teacher.person_id, label: teacher.name, segments: WORKLOAD_LEGEND.map((item) => ({ ...item, value: values[item.key]! })) };
  });
}

export const weekPoints = (weeks: ObservationSummary["completed_per_week"]): CountPoint[] =>
  weeks.map((week) => ({ key: week.week_start, label: shortDateLabel(week.week_start), value: week.completed }));

// What a screen reader hears instead of the picture; the table below has every number.
export function stackedSummary(title: string, rows: readonly BarRow[]): string {
  const total = rows.reduce((sum, row) => sum + rowTotal(row), 0);
  if (total === 0) return `${title}. ${ObservationChartText.NO_DATA}`;
  const parts = rows.map((row) => `${row.label || title}: ${row.segments.filter((segment) => segment.value > 0).map((segment) => `${segment.label} ${segment.value}`).join(", ")}`);
  return `${title}. ${parts.join(". ")}.`;
}

export function countSummary(title: string, points: readonly CountPoint[]): string {
  const total = points.reduce((sum, point) => sum + point.value, 0);
  if (total === 0) return `${title}. ${ObservationChartText.NO_DATA}`;
  const busiest = points.reduce((best, point) => (point.value > best.value ? point : best));
  return `${title}, ${points[0]!.label} to ${points.at(-1)!.label}. ${total} ${ObservationChartText.IN_TOTAL}, ${ObservationChartText.BUSIEST} ${busiest.value} ${ObservationChartText.WEEK_OF} ${busiest.label}.`;
}
