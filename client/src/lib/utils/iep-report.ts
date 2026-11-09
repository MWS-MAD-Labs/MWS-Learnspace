import {
  IepPublishText,
  IepReportColumnLabel,
  IepReportListText,
  IepReportQueueLabel,
  IepReportStageLabel,
  IepReportStatusLabel,
  IepReportText,
  IepReportTypeLabel,
  IepReviewDecisionLabel,
} from "#lib/constants/copy.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { iepStudentReportsRoute } from "#lib/constants/routes.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { IepReportQueue, IepReportStatus, IepReportType, IepReviewDecision, IepReviewStage } from "#lib/constants/iep.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import type { IepReportItem } from "#lib/validation/iep-report.ts";
import { weekOptions } from "./iep-evidence.ts";
import { addDays, formatSchoolDateTime, monthYearLabel, shortDateLabel } from "./school-date.ts";
import type { SelectOption } from "./select.ts";

export const REPORT_TYPE_LABEL: Record<IepReportType, IepReportTypeLabel> = {
  [IepReportType.WEEKLY]: IepReportTypeLabel.WEEKLY,
  [IepReportType.MONTHLY]: IepReportTypeLabel.MONTHLY,
  [IepReportType.MID_SEMESTER]: IepReportTypeLabel.MID_SEMESTER,
  [IepReportType.SEMESTER]: IepReportTypeLabel.SEMESTER,
};

export const REPORT_STATUS_LABEL: Record<IepReportStatus, IepReportStatusLabel> = {
  [IepReportStatus.GENERATED]: IepReportStatusLabel.GENERATED,
  [IepReportStatus.COORDINATOR_REVIEW]: IepReportStatusLabel.COORDINATOR_REVIEW,
  [IepReportStatus.REVISION_REQUESTED]: IepReportStatusLabel.REVISION_REQUESTED,
  [IepReportStatus.DIRECTOR_REVIEW]: IepReportStatusLabel.DIRECTOR_REVIEW,
  [IepReportStatus.APPROVED]: IepReportStatusLabel.APPROVED,
};

// Waiting for someone is blue, sent back is yellow, done is green, and a report nobody sent yet stays grey.
export const REPORT_STATUS_TONE: Record<IepReportStatus, BadgeTone> = {
  [IepReportStatus.GENERATED]: BadgeTone.NEUTRAL,
  [IepReportStatus.COORDINATOR_REVIEW]: BadgeTone.INFO,
  [IepReportStatus.REVISION_REQUESTED]: BadgeTone.WARNING,
  [IepReportStatus.DIRECTOR_REVIEW]: BadgeTone.INFO,
  [IepReportStatus.APPROVED]: BadgeTone.SUCCESS,
};

export const DECISION_LABEL: Record<IepReviewDecision, IepReviewDecisionLabel> = {
  [IepReviewDecision.SUBMITTED]: IepReviewDecisionLabel.SUBMITTED,
  [IepReviewDecision.COORDINATOR_APPROVED]: IepReviewDecisionLabel.COORDINATOR_APPROVED,
  [IepReviewDecision.COORDINATOR_REVISION_REQUESTED]: IepReviewDecisionLabel.COORDINATOR_REVISION_REQUESTED,
  [IepReviewDecision.DIRECTOR_APPROVED]: IepReviewDecisionLabel.DIRECTOR_APPROVED,
  [IepReviewDecision.DIRECTOR_REVISION_REQUESTED]: IepReviewDecisionLabel.DIRECTOR_REVISION_REQUESTED,
};

export const QUEUE_LABEL: Record<IepReportQueue, IepReportQueueLabel> = {
  [IepReportQueue.AWAITING]: IepReportQueueLabel.AWAITING,
  [IepReportQueue.REVISION_REQUESTED]: IepReportQueueLabel.REVISION_REQUESTED,
  [IepReportQueue.APPROVED]: IepReportQueueLabel.APPROVED,
  [IepReportQueue.ALL]: IepReportQueueLabel.ALL,
};

export const STAGE_LABEL: Record<IepReviewStage, IepReportStageLabel> = {
  [IepReviewStage.COORDINATOR]: IepReportStageLabel.COORDINATOR,
  [IepReviewStage.DIRECTOR]: IepReportStageLabel.DIRECTOR,
};

