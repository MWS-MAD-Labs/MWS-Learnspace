import { ClassFilterValue } from "#lib/constants/academic.ts";
import { NarrativeKind, NarrativeStatus, ReviewBlock } from "#lib/constants/class-narrative.ts";
import { ClassesView, ClassReportDeliveryState, ReportTrackerText, TrackerState } from "#lib/constants/class-report.ts";
import { ClassesViewText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classNarrativeReaderRoute, classRoute, Route } from "#lib/constants/routes.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import { monthLabel, MONTH_NAMES } from "#lib/utils/class-report.ts";
import { fullDateLabel } from "#lib/utils/school-date.ts";
import type { ReportTrackerCell, ReportTrackerItem } from "#lib/validation/class-report.ts";

// The tracker is for those who review the reports, at either stage.
export const canTrackReports = (permissions: readonly string[]) => [Permission.REPORT_MANAGE, Permission.REPORT_REVIEW, Permission.REPORT_APPROVE].some((key) => permissions.includes(key));

// A choice of the status filter that is no state: the narratives that wait for this reviewer.
export enum TrackerFilter {
  WAITING_FOR_ME = "WAITING_FOR_ME",
}

const VIEW_OPTIONS = [
  { value: ClassesView.CLASSES, label: ClassesViewText.CLASSES, href: Route.CLASSES },
  { value: ClassesView.REPORTS, label: ClassesViewText.REPORTS, href: Route.CLASSES_REPORTS },
] as const;

// The views of the Classes page a person has; with one, no switch is shown.
export const classesViews = (permissions: readonly string[], reportAttention = false) => VIEW_OPTIONS.filter((view) => view.value === ClassesView.CLASSES || canTrackReports(permissions)).map((view) => view.value === ClassesView.REPORTS && reportAttention ? { ...view, dot: true } : view);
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

const BLOCK_TIP: Record<ReviewBlock, string> = {
  [ReviewBlock.NO_PHASES]: ReportTrackerText.NO_REVIEW_PHASES_TIP,
  [ReviewBlock.NO_SIGN_OFF]: ReportTrackerText.NO_SIGN_OFF_TIP,
  [ReviewBlock.NO_REVIEWER_LEFT]: ReportTrackerText.NO_REVIEWER_LEFT_TIP,
};

// What the badge does not say, for its tooltip: how far it is written, who has it, or when it goes out.
export function trackerTip(cell: ReportTrackerCell): string {
  const state = trackerState(cell);
  const parts: (string | null)[] = [];
  if (state === TrackerState.WRITING) parts.push(progressText(cell) ?? TRACKER_LABEL[state]);
  else if (state === TrackerState.REVISION) parts.push(ReportTrackerText.SENT_BACK_TIP, progressText(cell));
  else if (state === TrackerState.EDITOR_REVIEW) {
    const review = cell.review;
    if (review && (review.phases > 1 || review.phase_name)) parts.push(review.phase_name || `${ReportTrackerText.PHASE} ${review.phase + 1} ${ReportTrackerText.OF} ${review.phases}`);
    if (review?.blocked) parts.push(BLOCK_TIP[review.blocked]);
    else if (review?.waiting_for_me) parts.push(ReportTrackerText.WAITING_FOR_YOU_TIP);
    else parts.push(review && review.reviewers.length > 0 ? `${ReportTrackerText.WAITING_FOR} ${review.reviewers.map((reviewer) => reviewer.name).join(", ")}` : ReportTrackerText.WAITING_FOR_EDITOR);
  } else if (state === TrackerState.APPROVED) parts.push(cell.send_on ? `${ReportTrackerText.SENDS_ON} ${fullDateLabel(cell.send_on)}` : TRACKER_LABEL[state]);
  else if (state === TrackerState.SENT) parts.push(ReportTrackerText.SENT_TIP);
  else if (state === TrackerState.SEND_FAILED) parts.push(ReportTrackerText.SEND_FAILED_TIP);
  else parts.push(ReportTrackerText.NOT_STARTED_TIP);
  return parts.filter((part): part is string => part !== null).join(" · ");
}

export const PICK_COLUMN = "pick";
export const REPORT_COLUMN = "report";

// The name of the one report of the month: the monthly one by its month, or the Mid Semester or Semester report of its semester.
export function trackerReportLabel(month: string, kind: NarrativeKind, semester: { name: string } | null): string {
  if (kind === NarrativeKind.MID_SEMESTER && semester) return `${ReportTrackerText.MID} ${semester.name}`;
  if (kind === NarrativeKind.SEMESTER && semester) return semester.name;
  return `${ReportTrackerText.MONTHLY} · ${MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? monthLabel(month)}`;
}

