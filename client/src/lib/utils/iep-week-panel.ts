import { IepEvidenceStateLabel, IepPlanText, IepWeekPanelText } from "#lib/constants/copy.ts";
import { IepEvidenceState, IepReportStatus } from "#lib/constants/iep.ts";
import { weekLabel } from "./iep-evidence.ts";
import { REPORT_STATUS_LABEL } from "./iep-report.ts";
import { PLAN_STATUS_LABEL, pickerChipLabel, planHasWeeks, type PickerWeek } from "./iep.ts";

// How far a stage of a week has come: not at all, begun, or done.
export enum StageLevel {
  NONE = "none",
  HALF = "half",
  FULL = "full",
}

// How a week stands as a whole: no plan, on its way, or finished with its report approved.
export enum WeekProgress {
  EMPTY = "empty",
  GOING = "going",
  DONE = "done",
}

// One week of the rail: its name and dates, the three stages it goes through (plan, evidence, report) as levels, the one word for the
// stage it is at, and everything in words for the tooltip and a reader that does not see the bars.
export type WeekPanelRow = {
  start: string;
  label: string;
  title: string;
  planId: string | null;
  stages: [StageLevel, StageLevel, StageLevel];
  word: string;
  progress: WeekProgress;
  // The number of the week in its month, for the small square of the closed rail.
  number: string;
  lines: string[];
};

const isReportStatus = (status: string): status is IepReportStatus => Object.values(IepReportStatus).includes(status as IepReportStatus);

const EVIDENCE_STATE_LABEL_TEXT: Record<IepEvidenceState, IepEvidenceStateLabel> = {
  [IepEvidenceState.NOT_STARTED]: IepEvidenceStateLabel.NOT_STARTED,
  [IepEvidenceState.DRAFT]: IepEvidenceStateLabel.DRAFT,
  [IepEvidenceState.SUBMITTED]: IepEvidenceStateLabel.SUBMITTED,
};

export function weekPanelRow(week: PickerWeek): WeekPanelRow {
  const plan = week.plan;
  const base = { start: week.start, label: pickerChipLabel(week), planId: plan?.id ?? null, number: `W${week.weekNumber}` };
  if (!plan) return { ...base, title: `${weekLabel(week.start)}. ${IepPlanText.NO_PLAN}`, stages: [StageLevel.NONE, StageLevel.NONE, StageLevel.NONE], word: IepPlanText.NO_PLAN, progress: WeekProgress.EMPTY, lines: [IepPlanText.NO_PLAN] };

  const lines = [`${IepWeekPanelText.PLAN} ${PLAN_STATUS_LABEL[plan.plan_status]}`];
  const hasWeeks = planHasWeeks(plan.plan_status);
  if (hasWeeks) lines.push(`${IepWeekPanelText.EVIDENCE} ${EVIDENCE_STATE_LABEL_TEXT[plan.evidence_state]}`);
  const report = plan.report && isReportStatus(plan.report.status) ? plan.report.status : null;
  if (report) lines.push(`${IepWeekPanelText.REPORT} ${REPORT_STATUS_LABEL[report]}`);

  const planLevel = hasWeeks ? StageLevel.FULL : StageLevel.HALF;
  const evidenceLevel = !hasWeeks ? StageLevel.NONE : plan.evidence_state === IepEvidenceState.SUBMITTED ? StageLevel.FULL : plan.evidence_state === IepEvidenceState.DRAFT ? StageLevel.HALF : StageLevel.NONE;
  const reportLevel = report === null ? StageLevel.NONE : report === IepReportStatus.APPROVED ? StageLevel.FULL : StageLevel.HALF;
  const done = reportLevel === StageLevel.FULL;
  // The word is the stage the week is at now.
  const word = done ? IepWeekPanelText.DONE : report || evidenceLevel === StageLevel.FULL ? IepWeekPanelText.REPORT : hasWeeks ? IepWeekPanelText.EVIDENCE : IepWeekPanelText.PLAN;
  return { ...base, title: `${weekLabel(week.start)}. ${lines.join(". ")}`, stages: [planLevel, evidenceLevel, reportLevel], word, progress: done ? WeekProgress.DONE : WeekProgress.GOING, lines };
}

export const weekPanelRows = (weeks: readonly PickerWeek[]): WeekPanelRow[] => weeks.map(weekPanelRow);

