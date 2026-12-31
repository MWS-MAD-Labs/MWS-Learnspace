import { REPORT_TRACKER_PERMISSIONS } from "#lib/constants/navigation.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { ClassFilterValue } from "#lib/constants/academic.ts";
import { NARRATIVE_KIND_LABEL, NarrativeKind, NarrativeStatus, ReviewBlock } from "#lib/constants/class-narrative.ts";
import { ClassReportDeliveryState, ReportTrackerText, TrackerDecision, TrackerState, WaitingRole } from "#lib/constants/class-report.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classNarrativeReaderRoute, classNarrativeRoute, classRoute } from "#lib/constants/routes.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import { monthLabel, MONTH_NAMES } from "#lib/utils/class-report.ts";
import { formatSchoolDateTime, fullDateLabel, shortDateLabel } from "#lib/utils/school-date.ts";
import type { ReportTrackerCell, ReportTrackerItem } from "#lib/validation/class-report.ts";
import { IepDeliveryState } from "#lib/constants/iep.ts";

// The tracker is for those who review the reports, at either stage.
export const canTrackReports = (permissions: readonly string[]) => [Permission.REPORT_MANAGE, Permission.REPORT_REVIEW, Permission.REPORT_APPROVE].some((key) => permissions.includes(key));
// Everyone with a part in the reports has the page: a teacher sees the classes they teach.
export const canSeeReports = (permissions: readonly string[]) => REPORT_TRACKER_PERMISSIONS.some((permission) => permissions.includes(permission));

// A cell of either tracker: an IEP report may also be held back from the guardians.
export type TrackerCell = Omit<ReportTrackerCell, "delivery_state"> & { delivery_state: ReportTrackerCell["delivery_state"] | IepDeliveryState.HELD };

// A choice of the status filter that is no state: the narratives that wait for this reviewer.
export enum TrackerFilter {
  WAITING_FOR_ME = "WAITING_FOR_ME",
}

export const TRACKER_LABEL: Record<TrackerState, string> = {
  [TrackerState.NOT_STARTED]: "Not Started",
  [TrackerState.WRITING]: "Writing",
  [TrackerState.REVISION]: "Revision",
  [TrackerState.EDITOR_REVIEW]: "Editor Review",
  [TrackerState.SIGN_OFF]: "Principal Sign-off",
  [TrackerState.APPROVED]: "Approved",
  [TrackerState.SEND_FAILED]: "Send Failed",
  [TrackerState.SENT]: "Sent",
};

// The last of two or more phases is the sign-off.
const atSignOff = (cell: TrackerCell) => cell.review !== null && cell.review.phases > 1 && cell.review.phase === cell.review.phases - 1;

// Where a report stands, for the filter: its sending once approved, else its narrative.
export function trackerState(cell: TrackerCell): TrackerState {
  if (cell.delivery_state === ClassReportDeliveryState.SENT) return TrackerState.SENT;
  if (cell.delivery_state === ClassReportDeliveryState.FAILED) return TrackerState.SEND_FAILED;
  if (cell.delivery_state === ClassReportDeliveryState.SCHEDULED || cell.delivery_state === IepDeliveryState.HELD || cell.narrative_status === NarrativeStatus.APPROVED) return TrackerState.APPROVED;
  if (cell.narrative_status === NarrativeStatus.EDITOR_REVIEW) return atSignOff(cell) ? TrackerState.SIGN_OFF : TrackerState.EDITOR_REVIEW;
  if (cell.narrative_status === NarrativeStatus.REVISION_REQUESTED) return TrackerState.REVISION;
  if (cell.narrative_status === NarrativeStatus.DRAFT) return TrackerState.WRITING;
  return TrackerState.NOT_STARTED;
}

// One value of a cell: a badge or plain text, with what it does not say in its tooltip.
export type TrackerValue = { badge: string; tone: BadgeTone; title?: string } | { text: string; title?: string };

