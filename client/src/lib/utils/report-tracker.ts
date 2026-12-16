import { ClassFilterValue } from "#lib/constants/academic.ts";
import { NarrativeKind, NarrativeStatus } from "#lib/constants/class-narrative.ts";
import { ClassesView, ClassReportDeliveryState, ReportTrackerText, TrackerReport, TrackerState } from "#lib/constants/class-report.ts";
import { ClassesViewText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classNarrativeReaderRoute, classRoute, Route } from "#lib/constants/routes.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import { monthLabel, MONTH_NAMES } from "#lib/utils/class-report.ts";
import { fullDateLabel } from "#lib/utils/school-date.ts";
import type { ReportTrackerCell, ReportTrackerItem } from "#lib/validation/class-report.ts";

// The tracker is for those who review the reports, at either stage.
export const canTrackReports = (permissions: readonly string[]) => permissions.includes(Permission.REPORT_MANAGE) || permissions.includes(Permission.REPORT_APPROVE);

const VIEW_OPTIONS = [
  { value: ClassesView.CLASSES, label: ClassesViewText.CLASSES, href: Route.CLASSES },
  { value: ClassesView.REPORTS, label: ClassesViewText.REPORTS, href: Route.CLASSES_REPORTS },
] as const;

// The views of the Classes page a person has; with one, no switch is shown.
export const classesViews = (permissions: readonly string[]) => VIEW_OPTIONS.filter((view) => view.value === ClassesView.CLASSES || canTrackReports(permissions));
export const viewOfPath = (path: string) => (path === Route.CLASSES_REPORTS || path.startsWith(`${Route.CLASSES_REPORTS}/`) ? ClassesView.REPORTS : ClassesView.CLASSES);
export const viewHref = (view: ClassesView) => VIEW_OPTIONS.find((option) => option.value === view)!.href;

export const TRACKER_LABEL: Record<TrackerState, string> = {
  [TrackerState.NOT_STARTED]: "Not Started",
  [TrackerState.WRITING]: "Writing",
  [TrackerState.REVISION]: "Revision",
  [TrackerState.EDITOR_REVIEW]: "Editor Review",
  [TrackerState.APPROVED]: "Approved",
  [TrackerState.SEND_FAILED]: "Send Failed",
  [TrackerState.SENT]: "Sent",
};

export const TRACKER_TONE: Record<TrackerState, BadgeTone> = {
  [TrackerState.NOT_STARTED]: BadgeTone.NEUTRAL,
  [TrackerState.WRITING]: BadgeTone.WARNING,
  [TrackerState.REVISION]: BadgeTone.DANGER,
  [TrackerState.EDITOR_REVIEW]: BadgeTone.INFO,
  [TrackerState.APPROVED]: BadgeTone.ACCENT,
  [TrackerState.SEND_FAILED]: BadgeTone.DANGER,
  [TrackerState.SENT]: BadgeTone.SUCCESS,
};

// One badge for a report: its sending once approved, else where its narrative stands.
export function trackerState(cell: ReportTrackerCell): TrackerState {
  if (cell.delivery_state === ClassReportDeliveryState.SENT) return TrackerState.SENT;
  if (cell.delivery_state === ClassReportDeliveryState.FAILED) return TrackerState.SEND_FAILED;
  if (cell.delivery_state === ClassReportDeliveryState.SCHEDULED || cell.narrative_status === NarrativeStatus.APPROVED) return TrackerState.APPROVED;
  if (cell.narrative_status === NarrativeStatus.EDITOR_REVIEW) return TrackerState.EDITOR_REVIEW;
  if (cell.narrative_status === NarrativeStatus.REVISION_REQUESTED) return TrackerState.REVISION;
  if (cell.narrative_status === NarrativeStatus.DRAFT) return TrackerState.WRITING;
  return TrackerState.NOT_STARTED;
}

