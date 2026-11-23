import { IepEvidenceStateLabel, IepPlanText, IepWeekPanelText } from "#lib/constants/copy.ts";
import { IepEvidenceState, IepReportStatus } from "#lib/constants/iep.ts";
import { weekLabel } from "./iep-evidence.ts";
import { REPORT_STATUS_LABEL } from "./iep-report.ts";
import { PLAN_STATUS_LABEL, pickerChipLabel, planHasWeeks, type PickerWeek } from "./iep.ts";

// One week of the panel: its name and dates, what each of the plan, the evidence and the report says in words, and the plan to open.
// A week has the evidence line once its plan is ready or closed, and the report line once it has a report.
export type WeekPanelRow = {
  start: string;
  label: string;
  title: string;
  planId: string | null;
  lines: string[];
};

const isReportStatus = (status: string): status is IepReportStatus => Object.values(IepReportStatus).includes(status as IepReportStatus);

export function weekPanelRow(week: PickerWeek): WeekPanelRow {
  const plan = week.plan;
  const lines: string[] = [];
  if (!plan) lines.push(IepPlanText.NO_PLAN);
  else {
    lines.push(`${IepWeekPanelText.PLAN} ${PLAN_STATUS_LABEL[plan.plan_status]}`);
    if (planHasWeeks(plan.plan_status)) lines.push(`${IepWeekPanelText.EVIDENCE} ${EVIDENCE_STATE_LABEL_TEXT[plan.evidence_state]}`);
    if (plan.report && isReportStatus(plan.report.status)) lines.push(`${IepWeekPanelText.REPORT} ${REPORT_STATUS_LABEL[plan.report.status]}`);
  }
  return { start: week.start, label: pickerChipLabel(week), title: `${weekLabel(week.start)}. ${lines.join(". ")}`, planId: plan?.id ?? null, lines };
}

// The wording of the state of the evidence of a week.
const EVIDENCE_STATE_LABEL_TEXT: Record<IepEvidenceState, IepEvidenceStateLabel> = {
  [IepEvidenceState.NOT_STARTED]: IepEvidenceStateLabel.NOT_STARTED,
  [IepEvidenceState.DRAFT]: IepEvidenceStateLabel.DRAFT,
  [IepEvidenceState.SUBMITTED]: IepEvidenceStateLabel.SUBMITTED,
};

export const weekPanelRows = (weeks: readonly PickerWeek[]): WeekPanelRow[] => weeks.map(weekPanelRow);