// The report is in this review, which says whose decision it waits for.
export const stageOfStatus = (status: IepReportStatus): IepReviewStage | null =>
  status === IepReportStatus.COORDINATOR_REVIEW ? IepReviewStage.COORDINATOR : status === IepReportStatus.DIRECTOR_REVIEW ? IepReviewStage.DIRECTOR : null;

export enum ReportColumn {
  STUDENT = "student",
  TYPE = "type",
  PERIOD = "period",
  STATUS = "status",
  SHARED = "shared",
  VERSION = "version",
  EVIDENCE = "evidence",
  UPDATED = "updated",
}

const column = (key: ReportColumn, label: IepReportColumnLabel): TableColumn => ({ key, label });

export const STUDENT_REPORT_COLUMNS: readonly TableColumn[] = [
  column(ReportColumn.TYPE, IepReportColumnLabel.TYPE),
  column(ReportColumn.PERIOD, IepReportColumnLabel.PERIOD),
  column(ReportColumn.STATUS, IepReportColumnLabel.STATUS),
  { key: ReportColumn.SHARED, label: IepPublishText.COLUMN },
  column(ReportColumn.VERSION, IepReportColumnLabel.VERSION),
  { key: ReportColumn.EVIDENCE, label: IepReportText.FRESHNESS },
  column(ReportColumn.UPDATED, IepReportColumnLabel.UPDATED),
];

// The student's own list is already one type, so the Type column would only repeat it.
export const STUDENT_TYPE_REPORT_COLUMNS: readonly TableColumn[] = STUDENT_REPORT_COLUMNS.filter((item) => item.key !== ReportColumn.TYPE);

export const REPORT_EMPTY_LABEL: Record<IepReportType, IepReportListText> = {
  [IepReportType.WEEKLY]: IepReportListText.EMPTY_WEEKLY,
  [IepReportType.MONTHLY]: IepReportListText.EMPTY_MONTHLY,
  [IepReportType.MID_SEMESTER]: IepReportListText.EMPTY_MID_SEMESTER,
  [IepReportType.SEMESTER]: IepReportListText.EMPTY_SEMESTER,
};

export const REPORT_TYPE_OPTIONS: readonly { value: IepReportType; label: IepReportTypeLabel }[] = Object.values(IepReportType).map((value) => ({ value, label: REPORT_TYPE_LABEL[value] }));

// The type the reports list opens on: the one named in the address, or Weekly when it names none that exists.
export const parseReportType = (value: string | null): IepReportType => Object.values(IepReportType).find((type) => type === value) ?? IepReportType.WEEKLY;

// The list of one type of a student's reports, which is also where a report's back link goes.
export const reportsListHref = (studentId: string, type: IepReportType) => `${iepStudentReportsRoute(studentId)}?${new URLSearchParams({ [IepReportQuery.REPORT_TYPE]: type })}`;

export const QUEUE_REPORT_COLUMNS: readonly TableColumn[] = [column(ReportColumn.STUDENT, IepReportColumnLabel.STUDENT), ...STUDENT_REPORT_COLUMNS];

export const periodLabel = (start: string, end: string) => `${shortDateLabel(start)} to ${shortDateLabel(end)} ${end.slice(0, 4)}`;

export function reportCell(item: IepReportItem, key: string): string {
  switch (key) {
    case ReportColumn.TYPE:
      return REPORT_TYPE_LABEL[item.report_type];
    case ReportColumn.PERIOD:
      return periodLabel(item.period_start, item.period_end);
    case ReportColumn.SHARED:
      return item.published_at ? formatSchoolDateTime(item.published_at, SCHOOL_TIME_ZONE) : IepPublishText.NOT_SHARED_CELL;
    case ReportColumn.VERSION:
      return String(item.version_number);
    case ReportColumn.EVIDENCE:
      return item.is_stale ? IepReportText.STALE_FLAG : IepReportText.CURRENT_FLAG;
    case ReportColumn.UPDATED:
      return formatSchoolDateTime(item.updated_at, SCHOOL_TIME_ZONE);
    default:
      return "";
  }
}

// ---- Periods of the calendar

const RECENT_WEEKS = 12;