// `parts` is what the document is written in. Nothing written and nobody to wait for is not asked for, as a week without school.
export function draftValue(cell: TrackerCell, parts: ReportTrackerText = ReportTrackerText.SECTIONS): TrackerValue | null {
  if (cell.narrative_status === null && cell.waiting_for === null) return null;
  if (cell.narrative_status === null) return { badge: TRACKER_LABEL[TrackerState.NOT_STARTED], tone: BadgeTone.NEUTRAL };
  if (cell.narrative_status === NarrativeStatus.DRAFT) return { text: cell.progress ? `${cell.progress.done} ${ReportTrackerText.OF} ${cell.progress.total} ${parts}` : TRACKER_LABEL[TrackerState.WRITING] };
  return cell.late ? { badge: ReportTrackerText.SUBMITTED_LATE, tone: BadgeTone.WARNING } : { badge: ReportTrackerText.SUBMITTED, tone: BadgeTone.SUCCESS };
}

const countOf = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const roundsOf = (cell: TrackerCell) => cell.trail.filter((event) => event.decision === TrackerDecision.SUBMITTED).length;

// A review under way is a badge; once it passed, how many rounds it took, which opens what happened. Null before there was one.
export function reviewValue(cell: TrackerCell): TrackerValue | { rounds: string } | null {
  if (cell.narrative_status === null || cell.narrative_status === NarrativeStatus.DRAFT) return null;
  if (cell.narrative_status === NarrativeStatus.REVISION_REQUESTED) return { badge: ReportTrackerText.REVISION, tone: BadgeTone.DANGER };
  if (cell.narrative_status === NarrativeStatus.EDITOR_REVIEW && !atSignOff(cell)) return { badge: ReportTrackerText.IN_REVIEW, tone: BadgeTone.INFO };
  const rounds = roundsOf(cell);
  // A report from before the history was kept has no rounds to open.
  return rounds > 0 ? { rounds: countOf(rounds, ReportTrackerText.ROUND_ONE, ReportTrackerText.ROUND_MANY) } : { text: ReportTrackerText.APPROVED };
}

export function signOffValue(cell: TrackerCell): TrackerValue | null {
  if (cell.narrative_status === NarrativeStatus.APPROVED) return { badge: cell.signed_off ? ReportTrackerText.SIGNED_OFF : ReportTrackerText.APPROVED, tone: BadgeTone.SUCCESS };
  return cell.narrative_status === NarrativeStatus.EDITOR_REVIEW && atSignOff(cell) ? { badge: ReportTrackerText.WAITING, tone: BadgeTone.ACCENT } : null;
}

export function sentValue(cell: TrackerCell): TrackerValue | null {
  if (cell.delivery_state === ClassReportDeliveryState.SENT) return { text: cell.send_on ? shortDateLabel(cell.send_on) : ReportTrackerText.SENT };
  if (cell.delivery_state === ClassReportDeliveryState.FAILED) return { badge: ReportTrackerText.SEND_FAILED, tone: BadgeTone.DANGER };
  if (cell.delivery_state === IepDeliveryState.HELD) return { badge: ReportTrackerText.HELD, tone: BadgeTone.WARNING };
  if (cell.delivery_state !== ClassReportDeliveryState.SCHEDULED) return null;
  return { badge: ReportTrackerText.SCHEDULED, tone: BadgeTone.NEUTRAL, title: cell.send_on ? `${ReportTrackerText.SENDS_ON} ${fullDateLabel(cell.send_on)}` : undefined };
}

export const BLOCK_TIP: Record<ReviewBlock, string> = {
  [ReviewBlock.NO_PHASES]: ReportTrackerText.NO_REVIEW_PHASES_TIP,
  [ReviewBlock.NO_SIGN_OFF]: ReportTrackerText.NO_SIGN_OFF_TIP,
  [ReviewBlock.NO_REVIEWER_LEFT]: ReportTrackerText.NO_REVIEWER_LEFT_TIP,
};
const ROLE_LABEL: Record<WaitingRole, string> = {
  [WaitingRole.HOMEROOM]: "Homeroom",
  [WaitingRole.SUBJECT_TEACHER]: "Subject Teacher",
  [WaitingRole.EDITOR]: "Editor",
  [WaitingRole.PRINCIPAL]: "Principal",
  [WaitingRole.SE_TEACHER]: "SE Teacher",
  [WaitingRole.REVIEWER]: "Reviewer",
  [WaitingRole.REPORT_SETUP]: "Report Setup",
};