const progressText = (cell: ReportTrackerCell) => (cell.progress ? `${cell.progress.done} ${ReportTrackerText.OF} ${cell.progress.total} ${ReportTrackerText.SUBJECTS_DONE}` : null);

// What the badge does not say, for its tooltip: how far it is written, who has it, or when it goes out.
export function trackerTip(cell: ReportTrackerCell): string {
  const state = trackerState(cell);
  const parts: (string | null)[] = [];
  if (state === TrackerState.WRITING) parts.push(progressText(cell) ?? TRACKER_LABEL[state]);
  else if (state === TrackerState.REVISION) parts.push(ReportTrackerText.SENT_BACK_TIP, progressText(cell));
  else if (state === TrackerState.EDITOR_REVIEW) {
    const review = cell.review;
    if (review && review.phases > 1) parts.push(`${ReportTrackerText.PHASE} ${review.phase + 1} ${ReportTrackerText.OF} ${review.phases}`);
    if (review?.waiting_for_me) parts.push(ReportTrackerText.WAITING_FOR_YOU_TIP);
    else parts.push(review && review.reviewers.length > 0 ? `${ReportTrackerText.WAITING_FOR} ${review.reviewers.map((reviewer) => reviewer.name).join(", ")}` : ReportTrackerText.WAITING_FOR_EDITOR);
  } else if (state === TrackerState.APPROVED) parts.push(cell.send_on ? `${ReportTrackerText.SENDS_ON} ${fullDateLabel(cell.send_on)}` : TRACKER_LABEL[state]);
  else if (state === TrackerState.SENT) parts.push(ReportTrackerText.SENT_TIP);
  else if (state === TrackerState.SEND_FAILED) parts.push(ReportTrackerText.SEND_FAILED_TIP);
  else parts.push(ReportTrackerText.NOT_STARTED_TIP);
  return parts.filter((part): part is string => part !== null).join(" · ");
}

export const PICK_COLUMN = "pick";

// The columns: a tick to approve the class with others, the class, its homeroom teachers, the monthly report of the month, and the two of its semester when the month is in one.
export function trackerColumns(month: string, semester: { name: string } | null): TableColumn[] {
  const name = MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? monthLabel(month);
  return [
    { key: PICK_COLUMN, label: ReportTrackerText.SELECT, accessibleLabel: ReportTrackerText.SELECT, width: "2.5rem" },
    { key: "class", label: ReportTrackerText.CLASS, sortable: true },
    { key: "homeroom", label: ReportTrackerText.HOMEROOM },
    { key: TrackerReport.MONTHLY, label: `${ReportTrackerText.MONTHLY} · ${name}` },
    ...(semester
      ? [
          { key: TrackerReport.MID_SEMESTER, label: `${ReportTrackerText.MID} ${semester.name}` },
          { key: TrackerReport.SEMESTER, label: semester.name },
        ]
      : []),
  ];
}

// The narrative of the class for that report, where it is read and reviewed.
export function trackerHref(item: ReportTrackerItem, report: TrackerReport, month: string): string {
  if (report === TrackerReport.MONTHLY) return classNarrativeReaderRoute(item.class.id, { kind: NarrativeKind.MONTHLY, month });
  if (!item.semester) return classRoute(item.class.id);
  return classNarrativeReaderRoute(item.class.id, { kind: report === TrackerReport.MID_SEMESTER ? NarrativeKind.MID_SEMESTER : NarrativeKind.SEMESTER, semester: item.semester.id, month });
}

export const trackerCell = (item: ReportTrackerItem, report: TrackerReport): ReportTrackerCell | null => item.reports[report];

