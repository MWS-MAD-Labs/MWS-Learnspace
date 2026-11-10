import { IepPeriodText } from "#lib/constants/copy.ts";
import { IepCoverageStatus, IepReportType } from "#lib/constants/iep.ts";
import type { IepCoverage, IepReportItem } from "#lib/validation/iep-report.ts";
import { weekLabel } from "./iep-evidence.ts";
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

// A week still needed, with whether it was started.
export const owedLabel = (week: IepCoverage["weeks"][number]) =>
  `${weekLabel(week.week_starting)}: ${week.status === IepCoverageStatus.DRAFT ? IepPeriodText.WEEK_DRAFT : IepPeriodText.WEEK_MISSING}`;

// A report is built once every week the period asks for is submitted, by someone who writes, unless one stands in the way.
export const canGenerateRow = (row: PeriodRow, mayWrite: boolean) => mayWrite && row.coverage?.complete === true && (row.report === null || !reportBlocksGenerate(row.report));

// A weekly report is built from a submitted week, by someone who writes, unless one stands in the way.
export const canGenerateWeek = (report: IepReportItem | null, submitted: boolean, mayWrite: boolean) => mayWrite && submitted && (report === null || !reportBlocksGenerate(report));
