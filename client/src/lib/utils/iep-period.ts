import { IepCoverageReasonText, IepPeriodText } from "#lib/constants/copy.ts";
import { IepCoverageStatus, IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import type { IepCoverage, IepReportItem } from "#lib/validation/iep-report.ts";
import { weekWithNote } from "./iep-evidence.ts";
import { reportBlocksGenerate } from "./iep-report.ts";

// One period of the monthly or semester list: what the calendar asks for, and the report made for it, if any.
export type PeriodRow = { start: string; label: string; coverage: IepCoverage | null; report: IepReportItem | null };

export const SEMESTER_TYPES: readonly IepReportType[] = [IepReportType.MID_SEMESTER, IepReportType.SEMESTER];

const WRITTEN = [IepCoverageStatus.SUBMITTED, IepCoverageStatus.DRAFT, IepCoverageStatus.MISSING];
const OWED = [IepCoverageStatus.DRAFT, IepCoverageStatus.MISSING];

// How many weeks of the period were submitted of the weeks it asks for, and which weeks are still needed.
export function coverageCounts(coverage: IepCoverage | null) {
  const asked = coverage?.weeks.filter((week) => WRITTEN.includes(week.status)) ?? [];
  return { asked: asked.length, submitted: asked.filter((week) => week.status === IepCoverageStatus.SUBMITTED).length, owed: coverage?.weeks.filter((week) => OWED.includes(week.status)) ?? [] };
}

export function weeksCell(coverage: IepCoverage | null): string {
  if (!coverage) return IepPeriodText.NONE;
  const { asked, submitted } = coverageCounts(coverage);
  return asked === 0 ? IepPeriodText.NONE : `${submitted} ${IepPeriodText.OF} ${asked}`;
}

const NOT_ASKED: Partial<Record<IepCoverageStatus, IepCoverageReasonText>> = {
  [IepCoverageStatus.HOLIDAY]: IepCoverageReasonText.HOLIDAY,
  [IepCoverageStatus.EXCUSED]: IepCoverageReasonText.EXCUSED,
  [IepCoverageStatus.NO_GOAL]: IepCoverageReasonText.NO_GOAL,
  [IepCoverageStatus.NOT_READY]: IepCoverageReasonText.NOT_READY,
  [IepCoverageStatus.UPCOMING]: IepCoverageReasonText.UPCOMING,
};

// The weeks of the period that are not asked for, each with a reason, so a count of weeks that looks short can be explained.
export const notCounted = (coverage: IepCoverage | null) => coverage?.weeks.filter((week) => week.status in NOT_ASKED) ?? [];

// The short name of the week in a cell, the long one in a list that has the room and in the tooltip of the cell.
export const notCountedLabel = (week: IepCoverage["weeks"][number], full = false) => {
  const reason = NOT_ASKED[week.status];
  return weekWithNote(week.week_starting, week.status === IepCoverageStatus.HOLIDAY && week.note ? `${reason}, ${week.note}` : String(reason), full);
};

// A period that has not ended is still being written: its report cannot be made yet.
export const periodInProgress = (coverage: IepCoverage | null) => coverage !== null && !coverage.period_ended;

// A week still needed, with whether it was started.
export const owedLabel = (week: IepCoverage["weeks"][number], full = false) =>
  weekWithNote(week.week_starting, week.status === IepCoverageStatus.DRAFT ? IepPeriodText.WEEK_DRAFT : IepPeriodText.WEEK_MISSING, full);

// The coordinator's permission counts once the period is over and at least one week was written.
const goingOn = (row: PeriodRow) => row.coverage?.incomplete_allowance != null && row.coverage.period_ended && coverageCounts(row.coverage).submitted > 0;

// A report is built by the SE Teacher once every week the period asks for is submitted, or the coordinator allowed going on
// without them. Building it again needs a change in the evidence, and no review under way.
export const canGenerateRow = (row: PeriodRow, mayWrite: boolean) =>
  mayWrite && (row.coverage?.complete === true || goingOn(row)) && (row.report === null || (row.report.is_stale && !reportBlocksGenerate(row.report)));

// Only a report that was just built can be removed; the server also refuses one that was reviewed.
export const canDeleteReport = (report: IepReportItem | null, mayWrite: boolean) => mayWrite && report?.status === IepReportStatus.GENERATED;

// A weekly report is built from a submitted week, by someone who writes, unless one stands in the way.
export const canGenerateWeek = (report: IepReportItem | null, submitted: boolean, mayWrite: boolean) =>
  mayWrite && submitted && (report === null || (report.is_stale && !reportBlocksGenerate(report)));

// The coordinator allows going on before every week was written once the period is over, when at least one week was submitted,
// there is no permission yet, and a report is not already made, in review or up to date.
export const canAllowIncomplete = (row: PeriodRow, mayManage: boolean) => {
  const { owed, submitted } = coverageCounts(row.coverage);
  return (
    mayManage &&
    row.coverage?.period_ended === true &&
    row.coverage.incomplete_allowance === null &&
    owed.length > 0 &&
    submitted > 0 &&
    (row.report === null || (row.report.is_stale && !reportBlocksGenerate(row.report)))
  );
};

// A permission that stands can be taken back by the coordinator.
export const canTakeBackAllowance = (row: PeriodRow, mayManage: boolean) => mayManage && row.coverage?.incomplete_allowance != null;