// The four counts above the table, for the monthly report of the month; Waiting for You counts every report that waits for the person.
export function trackerStats(items: readonly ReportTrackerItem[]) {
  const states = items.map((item) => trackerState(item.reports.monthly));
  const count = (...wanted: TrackerState[]) => states.filter((state) => wanted.includes(state)).length;
  const waiting = items.flatMap((item) => [item.reports.monthly, item.reports.mid_semester, item.reports.semester]).filter((cell) => cell?.review?.waiting_for_me).length;
  return [
    { label: ReportTrackerText.SENT, value: String(count(TrackerState.SENT)), change: `${ReportTrackerText.OF} ${items.length} ${ReportTrackerText.CLASSES_THIS_MONTH}` },
    { label: ReportTrackerText.WAITING_FOR_YOU, value: String(waiting), change: `${count(TrackerState.EDITOR_REVIEW)} ${ReportTrackerText.IN_EDITOR_REVIEW}` },
    { label: ReportTrackerText.WRITING, value: String(count(TrackerState.WRITING, TrackerState.REVISION)), change: `${count(TrackerState.REVISION)} ${ReportTrackerText.SENT_BACK}` },
    { label: ReportTrackerText.NOT_STARTED, value: String(count(TrackerState.NOT_STARTED)) },
  ];
}

export type TrackerFilters = { grade: string; unit: string; status: string };

// The classes that match the filters; the status is the one of the monthly report.
export const filterTracker = (items: readonly ReportTrackerItem[], filters: TrackerFilters) =>
  items.filter(
    (item) =>
      (filters.grade === ClassFilterValue.ALL || item.class.grade_name === filters.grade) &&
      (filters.unit === ClassFilterValue.ALL || (item.class.unit_name ?? "") === filters.unit) &&
      (filters.status === ClassFilterValue.ALL || trackerState(item.reports.monthly) === filters.status),
  );

export const trackerMeta = (count: number) => `${count} ${count === 1 ? ReportTrackerText.CLASS_ONE : ReportTrackerText.CLASS_MANY}`;

const allOption = (label: string) => ({ value: ClassFilterValue.ALL as string, label });
export const trackerStatusOptions = () => [allOption(ReportTrackerText.ALL_STATUSES), ...Object.values(TrackerState).map((state) => ({ value: state as string, label: TRACKER_LABEL[state] }))];
export const trackerChoiceOptions = (allLabel: string, values: readonly string[]) => [allOption(allLabel), ...values.map((value) => ({ value, label: value }))];

const KIND_OF: Record<TrackerReport, NarrativeKind> = { [TrackerReport.MONTHLY]: NarrativeKind.MONTHLY, [TrackerReport.MID_SEMESTER]: NarrativeKind.MID_SEMESTER, [TrackerReport.SEMESTER]: NarrativeKind.SEMESTER };

export type TrackerApproval = { class_id: string; kind: NarrativeKind; key: string; expected_version: number };

// A narrative of the tracker that waits for this reviewer, to approve with others; a monthly one by the month, the others by the semester.
export function approvalOf(item: ReportTrackerItem, report: TrackerReport, month: string): TrackerApproval | null {
  const review = trackerCell(item, report)?.review;
  if (!review?.waiting_for_me) return null;
  const key = report === TrackerReport.MONTHLY ? month : item.semester?.id;
  return key ? { class_id: item.class.id, kind: KIND_OF[report], key, expected_version: review.version } : null;
}

// Every narrative of one class waiting for this reviewer: one tick approves them all.
export const rowApprovals = (item: ReportTrackerItem, month: string) =>
  Object.values(TrackerReport)
    .map((report) => approvalOf(item, report, month))
    .filter((approval): approval is TrackerApproval => approval !== null);

export const approvalKey = (approval: { class_id: string; kind: string; key: string }) => `${approval.class_id}:${approval.kind}:${approval.key}`;

// Every narrative of the tracker waiting for this reviewer, in the order of the rows.
export const trackerApprovals = (items: ReportTrackerItem[], month: string) => items.flatMap((item) => rowApprovals(item, month));

export const approveMessage = (count: number) => `${count} ${count === 1 ? ReportTrackerText.CONFIRM_ONE : ReportTrackerText.CONFIRM_MANY}`;
