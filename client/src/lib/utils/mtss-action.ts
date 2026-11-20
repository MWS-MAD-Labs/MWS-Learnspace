import { NextStepText, OutcomeText, PauseReasonText } from "#lib/constants/copy.ts";
import { MtssInterventionStatus, MtssNextStep, MtssOutcome, MtssPauseReason } from "#lib/constants/mtss.ts";
import { Permission } from "#lib/constants/permissions.ts";
import type { MtssIntervention } from "#lib/validation/mtss.ts";

export const PAUSE_REASON_LABEL: Record<MtssPauseReason, PauseReasonText> = {
  [MtssPauseReason.STUDENT_ABSENT_LONG]: PauseReasonText.STUDENT_ABSENT_LONG,
  [MtssPauseReason.SCHOOL_BREAK]: PauseReasonText.SCHOOL_BREAK,
  [MtssPauseReason.WAITING_FOR_TEAM]: PauseReasonText.WAITING_FOR_TEAM,
  [MtssPauseReason.OTHER]: PauseReasonText.OTHER,
};

export const OUTCOME_TEXT: Record<MtssOutcome, OutcomeText> = {
  [MtssOutcome.GOAL_MET]: OutcomeText.GOAL_MET,
  [MtssOutcome.PARTIAL_PROGRESS]: OutcomeText.PARTIAL_PROGRESS,
  [MtssOutcome.NO_PROGRESS]: OutcomeText.NO_PROGRESS,
  [MtssOutcome.STUDENT_LEFT]: OutcomeText.STUDENT_LEFT,
  [MtssOutcome.NO_LONGER_NEEDED]: OutcomeText.NO_LONGER_NEEDED,
};

export const NEXT_STEP_TEXT: Record<MtssNextStep, NextStepText> = {
  [MtssNextStep.FADE]: NextStepText.FADE,
  [MtssNextStep.CONTINUE_SAME_SUPPORT]: NextStepText.CONTINUE_SAME_SUPPORT,
  [MtssNextStep.INTENSIFY]: NextStepText.INTENSIFY,
  [MtssNextStep.CLOSE]: NextStepText.CLOSE,
};

// Which changes an intervention offers the person: the server says who may change or end it (its owner and managers), and a
// running or paused one only. Changing the owner is for a manager, and not for one that has ended.
export function interventionActions(intervention: MtssIntervention, permissions: readonly string[]) {
  const running = intervention.status === MtssInterventionStatus.ACTIVE;
  const paused = intervention.status === MtssInterventionStatus.PAUSED;
  return {
    pause: intervention.can_edit && running,
    resume: intervention.can_edit && paused,
    edit: intervention.can_edit && (running || paused),
    end: intervention.can_end && (running || paused),
    owner: permissions.includes(Permission.MTSS_MANAGE) && (running || paused),
  };
}

export const hasActions = (actions: ReturnType<typeof interventionActions>) => actions.pause || actions.resume || actions.edit || actions.end || actions.owner;
