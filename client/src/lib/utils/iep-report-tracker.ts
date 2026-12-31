import { ClassFilterValue } from "#lib/constants/academic.ts";
import { REVIEW_KIND_LABEL, ReviewBlock, ReviewKind } from "#lib/constants/class-narrative.ts";
import { ReportTrackerText, TrackerState } from "#lib/constants/class-report.ts";
import { IepReportType } from "#lib/constants/iep.ts";
import { iepNarrativeRoute, iepPlanIepRoute } from "#lib/constants/routes.ts";
import type { TableColumn } from "#lib/constants/ui.ts";
import { reportHomeRoute } from "#lib/utils/iep.ts";
import { canReviewReports, reportPeriodShort } from "#lib/utils/iep-report.ts";
import { BLOCK_TIP, GAP_TEXT, gapLines, matchesFilters, STATE_COLUMNS, TrackerColumn, type TrackerFilters } from "#lib/utils/report-tracker.ts";
import type { IepReportTracker, IepReportTrackerItem, IepTrackerKind } from "#lib/validation/iep-report-tracker.ts";

// What the address of the tab may name.
export enum IepTrackerParam {
  MONTH = "month",
  KIND = "kind",
  WEEK = "week",
}

export const TRACKER_KIND: Record<IepReportType, IepTrackerKind> = {
  [IepReportType.WEEKLY]: ReviewKind.IEP_WEEKLY,
  [IepReportType.MONTHLY]: ReviewKind.IEP_MONTHLY,
  [IepReportType.MID_SEMESTER]: ReviewKind.IEP_MID_SEMESTER,
  [IepReportType.SEMESTER]: ReviewKind.IEP_SEMESTER,
};
const typeOf = (kind: IepTrackerKind) => Object.values(IepReportType).find((type) => TRACKER_KIND[type] === kind) ?? null;
// Written and reviewed in cards: not the weeks, nor the Plan IEP.
export const isNarrativeKind = (kind: IepTrackerKind) => kind !== ReviewKind.IEP_WEEKLY && kind !== ReviewKind.IEP_PROGRAM;

export const isTrackerKind = (value: string | null): value is IepTrackerKind => value === ReviewKind.IEP_PROGRAM || Object.values(TRACKER_KIND).some((kind) => kind === value);
export const readDay = (value: string | null) => (value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);

// The page a document of a student is written on; `start` is the first day of its period, `id` the document when there is one.
export function documentHref(studentId: string, kind: IepTrackerKind, { id, start }: { id: string | null; start: string }): string {
  const type = typeOf(kind);
  return type ? reportHomeRoute(studentId, { id: id ?? "", report_type: type, period_start: start }) : iepPlanIepRoute(studentId, id ?? undefined);
}

// Where the name of a student leads: a reviewer reads a narrative in its cards, everyone else is on the page it is written on.
export function iepRowHref(item: IepReportTrackerItem, tracker: Pick<IepReportTracker, "kind" | "month" | "week" | "weeks">, permissions: readonly string[]): string {
  if (item.document_id && isNarrativeKind(tracker.kind) && canReviewReports(permissions)) return iepNarrativeRoute(item.document_id);
  return documentHref(item.student.id, tracker.kind, { id: item.document_id, start: tracker.week ?? tracker.weeks[0]?.start ?? `${tracker.month}-01` });
}

// The weeks have no sign-off, and a Plan IEP is not sent to the guardians by the schedule of the reports.
const COLUMN_NOT_OF: Partial<Record<IepTrackerKind, TrackerColumn>> = { [ReviewKind.IEP_WEEKLY]: TrackerColumn.SIGN_OFF, [ReviewKind.IEP_PROGRAM]: TrackerColumn.SENT };
const STATES_NOT_OF: Partial<Record<IepTrackerKind, readonly TrackerState[]>> = { [ReviewKind.IEP_WEEKLY]: [TrackerState.SIGN_OFF], [ReviewKind.IEP_PROGRAM]: [TrackerState.SEND_FAILED, TrackerState.SENT] };
export const statesNotOf = (kind: IepTrackerKind) => STATES_NOT_OF[kind] ?? [];

export enum IepTrackerColumn {
  STUDENT = "student",
  CLASS = "class",
  SE_TEACHER = "se-teacher",
}
export const iepTrackerColumns = (kind: IepTrackerKind): TableColumn[] => [
  { key: IepTrackerColumn.STUDENT, label: ReportTrackerText.STUDENT },
  { key: IepTrackerColumn.CLASS, label: ReportTrackerText.CLASS },
  { key: IepTrackerColumn.SE_TEACHER, label: ReportTrackerText.SE_TEACHER },
  ...STATE_COLUMNS.filter((column) => column.key !== COLUMN_NOT_OF[kind]),
];

export const partsOf = (kind: IepTrackerKind) => (kind === ReviewKind.IEP_PROGRAM ? ReportTrackerText.SECTIONS : ReportTrackerText.CARDS);
export const IEP_BLOCK_TIP: Record<ReviewBlock, string> = { ...BLOCK_TIP, [ReviewBlock.NO_REVIEWER_LEFT]: ReportTrackerText.NO_REVIEWER_LEFT_IEP_TIP };
const IEP_GAP_TEXT: Record<ReviewBlock, string> = { ...GAP_TEXT, [ReviewBlock.NO_REVIEWER_LEFT]: ReportTrackerText.GAP_NO_REVIEWER_LEFT_IEP };
export const iepSetupGaps = (items: readonly IepReportTrackerItem[], kind: IepTrackerKind, permissions: readonly string[]) =>
  gapLines(items.map((item) => ({ unit: item.unit_name ?? ReportTrackerText.NO_UNIT_IEP, block: item.report.review?.blocked, report: REVIEW_KIND_LABEL[kind] })), permissions, IEP_GAP_TEXT);

export const kindOptions = (kinds: readonly IepTrackerKind[]) => kinds.map((kind) => ({ value: kind as string, label: REVIEW_KIND_LABEL[kind] }));
export const weekOptions = (weeks: IepReportTracker["weeks"]) => weeks.map((week) => ({ value: week.start, label: `${ReportTrackerText.WEEK} ${week.week_number} · ${reportPeriodShort(week.start, week.end)}` }));

export const filterIepTracker = (items: readonly IepReportTrackerItem[], filters: TrackerFilters) => items.filter((item) => matchesFilters(item.unit_name, item.report, filters));
export const NO_FILTERS: TrackerFilters = { unit: ClassFilterValue.ALL, status: ClassFilterValue.ALL };
