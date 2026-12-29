import { AttendanceStatusTone } from "#lib/constants/attendance.ts";
import { IepOverviewReasonLabel, IepOverviewText } from "#lib/constants/copy.ts";
import { IepOverviewReason, IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import type { BarRow, CountPoint, LegendItem } from "#lib/utils/observation-chart.ts";
import type { IepOverview } from "#lib/validation/iep.ts";
import { REPORT_STATUS_LABEL, REPORT_TYPE_LABEL, reportPeriodLabel as periodLabel } from "./iep-report.ts";

export const OVERVIEW_REASON_LABEL: Record<IepOverviewReason, IepOverviewReasonLabel> = {
  [IepOverviewReason.OVERDUE_WEEKS]: IepOverviewReasonLabel.OVERDUE_WEEKS,
  [IepOverviewReason.PLAN_NOT_READY]: IepOverviewReasonLabel.PLAN_NOT_READY,
  [IepOverviewReason.REPORT_WAITING]: IepOverviewReasonLabel.REPORT_WAITING,
};

// The scores given in all, to tell a chart with nothing in it.
export const scoreTotal = (data: IepOverview) => data.distribution.reduce((sum, row) => sum + row.count, 0);

// The period of the overview, as a line under its title.
export const overviewPeriod = (data: IepOverview) => periodLabel(data.period.start, data.period.end);

// Nothing to show when the teacher has no student with a plan in the period.
export const overviewIsEmpty = (data: IepOverview) => data.students === 0;

export const overviewTiles = (data: IepOverview) => [
  { label: IepOverviewText.STUDENTS, value: String(data.students) },
  { label: IepOverviewText.ACTIVE_GOALS, value: String(data.goals.active) },
  { label: IepOverviewText.ACHIEVED_GOALS, value: String(data.goals.achieved) },
  { label: IepOverviewText.WEEKS_WRITTEN, value: data.weeks.expected === 0 ? "-" : `${data.weeks.submitted}/${data.weeks.expected} (${Math.round((data.weeks.submitted / data.weeks.expected) * 100)}%)` },
];

// Draft plans belong in the Students list. The Overview queue only contains work that needs an action now.
export const workQueueRows = (data: IepOverview) => data.attention
  .map((row) => ({ ...row, reasons: row.reasons.filter((reason) => reason !== IepOverviewReason.PLAN_NOT_READY) }))
  .filter((row) => row.reasons.length > 0);

// One column for each score, its height how many times it was given.
export const scorePoints = (data: IepOverview): CountPoint[] => data.distribution.map((row) => ({ key: String(row.score), label: String(row.score), value: row.count }));

const REPORT_STATUS_TONE: Record<IepReportStatus, AttendanceStatusTone> = {
  [IepReportStatus.GENERATED]: AttendanceStatusTone.PRIMARY,
  [IepReportStatus.EDITOR_REVIEW]: AttendanceStatusTone.INFO,
  [IepReportStatus.REVISION_REQUESTED]: AttendanceStatusTone.WARNING,
  [IepReportStatus.APPROVED]: AttendanceStatusTone.SUCCESS,
};

export const REPORT_STATUS_LEGEND: readonly LegendItem[] = Object.values(IepReportStatus).map((status) => ({ key: status, label: REPORT_STATUS_LABEL[status], tone: REPORT_STATUS_TONE[status] }));

// A bar for each kind of report, split by where its reports stand; kinds with no report are left out.
export function reportRows(data: IepOverview): BarRow[] {
  return Object.values(IepReportType)
    .map((type) => ({
      key: type,
      label: REPORT_TYPE_LABEL[type],
      segments: REPORT_STATUS_LEGEND.map((item) => ({ ...item, value: data.reports.filter((row) => row.report_type === type && row.status === item.key).reduce((sum, row) => sum + row.count, 0) })),
    }))
    .filter((row) => row.segments.some((segment) => segment.value > 0));
}
