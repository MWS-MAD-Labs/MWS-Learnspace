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
