import { AttendanceStatusTone } from "#lib/constants/attendance.ts";
import { AuditSummaryText } from "#lib/constants/copy.ts";
import type { AuditSummary } from "#lib/validation/observation.ts";
import { shortDateLabel } from "./school-date.ts";
import type { BarRow, LegendItem } from "./observation-chart.ts";

export const ATTENDANCE_AUDIT_LEGEND: readonly LegendItem[] = [
  { key: "submitted", label: AuditSummaryText.SUBMITTED, tone: AttendanceStatusTone.SUCCESS },
  { key: "corrected", label: AuditSummaryText.CORRECTED, tone: AttendanceStatusTone.WARNING },
];

export const OBSERVATION_AUDIT_LEGEND: readonly LegendItem[] = [
  { key: "assigned", label: AuditSummaryText.ASSIGNED, tone: AttendanceStatusTone.INFO },
  { key: "draft_saved", label: AuditSummaryText.DRAFT_SAVED, tone: AttendanceStatusTone.WARNING },
  { key: "completed", label: AuditSummaryText.COMPLETED, tone: AttendanceStatusTone.SUCCESS },
  { key: "cancelled", label: AuditSummaryText.CANCELLED, tone: AttendanceStatusTone.PRIMARY },
  { key: "viewed", label: AuditSummaryText.VIEWED, tone: AttendanceStatusTone.DANGER },
];

const rows = (weeks: readonly Record<string, string | number>[], legend: readonly LegendItem[]): BarRow[] =>
  weeks.map((week) => ({
    key: String(week.week_start),
    label: shortDateLabel(String(week.week_start)),
    segments: legend.map((item) => ({ ...item, value: Number(week[item.key] ?? 0) })),
  }));

export const attendanceAuditRows = (data: AuditSummary) => rows(data.attendance, ATTENDANCE_AUDIT_LEGEND);
export const observationAuditRows = (data: AuditSummary) => rows(data.observations, OBSERVATION_AUDIT_LEGEND);

export type ActivityRow = { label: string; value: number; share: number; lead: boolean };

// The latest week in a few counts, largest first, each bar against the largest. The largest carries the accent.
export function weekActivity(data: AuditSummary): { weekStart: string | null; rows: ActivityRow[] } {
  const attendance = data.attendance.at(-1);
  const observations = data.observations.at(-1);
  const weekStart = attendance?.week_start ?? observations?.week_start ?? null;
  const counts = [
    { label: AuditSummaryText.ATTENDANCE_SUBMITTED, value: attendance?.submitted ?? 0 },
    { label: AuditSummaryText.OBSERVATIONS_VIEWED, value: observations?.viewed ?? 0 },
    { label: AuditSummaryText.OBSERVATIONS_ASSIGNED, value: observations?.assigned ?? 0 },
    { label: AuditSummaryText.ATTENDANCE_CORRECTED, value: attendance?.corrected ?? 0 },
  ].sort((left, right) => right.value - left.value);
  const top = counts[0]?.value ?? 0;
  return { weekStart, rows: counts.map((count, index) => ({ ...count, share: top === 0 ? 0 : (count.value / top) * 100, lead: index === 0 && top > 0 })) };
}
