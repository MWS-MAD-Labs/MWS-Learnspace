import {
  IepPeriodText,
  IepPrintText,
  IepPublishText,
  IepReportColumnLabel,
  IepReportListText,
  IepReportStatusLabel,
  IepReportText,
  IepReportTypeLabel,
  IepReviewDecisionLabel,
  IepReviewQueueText,
} from "#lib/constants/copy.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { iepStudentReportsRoute } from "#lib/constants/routes.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { IepReportStatus, IepReportType, IepReviewDecision, IepReviewQueue, IepReviewStage } from "#lib/constants/iep.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import type { IepReport, IepReportItem, IepReportSnapshot } from "#lib/validation/iep-report.ts";
import { splitPoints } from "./points.ts";
import { formatSchoolDateTime, monthYearLabel, shortDateLabel, todayIn } from "./school-date.ts";

// How a sheet or a page of a report words itself: a week says "this week", a month or a semester says "this period".
export type ReportWords = { when: IepPrintText; progress: IepPrintText; observation: IepPrintText; addressed: IepPrintText; earlier: IepPrintText; strengths: IepPrintText };

// The words of the teacher about a month are its descriptive observation; those about a mid semester or a semester are its narrative summary.
export const reportWords = (type: IepReportType): ReportWords =>
  type === IepReportType.WEEKLY
    ? { when: IepPrintText.WEEK_DATE, progress: IepPrintText.PROGRESS, observation: IepPrintText.NARRATIVE, addressed: IepPrintText.GOALS_ADDRESSED, earlier: IepPrintText.EARLIER, strengths: IepPrintText.STRENGTHS }
    : { when: IepPrintText.PERIOD, progress: IepPrintText.PROGRESS_QUANTITATIVE, observation: type === IepReportType.MONTHLY ? IepPrintText.OBSERVATION : IepPrintText.NARRATIVE, addressed: IepPrintText.GOALS_ADDRESSED_PERIOD, earlier: IepPrintText.EARLIER_PERIOD, strengths: IepPrintText.STRENGTHS_PERIOD };

// Weeks, or anything with the week it belongs to, in the order they were lived and under the month the week starts in: the first month first.
export function groupWeeksByMonth<T extends { week_starting: string }>(items: readonly T[]): { month: string; title: string; items: T[] }[] {
  const months = new Map<string, T[]>();
  for (const item of [...items].sort((a, b) => a.week_starting.localeCompare(b.week_starting))) {
    const month = item.week_starting.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), item]);
  }
  return [...months.entries()].map(([month, entries]) => ({ month, title: monthYearLabel(`${month}-01`), items: entries }));
}

// The numbers of the sections of a report page, in the order they come: the progress, the narrative of a month or a semester when it is shown,
// the notes of the weeks, the photos, and the scoring guide. `next` is the number of the one that follows them.
export function reportSectionNumbers(snapshot: IepReportSnapshot, withNarrative: boolean) {
  let next = 1;
  const progress = next++;
  const narrative = withNarrative ? next++ : null;
  const notes = reportWeekNotes(snapshot).length > 0 ? next++ : null;
  const photos = reportPhotos(snapshot).length > 0 ? next++ : null;
  const guide = next++;
  return { progress, narrative, notes, photos, guide, next };
}

// What the printed sheet of a report reads: the staff and the family get the same sheet, from the report or from the copy for the family.
export type ReportSheet = Pick<IepReport, "class_label" | "se_teachers" | "report_type" | "period_start" | "period_end"> & { student: { full_name: string }; snapshot: IepReportSnapshot };

export const sheetOfReport = (report: IepReport): ReportSheet => ({ ...report, snapshot: report.current.snapshot });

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
  `${IepReportText.PREPARED_BY} ${generatedBy}, ${shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(generatedAt)))}${versionNumber > 1 ? `, ${IepReportText.UPDATE} ${versionNumber}` : ""}`;

// "1 week of notes", "3 weeks of notes".
export const weekNotes = (count: number) => `${count} ${count === 1 ? IepReportText.WEEK_NOTES_ONE : IepReportText.WEEK_NOTES_MANY}`;

