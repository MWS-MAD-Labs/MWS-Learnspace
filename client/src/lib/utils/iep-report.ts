import {
  IepPeriodText,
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
import type { IepReportItem, IepReportSnapshot } from "#lib/validation/iep-report.ts";
import { addDays, formatSchoolDateTime, monthYearLabel, shortDateLabel, todayIn } from "./school-date.ts";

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
  EVIDENCE = "evidence",
  UPDATED = "updated",
}

const column = (key: ReportColumn, label: IepReportColumnLabel): TableColumn => ({ key, label });

export const STUDENT_REPORT_COLUMNS: readonly TableColumn[] = [
  column(ReportColumn.TYPE, IepReportColumnLabel.TYPE),
  column(ReportColumn.PERIOD, IepReportColumnLabel.PERIOD),
  column(ReportColumn.STATUS, IepReportColumnLabel.STATUS),
  { key: ReportColumn.SHARED, label: IepPublishText.COLUMN },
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

// A report is named by the dates it covers.
export const reportPeriodLabel = (start: string, end: string) => periodLabel(start, end);

// The same for a column or a card.
export const reportPeriodShort = (start: string, end: string) => periodLabel(start, end);

// "Weekly Report", the title of a report.
export const reportTitle = (type: IepReportType) => `${REPORT_TYPE_LABEL[type]} ${IepReportText.REPORT_WORD}`;

// What the title is about: "1 Nov to 30 Nov 2026".
export const reportSubtitle = (start: string, end: string) => periodLabel(start, end);

// "Prepared by guru-se, 2 Nov", with ", update 2" from the second version on.
export const preparedLine = (generatedBy: string, generatedAt: string, versionNumber: number) =>
  `${IepReportText.PREPARED_BY} ${generatedBy.split("@")[0]}, ${shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(generatedAt)))}${versionNumber > 1 ? `, ${IepReportText.UPDATE} ${versionNumber}` : ""}`;

// "1 week of notes", "3 weeks of notes".
export const weekNotes = (count: number) => `${count} ${count === 1 ? IepReportText.WEEK_NOTES_ONE : IepReportText.WEEK_NOTES_MANY}`;

export const goalCount = (count: number) => `${count} ${count === 1 ? IepReportText.GOAL_ONE : IepReportText.GOAL_MANY}`;

export type ReportEntry = IepReportSnapshot["entries"][number];
export type ReportGoalSection = { goal: IepReportSnapshot["goals"][number]; latest: ReportEntry; earlier: ReportEntry[] };

// A section for each goal that has evidence: the latest week stands for how it is going, the weeks before are kept apart.
export function reportGoalSections(snapshot: IepReportSnapshot): ReportGoalSection[] {
  return snapshot.goals.flatMap((goal) => {
    const entries = snapshot.entries.filter((entry) => entry.goal_id === goal.goal_id).sort((a, b) => b.week_starting.localeCompare(a.week_starting));
    const [latest, ...earlier] = entries;
    return latest ? [{ goal, latest, earlier }] : [];
  });
}

// The segments of a score meter: filled up to the value, which is held inside the scale.
export const scoreSegments = (value: number, max: number): boolean[] => Array.from({ length: max }, (_, index) => index < Math.min(Math.max(value, 0), max));

// "Sent for review, guru-se, 10 Nov", with ", update 2" from the second version on.
export const trailLine = (decision: string, actor: string, createdAt: string, reportVersion: number) =>
  `${decision}, ${actor.split("@")[0]}, ${shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(createdAt)))}${reportVersion > 1 ? `, ${IepReportText.UPDATE} ${reportVersion}` : ""}`;

export const reportWeeksWritten = (snapshot: IepReportSnapshot) => new Set(snapshot.entries.map((entry) => entry.week_starting)).size;

export const periodLabel = (start: string, end: string) => `${shortDateLabel(start)} to ${shortDateLabel(end)} ${end.slice(0, 4)}`;

export function reportCell(item: IepReportItem, key: string): string {
  switch (key) {
    case ReportColumn.TYPE:
      return REPORT_TYPE_LABEL[item.report_type];
    case ReportColumn.PERIOD:
      return reportPeriodShort(item.period_start, item.period_end);
    case ReportColumn.SHARED:
      return item.published_at ? formatSchoolDateTime(item.published_at, SCHOOL_TIME_ZONE) : IepPublishText.NOT_SHARED_CELL;
    case ReportColumn.EVIDENCE:
      return item.is_stale ? IepReportText.STALE_FLAG : IepPeriodText.NONE;
    case ReportColumn.UPDATED:
      return shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(item.updated_at)));
    default:
      return "";
  }
}