const semesterLabel = (position: number, from: string, to: string, type: IepReportType) => `${REPORT_TYPE_LABEL[type]} ${position}: ${shortDateLabel(from)} to ${shortDateLabel(to)}`;

// The first days of the months from the start of the year up to today, newest first.
function monthStarts(yearStart: string, today: string): string[] {
  const starts: string[] = [];
  for (let month = `${today.slice(0, 7)}-01`; month >= `${yearStart.slice(0, 7)}-01`; month = `${addDays(month, -1).slice(0, 7)}-01`) starts.push(month);
  return starts;
}

// A report that stands in the way of building the period again: one in review, or approved with its evidence unchanged.
// The others (just generated, sent back, or out of date) can be built again.
export const reportBlocksGenerate = (item: Pick<IepReportItem, "status" | "is_stale">) =>
  item.status === IepReportStatus.COORDINATOR_REVIEW || item.status === IepReportStatus.DIRECTOR_REVIEW || (item.status === IepReportStatus.APPROVED && !item.is_stale);

export const reportPeriodKey = (type: IepReportType, start: string) => `${type}:${start}`;

// The last day of a period that starts on start, or null when the calendar does not know it.
export function reportPeriodEnd(type: IepReportType, start: string, year: AcademicYear | null): string | null {
  switch (type) {
    case IepReportType.WEEKLY:
      return addDays(start, 6);
    case IepReportType.MONTHLY:
      return addDays(`${addDays(`${start.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1);
    case IepReportType.MID_SEMESTER:
      return year?.semesters.find((semester) => semester.start_date === start)?.half_end_date ?? null;
    case IepReportType.SEMESTER:
      return year?.semesters.find((semester) => semester.start_date === start)?.end_date ?? null;
  }
}

// Like the server, a week counts for a period when its Monday falls inside it.
export function periodHasEvidence(type: IepReportType, start: string, year: AcademicYear | null, mondays: readonly string[]): boolean {
  const end = reportPeriodEnd(type, start, year);
  return end !== null && mondays.some((monday) => monday >= start && monday <= end);
}

// What can be picked for a type of report: only periods that follow the calendar and have started. With the Mondays of
// the submitted weeks given, only periods that hold one; null leaves every started period.
export function reportPeriodOptions(type: IepReportType, year: AcademicYear | null, today: string, mondays: readonly string[] | null = null): SelectOption[] {
  const started = startedPeriodOptions(type, year, today);
  return mondays === null ? started : started.filter((option) => periodHasEvidence(type, option.value, year, mondays));
}

function startedPeriodOptions(type: IepReportType, year: AcademicYear | null, today: string): SelectOption[] {
  switch (type) {
    case IepReportType.WEEKLY:
      return weekOptions(today, RECENT_WEEKS, []);
    case IepReportType.MONTHLY:
      return year ? monthStarts(year.start_date, today).map((start) => ({ value: start, label: monthYearLabel(start) })) : [];
    case IepReportType.MID_SEMESTER:
      return (year?.semesters ?? [])
        .filter((semester) => semester.half_end_date !== null && semester.start_date <= today)
        .map((semester) => ({ value: semester.start_date, label: semesterLabel(semester.position, semester.start_date, semester.half_end_date!, type) }));
    case IepReportType.SEMESTER:
      return (year?.semesters ?? [])
        .filter((semester) => semester.start_date <= today)
        .map((semester) => ({ value: semester.start_date, label: semesterLabel(semester.position, semester.start_date, semester.end_date, type) }));
  }
}

// The review queues are for the coordinator and the director; others have only the students.
export const reviewStages = (permissions: readonly string[]): IepReviewStage[] => [
  ...(permissions.includes(Permission.IEP_MANAGE) ? [IepReviewStage.COORDINATOR] : []),
  ...(permissions.includes(Permission.IEP_APPROVE) ? [IepReviewStage.DIRECTOR] : []),
];

export const canReviewReports = (permissions: readonly string[]) => reviewStages(permissions).length > 0;

// Writing a report is for the teacher of the student and the manager of the unit; the server checks which students.
export const canWriteReports = (permissions: readonly string[]) => permissions.includes(Permission.IEP_WRITE) || permissions.includes(Permission.IEP_MANAGE);