// Who has it now, and in the tooltip the names, or why nobody can decide.
export function waitingValue(cell: TrackerCell, tips: Record<ReviewBlock, string> = BLOCK_TIP): TrackerValue | null {
  if (!cell.waiting_for) return null;
  const review = cell.review;
  const names = review?.reviewers.map((reviewer) => reviewer.name).join(", ");
  const title = review?.blocked ? tips[review.blocked] : names ? `${ReportTrackerText.WAITING_FOR} ${names}` : undefined;
  return { text: cell.waiting_for_me ? ReportTrackerText.YOU : ROLE_LABEL[cell.waiting_for], title };
}

// What happened to a report, oldest first, each with who, when and in which round.
export function trailItems(cell: TrackerCell, deadline: string | null): { label: string; hint: string }[] {
  let round = 0;
  return cell.trail.map((event) => {
    const submitted = event.decision === TrackerDecision.SUBMITTED;
    if (submitted) round += 1;
    const late = submitted && round === 1 && cell.late;
    const hints = [event.actor_name, formatSchoolDateTime(event.at, SCHOOL_TIME_ZONE)];
    if (late && deadline) hints.push(`${ReportTrackerText.DUE} ${shortDateLabel(deadline)}`);
    if (event.decision === TrackerDecision.APPROVED || event.decision === TrackerDecision.REVISION_REQUESTED) hints.push(`${ReportTrackerText.ROUND} ${round}`);
    return { label: eventLabel(event, round, late, cell.signed_off && event === cell.trail.findLast((row) => row.decision === TrackerDecision.APPROVED)), hint: hints.join(" · ") };
  });
}
function eventLabel(event: TrackerCell["trail"][number], round: number, late: boolean, signedOff: boolean): string {
  switch (event.decision) {
    case TrackerDecision.SUBMITTED:
      return round > 1 ? ReportTrackerText.EVENT_AGAIN : late ? ReportTrackerText.EVENT_SUBMITTED_LATE : ReportTrackerText.EVENT_SUBMITTED;
    case TrackerDecision.REVISION_REQUESTED:
      return event.points > 0 ? `${ReportTrackerText.EVENT_REVISION}, ${countOf(event.points, ReportTrackerText.EVENT_POINT, ReportTrackerText.EVENT_POINTS)}` : ReportTrackerText.EVENT_REVISION;
    case TrackerDecision.WITHDRAWN:
      return ReportTrackerText.EVENT_WITHDRAWN;
    case TrackerDecision.RETURNED_TO_DRAFT:
      return ReportTrackerText.EVENT_RETURNED;
    default:
      return signedOff ? ReportTrackerText.SIGNED_OFF : ReportTrackerText.EVENT_APPROVED;
  }
}

export const GAP_TEXT: Record<ReviewBlock, string> = {
  [ReviewBlock.NO_PHASES]: ReportTrackerText.GAP_NO_PHASES,
  [ReviewBlock.NO_SIGN_OFF]: ReportTrackerText.GAP_NO_SIGN_OFF,
  [ReviewBlock.NO_REVIEWER_LEFT]: ReportTrackerText.GAP_NO_REVIEWER_LEFT,
};
export type TrackerGap = { unit: string; block: ReviewBlock | null | undefined; report: string };
// What waits for Report Setup, one line for each unit, reason and report; only for whoever can open it.
export function gapLines(rows: readonly TrackerGap[], permissions: readonly string[], text: Record<ReviewBlock, string> = GAP_TEXT): string[] {
  if (!permissions.includes(Permission.REPORT_MANAGE)) return [];
  const gaps = new Map<string, number>();
  for (const { unit, block, report } of rows) {
    if (!block) continue;
    const line = `${unit} ${text[block]} ${report} ${ReportTrackerText.GAP_REPORT}`;
    gaps.set(line, (gaps.get(line) ?? 0) + 1);
  }
  return [...gaps].map(([line, count]) => `${line} ${countOf(count, ReportTrackerText.GAP_ONE, ReportTrackerText.GAP_MANY)}`);
}
export const setupGaps = (items: readonly ReportTrackerItem[], permissions: readonly string[]) =>
  gapLines(items.map((item) => ({ unit: item.class.unit_name ?? ReportTrackerText.NO_UNIT, block: item.report.review?.blocked, report: NARRATIVE_KIND_LABEL[item.kind] })), permissions);

export const PICK_COLUMN = "pick";
// The columns after the class and its homeroom teachers.
export enum TrackerColumn {
  DRAFT = "draft",
  REVIEW = "review",
  SIGN_OFF = "sign-off",
  SENT = "sent",
  WAITING = "waiting",
}

