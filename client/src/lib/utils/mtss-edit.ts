import { InterventionStepText } from "#lib/constants/copy.ts";
import { InterventionSection, MtssProgressMode, type MtssCriterion, type MtssFrequency } from "#lib/constants/mtss.ts";
import { TIER_RULES, emptyInterventionForm, parseNumber, sectionErrors, type InterventionForm, type InterventionFormErrors } from "./mtss-intervention.ts";
import type { MtssGoalTemplate, MtssIntervention, UpdateInterventionBody } from "#lib/validation/mtss.ts";

// What can be changed in an intervention that runs: the target, how it counts as met, how often a check-in is due and the
// strategies. The target is typed as a number is, so it is kept as text.
export type InterventionEditForm = { target: string; criterion: MtssCriterion; frequency: MtssFrequency; strategy_ids: string[] };

export const editFormFrom = (intervention: MtssIntervention): InterventionEditForm => ({
  target: intervention.target_value === null ? "" : String(intervention.target_value),
  criterion: intervention.criterion,
  frequency: intervention.frequency,
  strategy_ids: intervention.strategies.map((strategy) => strategy.id),
});

// The target is only there to change when there is a baseline to compare it with.
export const canEditTarget = (intervention: MtssIntervention) => intervention.goal.mode === MtssProgressMode.QUANTITATIVE && intervention.baseline.value !== null;

// The same rules as when it was started, applied to what may still change: the baseline, the goal and the tier stay as they are.
export function editErrors(form: InterventionEditForm, intervention: MtssIntervention, goal: MtssGoalTemplate): InterventionFormErrors {
  const asStarted: InterventionForm = {
    ...emptyInterventionForm(intervention.student.id),
    focus_area_id: intervention.focus_area.id,
    tier: intervention.tier,
    goal_template_id: intervention.goal.template_id,
    baseline_value: intervention.baseline.value === null ? "" : String(intervention.baseline.value),
    target_value: form.target,
    baseline_signal: intervention.baseline.signal,
    criterion: form.criterion,
    frequency: form.frequency,
    strategy_ids: form.strategy_ids,
  };
  const errors = { ...sectionErrors(asStarted, InterventionSection.GOAL, goal), ...sectionErrors(asStarted, InterventionSection.STRATEGY, goal) };
  if (!TIER_RULES[intervention.tier].frequencies.includes(form.frequency)) errors.frequency = InterventionStepText.ERROR_FREQUENCY;
  return errors;
}

const same = (left: readonly string[], right: readonly string[]) => left.length === right.length && left.every((id) => right.includes(id));

// Whether anything differs from what the intervention is now, so that Save is on only when it would change something.
export function hasEditChanges(form: InterventionEditForm, intervention: MtssIntervention): boolean {
  const now = editFormFrom(intervention);
  return parseNumber(form.target) !== parseNumber(now.target) || form.criterion !== now.criterion || form.frequency !== now.frequency || !same(form.strategy_ids, now.strategy_ids);
}

export function editBody(form: InterventionEditForm, intervention: MtssIntervention): UpdateInterventionBody {
  return {
    target_value: canEditTarget(intervention) ? parseNumber(form.target) : null,
    criterion: form.criterion,
    frequency: form.frequency,
    strategy_ids: form.strategy_ids,
    expected_version: intervention.version,
  };
}
