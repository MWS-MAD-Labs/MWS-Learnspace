import {
  IepPublishText,
  IepReportColumnLabel,
  IepReportListText,
  IepReportStatusLabel,
  IepReportText,
  IepReportTypeLabel,
  IepReviewDecisionLabel,
} from "#lib/constants/copy.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { iepStudentReportsRoute } from "#lib/constants/routes.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { IepReportStatus, IepReportType, IepReviewDecision, IepReviewStage } from "#lib/constants/iep.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import type { IepReportItem } from "#lib/validation/iep-report.ts";
import { weekLabel, weekOptions, weekShortLabel } from "./iep-evidence.ts";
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

// A weekly report is named by its week; the others by the dates they cover.
export const reportPeriodLabel = (type: IepReportType, start: string, end: string) => (type === IepReportType.WEEKLY ? weekLabel(start) : periodLabel(start, end));

// The same for a column or a card: a weekly report by "Week 2, Nov", the others by their dates.
export const reportPeriodShort = (type: IepReportType, start: string, end: string) => (type === IepReportType.WEEKLY ? weekShortLabel(start) : periodLabel(start, end));

export const periodLabel = (start: string, end: string) => `${shortDateLabel(start)} to ${shortDateLabel(end)} ${end.slice(0, 4)}`;

export function reportCell(item: IepReportItem, key: string): string {
  switch (key) {
    case ReportColumn.TYPE:
      return REPORT_TYPE_LABEL[item.report_type];
    case ReportColumn.PERIOD:
      return reportPeriodShort(item.report_type, item.period_start, item.period_end);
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

// What can be picked for a type of report: only periods that follow the calendar and have started.
export function reportPeriodOptions(type: IepReportType, year: AcademicYear | null, today: string): SelectOption[] {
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

export type OverviewColumn = { type: IepReportType; title: string; report: IepReportItem | null };

// The newest report of Weekly, Monthly and Semester (a mid semester counts with the semester), for the overview.
export function latestByColumn(reports: readonly IepReportItem[]): OverviewColumn[] {
  const newest = (types: IepReportType[]) => [...reports].filter((item) => types.includes(item.report_type)).sort((a, b) => b.period_start.localeCompare(a.period_start))[0] ?? null;
  return [
    { type: IepReportType.WEEKLY, title: REPORT_TYPE_LABEL[IepReportType.WEEKLY], report: newest([IepReportType.WEEKLY]) },
    { type: IepReportType.MONTHLY, title: REPORT_TYPE_LABEL[IepReportType.MONTHLY], report: newest([IepReportType.MONTHLY]) },
    { type: IepReportType.SEMESTER, title: REPORT_TYPE_LABEL[IepReportType.SEMESTER], report: newest([IepReportType.MID_SEMESTER, IepReportType.SEMESTER]) },
  ];
}