// The value of a report in one of those columns.
export function cellValue(cell: TrackerCell, column: string, parts: ReportTrackerText, tips: Record<ReviewBlock, string>) {
  if (column === TrackerColumn.DRAFT) return draftValue(cell, parts);
  if (column === TrackerColumn.REVIEW) return reviewValue(cell);
  if (column === TrackerColumn.SIGN_OFF) return signOffValue(cell);
  return column === TrackerColumn.SENT ? sentValue(cell) : waitingValue(cell, tips);
}

// The name of the one report of the month: the monthly one by its month, or the Mid Semester or Semester report of its semester.
export function trackerReportLabel(month: string, kind: NarrativeKind, semester: { name: string } | null): string {
  if (kind === NarrativeKind.MID_SEMESTER && semester) return `${ReportTrackerText.MID} ${semester.name}`;
  if (kind === NarrativeKind.SEMESTER && semester) return semester.name;
  return `${ReportTrackerText.MONTHLY} · ${MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? monthLabel(month)}`;
}

// The columns every report has, of a class or of the IEP.
export const STATE_COLUMNS: readonly TableColumn[] = [
  { key: TrackerColumn.DRAFT, label: ReportTrackerText.DRAFT },
  { key: TrackerColumn.REVIEW, label: ReportTrackerText.REVIEW },
  { key: TrackerColumn.SIGN_OFF, label: ReportTrackerText.SIGN_OFF },
  { key: TrackerColumn.SENT, label: ReportTrackerText.SENT },
  { key: TrackerColumn.WAITING, label: ReportTrackerText.WAITING_COLUMN },
];

// The columns, with a tick first while something can be approved together.
export function trackerColumns(pick: boolean): TableColumn[] {
  return [
    ...(pick ? [{ key: PICK_COLUMN, label: ReportTrackerText.SELECT, accessibleLabel: ReportTrackerText.SELECT, width: "2.5rem" }] : []),
    { key: "class", label: ReportTrackerText.CLASS },
    { key: "homeroom", label: ReportTrackerText.HOMEROOM },
    ...STATE_COLUMNS,
  ];
}

// The narrative of the class for the report of the month, where it is read and reviewed.
export function trackerHref(item: ReportTrackerItem, month: string): string {
  if (item.kind === NarrativeKind.MONTHLY) return classNarrativeReaderRoute(item.class.id, { kind: NarrativeKind.MONTHLY, month });
  if (!item.semester) return classRoute(item.class.id);
  return classNarrativeReaderRoute(item.class.id, { kind: item.kind, semester: item.semester.id, month });
}

// Where the name of a class leads: a reviewer reads the narrative, its teachers write it in the tab of the class.
export function rowHref(item: ReportTrackerItem, month: string, permissions: readonly string[]): string {
  const writes = item.report.waiting_for === WaitingRole.HOMEROOM || item.report.waiting_for === WaitingRole.SUBJECT_TEACHER;
  if (canTrackReports(permissions) && !(item.report.waiting_for_me && writes)) return trackerHref(item, month);
  return classNarrativeRoute(item.class.id, { kind: item.kind, ...(item.semester ? { semester: item.semester.id } : { month }) });
}

export type TrackerFilters = { unit: string; status: string };

// Whether a row matches the filters; the status is the one of the report of the month.
export const matchesFilters = (unit: string | null, report: TrackerCell, filters: TrackerFilters) =>
  (filters.unit === ClassFilterValue.ALL || (unit ?? "") === filters.unit) &&
  (filters.status === ClassFilterValue.ALL || (filters.status === TrackerFilter.WAITING_FOR_ME ? report.waiting_for_me : trackerState(report) === filters.status));
export const filterTracker = (items: readonly ReportTrackerItem[], filters: TrackerFilters) => items.filter((item) => matchesFilters(item.class.unit_name, item.report, filters));

const allOption = (label: string) => ({ value: ClassFilterValue.ALL as string, label });
// `without`: the states this kind of report never has.
export const trackerStatusOptions = (without: readonly TrackerState[] = []) => [allOption(ReportTrackerText.ALL_STATUSES), { value: TrackerFilter.WAITING_FOR_ME as string, label: ReportTrackerText.WAITING_FOR_ME }, ...Object.values(TrackerState).filter((state) => !without.includes(state)).map((state) => ({ value: state as string, label: TRACKER_LABEL[state] }))];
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