// A report that stands in the way of building the period again: one in review, or approved with its evidence unchanged.
// The others (just generated, sent back, or out of date) can be built again.
export const reportBlocksGenerate = (item: Pick<IepReportItem, "status" | "is_stale">) =>
  item.status === IepReportStatus.COORDINATOR_REVIEW || item.status === IepReportStatus.DIRECTOR_REVIEW || (item.status === IepReportStatus.APPROVED && !item.is_stale);

// The review queues are for the coordinator and the director; others have only the students.
export const reviewStages = (permissions: readonly string[]): IepReviewStage[] => [
  ...(permissions.includes(Permission.IEP_MANAGE) ? [IepReviewStage.COORDINATOR] : []),
  ...(permissions.includes(Permission.IEP_APPROVE) ? [IepReviewStage.DIRECTOR] : []),
];

export const canReviewReports = (permissions: readonly string[]) => reviewStages(permissions).length > 0;

// Writing a report is for the teacher of the student and the manager of the unit; the server checks which students.
// Only the SE Teacher writes reports; the coordinator reviews them.
export const canWriteReports = (permissions: readonly string[]) => permissions.includes(Permission.IEP_WRITE);

export type OverviewColumn = { type: IepReportType; title: string; report: IepReportItem | null };

// The newest weekly report, monthly report, and semester one (a mid semester counts with the semester), for the overview.
export function latestByColumn(reports: readonly IepReportItem[]): OverviewColumn[] {
  const newest = (types: IepReportType[]) => [...reports].filter((item) => types.includes(item.report_type)).sort((a, b) => b.period_start.localeCompare(a.period_start))[0] ?? null;
  return [
    { type: IepReportType.WEEKLY, title: REPORT_TYPE_LABEL[IepReportType.WEEKLY], report: newest([IepReportType.WEEKLY]) },
    { type: IepReportType.MONTHLY, title: REPORT_TYPE_LABEL[IepReportType.MONTHLY], report: newest([IepReportType.MONTHLY]) },
    { type: IepReportType.SEMESTER, title: REPORT_TYPE_LABEL[IepReportType.SEMESTER], report: newest([IepReportType.MID_SEMESTER, IepReportType.SEMESTER]) },
  ];
}

// ---- Semester summaries

export type SummaryOption = { value: string; type: IepReportType; start: string; label: string; report: IepReportItem | null };

// The first days of the months of the school year, newest first, that are over and begin inside the year.
function monthStarts(year: AcademicYear, today: string): string[] {
  const starts: string[] = [];
  for (let month = `${year.start_date.slice(0, 7)}-01`; month <= today; month = `${addDays(`${month.slice(0, 7)}-28`, 4).slice(0, 7)}-01`) starts.push(month);
  return starts.filter((start) => start >= year.start_date && lastDayOf(start) < today).reverse();
}

const lastDayOf = (monthStart: string) => addDays(`${addDays(`${monthStart.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1);

// The monthly, mid semester and semester reports that can be made: the days of each are over. The report made already is kept, to build it again.
export function summaryOptions(year: AcademicYear | null, today: string, reports: readonly IepReportItem[]): SummaryOption[] {
  if (!year) return [];
  const made = (type: IepReportType, start: string) => reports.find((item) => item.report_type === type && item.period_start === start) ?? null;
  const months = monthStarts(year, today).map((start) => ({ value: `${IepReportType.MONTHLY}:${start}`, type: IepReportType.MONTHLY, start, label: `${REPORT_TYPE_LABEL[IepReportType.MONTHLY]}: ${monthYearLabel(start)}`, report: made(IepReportType.MONTHLY, start) }));
  const semesters = year.semesters.flatMap((semester) => {
    const parts: { type: IepReportType; end: string | null }[] = [
      { type: IepReportType.MID_SEMESTER, end: semester.half_end_date },
      { type: IepReportType.SEMESTER, end: semester.end_date },
    ];
    return parts
      .filter((part): part is { type: IepReportType; end: string } => part.end !== null && part.end < today)
      .map((part) => ({
        value: `${part.type}:${semester.start_date}`,
        type: part.type,
        start: semester.start_date,
        label: `${REPORT_TYPE_LABEL[part.type]} ${semester.position}: ${shortDateLabel(semester.start_date)} to ${shortDateLabel(part.end)}`,
        report: made(part.type, semester.start_date),
      }));
  });
  return [...months, ...semesters];
}