export const goalCount = (count: number) => `${count} ${count === 1 ? IepReportText.GOAL_ONE : IepReportText.GOAL_MANY}`;

export type ReportEntry = IepReportSnapshot["entries"][number];
export type ReportGoalSection = { goal: IepReportSnapshot["goals"][number]; number: number; latest: ReportEntry; earlier: ReportEntry[] };

// A section for each goal that has evidence: the latest week stands for how it is going, the weeks before are kept apart.
export function reportGoalSections(snapshot: IepReportSnapshot): ReportGoalSection[] {
  // A report made before the numbers numbers its goals in the order it holds them.
  return snapshot.goals.flatMap((goal, index) => {
    const entries = snapshot.entries.filter((entry) => entry.goal_id === goal.goal_id).sort((a, b) => b.week_starting.localeCompare(a.week_starting));
    const [latest, ...earlier] = entries;
    return latest ? [{ goal, number: goal.goal_number ?? index + 1, latest, earlier }] : [];
  });
}

export type ReportLongGoal = NonNullable<IepReportSnapshot["goals"][number]["long_goal"]>;
export type ReportGoalGroup = { long: ReportLongGoal | null; sections: ReportGoalSection[] };

// The goals under the long term goal of the IEP of the semester they follow, the long term goals in the order of the IEP and the goals that
// follow none last. A report none of whose goals follows a short term goal is one group with no heading, as before.
export function reportGoalGroups(sections: ReportGoalSection[]): ReportGoalGroup[] {
  if (!sections.some((section) => section.goal.long_goal)) return sections.length > 0 ? [{ long: null, sections }] : [];
  const longs = new Map<string, ReportGoalGroup>();
  const loose: ReportGoalSection[] = [];
  for (const section of sections) {
    const long = section.goal.long_goal;
    if (!long) loose.push(section);
    else longs.set(long.id, { long, sections: [...(longs.get(long.id)?.sections ?? []), section] });
  }
  const ordered = [...longs.values()].sort((a, b) => Number(a.long!.number) - Number(b.long!.number));
  return loose.length > 0 ? [...ordered, { long: null, sections: loose }] : ordered;
}

// The tone of the name of a score: grey where it has not come yet, blue on its way, green once it is held.
export const scoreTone = (score: number): BadgeTone => (score <= 1 ? BadgeTone.NEUTRAL : score <= 3 ? BadgeTone.INFO : BadgeTone.SUCCESS);

// The score of a goal in each week it was written, the oldest week first: what a strip of scores draws.
export type GoalScore = { week: string; score: number };

export function goalScores(snapshot: IepReportSnapshot, goalId: string): GoalScore[] {
  return snapshot.entries
    .filter((entry) => entry.goal_id === goalId)
    .map((entry) => ({ week: entry.week_starting, score: entry.score }))
    .sort((a, b) => a.week.localeCompare(b.week));
}

// A text longer than this is cut to a few lines with a way to read the rest; a shorter one is shown whole.
export const CLAMP_CHARS = 180;
export const isClamped = (text: string, chars: number = CLAMP_CHARS) => text.trim().length > chars;

export type ReportWeekNotes = { week_starting: string; strengths: string; challenges: string; special_note: string | null; home_school_points: string[]; photos?: { attachment_id: string; name: string }[] };

// The photos of the report in the order of the weeks, oldest first, each with its week: the documentation of the period.
export const reportPhotos = (snapshot: IepReportSnapshot): { week_starting: string; attachment_id: string; name: string }[] =>
  [...reportWeekNotes(snapshot)].reverse().flatMap((week) => (week.photos ?? []).map((photo) => ({ week_starting: week.week_starting, ...photo })));