// The columns: a tick to approve the class with others, the class, its homeroom teachers, and the one report of the month.
export function trackerColumns(month: string, first: Pick<ReportTrackerItem, "kind" | "semester"> | null): TableColumn[] {
  return [
    { key: PICK_COLUMN, label: ReportTrackerText.SELECT, accessibleLabel: ReportTrackerText.SELECT, width: "2.5rem" },
    { key: "class", label: ReportTrackerText.CLASS, sortable: true },
    { key: "homeroom", label: ReportTrackerText.HOMEROOM },
    { key: REPORT_COLUMN, label: trackerReportLabel(month, first?.kind ?? NarrativeKind.MONTHLY, first?.semester ?? null) },
  ];
}

// The narrative of the class for the report of the month, where it is read and reviewed.
export function trackerHref(item: ReportTrackerItem, month: string): string {
  if (item.kind === NarrativeKind.MONTHLY) return classNarrativeReaderRoute(item.class.id, { kind: NarrativeKind.MONTHLY, month });
  if (!item.semester) return classRoute(item.class.id);
  return classNarrativeReaderRoute(item.class.id, { kind: item.kind, semester: item.semester.id, month });
}

// The four counts above the table, for the report of the month.
export function trackerStats(items: readonly ReportTrackerItem[]) {
  const states = items.map((item) => trackerState(item.report));
  const count = (...wanted: TrackerState[]) => states.filter((state) => wanted.includes(state)).length;
  const waiting = items.filter((item) => item.report.review?.waiting_for_me).length;
  return [
    { label: ReportTrackerText.SENT, value: String(count(TrackerState.SENT)), change: `${ReportTrackerText.OF} ${items.length} ${ReportTrackerText.CLASSES_THIS_MONTH}` },
    { label: ReportTrackerText.WAITING_FOR_YOU, value: String(waiting), change: `${count(TrackerState.EDITOR_REVIEW)} ${ReportTrackerText.IN_EDITOR_REVIEW}` },
    { label: ReportTrackerText.WRITING, value: String(count(TrackerState.WRITING, TrackerState.REVISION)), change: `${count(TrackerState.REVISION)} ${ReportTrackerText.SENT_BACK}` },
    { label: ReportTrackerText.NOT_STARTED, value: String(count(TrackerState.NOT_STARTED)) },
  ];
}

export type TrackerFilters = { grade: string; unit: string; status: string };

// The classes that match the filters; the status is the one of the report of the month.
export const filterTracker = (items: readonly ReportTrackerItem[], filters: TrackerFilters) =>
  items.filter(
    (item) =>
      (filters.grade === ClassFilterValue.ALL || item.class.grade_name === filters.grade) &&
      (filters.unit === ClassFilterValue.ALL || (item.class.unit_name ?? "") === filters.unit) &&
      (filters.status === ClassFilterValue.ALL ||
        (filters.status === TrackerFilter.WAITING_FOR_ME ? item.report.review?.waiting_for_me === true : trackerState(item.report) === filters.status)),
  );


const allOption = (label: string) => ({ value: ClassFilterValue.ALL as string, label });
export const trackerStatusOptions = () => [allOption(ReportTrackerText.ALL_STATUSES), { value: TrackerFilter.WAITING_FOR_ME as string, label: ReportTrackerText.WAITING_FOR_ME }, ...Object.values(TrackerState).map((state) => ({ value: state as string, label: TRACKER_LABEL[state] }))];
export const trackerChoiceOptions = (allLabel: string, values: readonly string[]) => [allOption(allLabel), ...values.map((value) => ({ value, label: value }))];

export type TrackerApproval = { class_id: string; kind: NarrativeKind; key: string; expected_version: number };

// The narrative of the month of a class when it waits for this reviewer, to approve with others; a monthly one by the month, the others by the semester.
export function approvalOf(item: ReportTrackerItem, month: string): TrackerApproval | null {
  const review = item.report.review;
  if (!review?.waiting_for_me) return null;
  const key = item.kind === NarrativeKind.MONTHLY ? month : item.semester?.id;
  return key ? { class_id: item.class.id, kind: item.kind, key, expected_version: review.version } : null;
}

export const rowApprovals = (item: ReportTrackerItem, month: string): TrackerApproval[] => {
  const approval = approvalOf(item, month);
  return approval ? [approval] : [];
};

export const approvalKey = (approval: { class_id: string; kind: string; key: string }) => `${approval.class_id}:${approval.kind}:${approval.key}`;

// Every narrative of the tracker waiting for this reviewer, in the order of the rows.
export const trackerApprovals = (items: ReportTrackerItem[], month: string) => items.flatMap((item) => rowApprovals(item, month));

export const approveMessage = (count: number) => `${count} ${count === 1 ? ReportTrackerText.CONFIRM_ONE : ReportTrackerText.CONFIRM_MANY}`;
