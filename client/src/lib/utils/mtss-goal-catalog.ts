import { GoalCatalogText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { MtssCriterion, MtssDirection, MtssProgressMode, type MtssTier } from "#lib/constants/mtss.ts";
import type { GoalTemplateBody, MtssGoalTemplate } from "#lib/validation/mtss.ts";

// The criteria that count a number toward a target, and those that count an observation as consistent. A goal takes the ones of its mode.
export const CRITERIA_BY_MODE: Record<MtssProgressMode, readonly MtssCriterion[]> = {
  [MtssProgressMode.QUANTITATIVE]: [MtssCriterion.TARGET_ONCE, MtssCriterion.TARGET_TWICE_IN_ROW, MtssCriterion.TARGET_THREE_IN_ROW, MtssCriterion.TARGET_HELD_TWO_WEEKS],
  [MtssProgressMode.QUALITATIVE]: [MtssCriterion.CONSISTENT_TWICE_IN_ROW, MtssCriterion.CONSISTENT_THREE_IN_ROW],
};

// A goal as it is edited. The unit is typed, the rest chosen.
export type GoalForm = { focus_area_id: string; tiers: MtssTier[]; title: string; mode: MtssProgressMode | null; unit: string; direction: MtssDirection | null; criteria: MtssCriterion[] };

export const emptyGoalForm = (): GoalForm => ({ focus_area_id: "", tiers: [], title: "", mode: null, unit: "", direction: null, criteria: [] });

export const goalFormFrom = (goal: MtssGoalTemplate): GoalForm => ({
  focus_area_id: goal.focus_area.id,
  tiers: [...goal.tiers],
  title: goal.title,
  mode: goal.mode,
  unit: goal.unit ?? "",
  direction: goal.direction,
  criteria: [...goal.criteria],
});

export type GoalFormErrors = Partial<Record<"focus_area" | "tiers" | "title" | "mode" | "unit" | "direction" | "criteria", string>>;

// What is missing or wrong in a goal: a number needs a unit and a direction and an observation neither, and the criteria are those of its mode.
export function goalFormErrors(form: GoalForm): GoalFormErrors {
  const errors: GoalFormErrors = {};
  const mark = (key: keyof GoalFormErrors) => (errors[key] = GoalCatalogText.FORM_TITLE);
  if (form.focus_area_id === "") mark("focus_area");
  if (form.tiers.length === 0) mark("tiers");
  if (form.title.trim() === "" || form.title.trim().length > LIMITS.MTSS_GOAL_TITLE_MAX) mark("title");
  if (form.mode === null) {
    mark("mode");
    return errors;
  }
  if (form.mode === MtssProgressMode.QUANTITATIVE) {
    if (form.unit.trim() === "" || form.unit.trim().length > LIMITS.MTSS_UNIT_MAX) mark("unit");
    if (form.direction === null) mark("direction");
  }
  if (form.criteria.length === 0 || form.criteria.length > LIMITS.MTSS_GOAL_CRITERIA_MAX || !form.criteria.every((criterion) => CRITERIA_BY_MODE[form.mode!].includes(criterion))) mark("criteria");
  return errors;
}

export const hasGoalErrors = (errors: GoalFormErrors) => Object.keys(errors).length > 0;

// The request: an observation sends no unit and no direction.
export function goalBody(form: GoalForm): GoalTemplateBody | null {
  if (form.mode === null) return null;
  const quantitative = form.mode === MtssProgressMode.QUANTITATIVE;
  return {
    focus_area_id: form.focus_area_id,
    tiers: form.tiers,
    title: form.title.trim(),
    mode: form.mode,
    unit: quantitative ? form.unit.trim() : null,
    direction: quantitative ? form.direction : null,
    criteria: form.criteria,
  };
}

const same = (left: readonly string[], right: readonly string[]) => left.length === right.length && left.every((value) => right.includes(value));

// Whether the form differs from the goal it was opened from, so that Save is on only when it would change something.
export function goalChanged(form: GoalForm, goal: MtssGoalTemplate): boolean {
  const now = goalFormFrom(goal);
  return (
    form.focus_area_id !== now.focus_area_id ||
    form.title.trim() !== now.title ||
    form.mode !== now.mode ||
    form.unit.trim() !== now.unit ||
    form.direction !== now.direction ||
    !same(form.tiers, now.tiers) ||
    !same(form.criteria, now.criteria)
  );
}

// How a goal is measured, as the table says it.
export function measureText(goal: Pick<MtssGoalTemplate, "mode" | "unit" | "direction">): string {
  if (goal.mode === MtssProgressMode.QUALITATIVE) return GoalCatalogText.MEASURE_LEVEL;
  return `${GoalCatalogText.MEASURE_NUMBER}: ${goal.unit} (${goal.direction === MtssDirection.LOWER_IS_BETTER ? GoalCatalogText.LOWER : GoalCatalogText.HIGHER})`;
}