// The notes of each week of a report, the newest first. A report made before the notes were written once for the week has them in its
// entries, and the first entry of a week stands for it.
export function reportWeekNotes(snapshot: IepReportSnapshot): ReportWeekNotes[] {
  // Only the weeks of the days of the report: a week of another month is not shown in it.
  const inPeriod = (week: string) => week >= snapshot.period_start && week <= snapshot.period_end;
  if (snapshot.week_notes && snapshot.week_notes.length > 0) return snapshot.week_notes.filter((note) => inPeriod(note.week_starting)).sort((a, b) => b.week_starting.localeCompare(a.week_starting));
  const byWeek = new Map<string, ReportWeekNotes>();
  for (const entry of [...snapshot.entries].sort((a, b) => a.week_starting.localeCompare(b.week_starting))) {
    if (byWeek.has(entry.week_starting)) continue;
    byWeek.set(entry.week_starting, {
      week_starting: entry.week_starting,
      strengths: entry.strengths ?? "",
      challenges: entry.support_needs ?? "",
      special_note: null,
      home_school_points: splitPoints(entry.home_school_connection ?? ""),
    });
  }
  return [...byWeek.values()].filter((notes) => notes.strengths !== "" || notes.challenges !== "" || notes.home_school_points.length > 0).sort((a, b) => b.week_starting.localeCompare(a.week_starting));
}

// The segments of a score meter: filled up to the value, which is held inside the scale.
export const scoreSegments = (value: number, max: number): boolean[] => Array.from({ length: max }, (_, index) => index < Math.min(Math.max(value, 0), max));

// "10 Nov", with ", update 2" from the second version on: when a step of the trail was made, the person and the role being shown beside it.
export const trailMoment = (createdAt: string, reportVersion: number) =>
  `${shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(createdAt)))}${reportVersion > 1 ? `, ${IepReportText.UPDATE} ${reportVersion}` : ""}`;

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

// ---- The queue of a reviewer

export const REVIEW_QUEUE_COLUMNS: readonly TableColumn[] = [
  column(ReportColumn.STUDENT, IepReportColumnLabel.STUDENT),
  column(ReportColumn.TYPE, IepReportColumnLabel.TYPE),
  column(ReportColumn.PERIOD, IepReportColumnLabel.PERIOD),
  column(ReportColumn.STATUS, IepReportColumnLabel.STATUS),
  column(ReportColumn.UPDATED, IepReportColumnLabel.UPDATED),
];

export const REVIEW_QUEUE_LABEL: Record<IepReviewQueue, IepReviewQueueText> = {
  [IepReviewQueue.AWAITING]: IepReviewQueueText.AWAITING,
  [IepReviewQueue.REVISION_REQUESTED]: IepReviewQueueText.REVISION_REQUESTED,
  [IepReviewQueue.APPROVED]: IepReviewQueueText.APPROVED,
  [IepReviewQueue.ALL]: IepReviewQueueText.ALL,
};

export const REVIEW_QUEUE_EMPTY: Record<IepReviewQueue, IepReviewQueueText> = {
  [IepReviewQueue.AWAITING]: IepReviewQueueText.EMPTY_AWAITING,
  [IepReviewQueue.REVISION_REQUESTED]: IepReviewQueueText.EMPTY_REVISION_REQUESTED,
  [IepReviewQueue.APPROVED]: IepReviewQueueText.EMPTY_APPROVED,
  [IepReviewQueue.ALL]: IepReviewQueueText.EMPTY_ALL,
};

export const REVIEW_QUEUE_TABS = Object.values(IepReviewQueue).map((value) => ({ value, label: REVIEW_QUEUE_LABEL[value] }));

export const REVIEW_STAGE_LABEL: Record<IepReviewStage, IepReviewQueueText> = {
  [IepReviewStage.COORDINATOR]: IepReviewQueueText.STAGE_COORDINATOR,
  [IepReviewStage.DIRECTOR]: IepReviewQueueText.STAGE_DIRECTOR,
};

// The director never reviews a weekly report: it ends with the coordinator.
export const reviewTypeOptions = (stage: IepReviewStage) => REPORT_TYPE_OPTIONS.filter((option) => stage === IepReviewStage.COORDINATOR || option.value !== IepReportType.WEEKLY);

// The stage a reviewer opens on, the first they hold; null for someone who reviews nothing.
export const firstReviewStage = (permissions: readonly string[]): IepReviewStage | null => reviewStages(permissions)[0] ?? null;
