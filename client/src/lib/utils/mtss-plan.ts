import { InterventionHistoryText } from "#lib/constants/copy.ts";
import { MtssChangeAction, MtssFrequency, MtssInterventionStatus, MtssNextStep, MtssOutcome, MtssPauseReason, MtssTier, PlanStatus } from "#lib/constants/mtss.ts";
import type { MtssCheckIn, MtssIntervention } from "#lib/validation/mtss.ts";
import { NEXT_STEP_TEXT, OUTCOME_TEXT, PAUSE_REASON_LABEL } from "./mtss-action.ts";
import { addDays } from "./school-date.ts";

// Days between two check-ins, as the server counts them. Twice a week is every four days.
export const FREQUENCY_DAYS: Record<MtssFrequency, number> = {
  [MtssFrequency.BIWEEKLY]: 14,
  [MtssFrequency.WEEKLY]: 7,
  [MtssFrequency.TWICE_WEEKLY]: 4,
  [MtssFrequency.DAILY]: 1,
};

// The check-ins that have to be done before a goal can be called met, by tier.
export const GOAL_MET_CHECK_INS: Record<MtssTier, number> = { [MtssTier.TIER_1]: 1, [MtssTier.TIER_2]: 3, [MtssTier.TIER_3]: 4 };

export type PlanRow = { key: string; due: string; status: PlanStatus; checkIn: MtssCheckIn | null };

// The check-ins of an intervention as a plan: each one that was written beside the day it was due, and the next few that are
// still to come. A check-in is due one frequency after the last one, after the start, or after the day it was resumed, so a late
// one moves the next. Only a running intervention has check-ins to come.
export function checkInPlan(intervention: MtssIntervention, checkIns: readonly MtssCheckIn[], today: string, upcomingMax = 3): { rows: PlanRow[]; more: number } {
  const step = FREQUENCY_DAYS[intervention.frequency];
  const rows: PlanRow[] = [];
  let last = intervention.started_on;
  for (const checkIn of [...checkIns].sort((left, right) => left.date.localeCompare(right.date))) {
    rows.push({ key: checkIn.id, due: addDays(last, step), status: checkIn.performed ? PlanStatus.DONE : PlanStatus.SKIPPED, checkIn });
    last = checkIn.date;
  }
  if (intervention.status !== MtssInterventionStatus.ACTIVE) return { rows, more: 0 };
  // A pause is not a late check-in: after a resume the next one counts from the day it was resumed, if that is after the last.
  if (intervention.resumed_on && intervention.resumed_on > last) last = intervention.resumed_on;
  const coming: string[] = [];
  for (let day = addDays(last, step); day <= intervention.review_on; day = addDays(day, step)) coming.push(day);
  coming.slice(0, upcomingMax).forEach((due, index) => {
    const status = index === 0 && due < today ? PlanStatus.OVERDUE : index === 0 && due === today ? PlanStatus.DUE : PlanStatus.UPCOMING;
    rows.push({ key: `due-${due}`, due, status, checkIn: null });
  });
  return { rows, more: Math.max(coming.length - upcomingMax, 0) };
}

const isValue = <T extends string>(values: Record<string, T>, value: string | null): value is T => value !== null && Object.values(values).includes(value as T);

// One change as a line a person reads. The check-ins have their own table, so they are left out of the history.
export function historyLine(action: MtssChangeAction, reason: string | null): string | null {
  switch (action) {
    case MtssChangeAction.STARTED:
      return InterventionHistoryText.STARTED;
    case MtssChangeAction.EDITED:
      return InterventionHistoryText.EDITED;
    case MtssChangeAction.PAUSED:
      return isValue(MtssPauseReason, reason) ? `${InterventionHistoryText.PAUSED}: ${PAUSE_REASON_LABEL[reason]}` : InterventionHistoryText.PAUSED;
    case MtssChangeAction.RESUMED:
      return InterventionHistoryText.RESUMED;
    case MtssChangeAction.ENDED:
      return isValue(MtssOutcome, reason) ? `${InterventionHistoryText.ENDED}: ${OUTCOME_TEXT[reason]}` : InterventionHistoryText.ENDED;
    case MtssChangeAction.OWNER_CHANGED:
      return reason ? `${InterventionHistoryText.OWNER_CHANGED} ${reason}` : InterventionHistoryText.OWNER_CHANGED_PLAIN;
    default:
      return null;
  }
}

export const nextStepText = (step: MtssNextStep) => NEXT_STEP_TEXT[step];
