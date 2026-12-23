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

// One week of the picker: its name and dates, the one word for the stage it is at (plan, evidence, report), and everything in words.
export type WeekPanelRow = {
  start: string;
  label: string;
  title: string;
  planId: string | null;
  word: string;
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
  const base = { start: week.start, label: pickerChipLabel(week), planId: plan?.id ?? null };
  if (!plan) return { ...base, title: `${weekLabel(week.start)}. ${IepPlanText.NO_PLAN}`, word: IepPlanText.NO_PLAN, lines: [IepPlanText.NO_PLAN] };

  const lines = [`${IepWeekPanelText.PLAN} ${PLAN_STATUS_LABEL[plan.plan_status]}`];
  const hasWeeks = planHasWeeks(plan.plan_status);
  if (hasWeeks) lines.push(`${IepWeekPanelText.EVIDENCE} ${EVIDENCE_STATE_LABEL_TEXT[plan.evidence_state]}`);
  const report = plan.report && isReportStatus(plan.report.status) ? plan.report.status : null;
  if (report) lines.push(`${IepWeekPanelText.REPORT} ${REPORT_STATUS_LABEL[report]}`);

  const submitted = hasWeeks && plan.evidence_state === IepEvidenceState.SUBMITTED;
  // The word is the stage the week is at now.
  const word = report === IepReportStatus.APPROVED ? IepWeekPanelText.DONE : report || submitted ? IepWeekPanelText.REPORT : hasWeeks ? IepWeekPanelText.EVIDENCE : IepWeekPanelText.PLAN;
  return { ...base, title: `${weekLabel(week.start)}. ${lines.join(". ")}`, word, lines };
}
