import {
  InterventionCriterionText,
  InterventionFrequencyText,
  InterventionSignalText,
  InterventionStatusText,
  InterventionStepText,
  InterventionText,
} from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import {
  MtssCriterion,
  MtssDirection,
  MtssFrequency,
  MtssInterventionStatus,
  MtssInterventionStep,
  MtssProgressMode,
  MtssSafetyFact,
  MtssSafetyOutcome,
  MtssSignal,
  MtssTier,
} from "#lib/constants/mtss.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import type { MtssGoalTemplate, MtssIntervention, StartInterventionBody } from "#lib/validation/mtss.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { addDays, isIsoDate, shortDateLabel, todayIn } from "./school-date.ts";

// What each tier asks of an intervention. The same as the server (server/src/constants/mtss-tier.ts), so the form offers only
// what the server accepts.
export type TierRule = {
  durations: readonly number[];
  frequencies: readonly MtssFrequency[];
  needsMeasure: boolean;
  minStrategies: number;
  needsSafetyScreen: boolean;
};

export const TIER_RULES: Record<MtssTier, TierRule> = {
  [MtssTier.TIER_1]: { durations: [2, 4, 6], frequencies: [MtssFrequency.BIWEEKLY, MtssFrequency.WEEKLY, MtssFrequency.TWICE_WEEKLY], needsMeasure: false, minStrategies: 0, needsSafetyScreen: false },
  [MtssTier.TIER_2]: { durations: [6, 8], frequencies: [MtssFrequency.WEEKLY, MtssFrequency.TWICE_WEEKLY], needsMeasure: true, minStrategies: 1, needsSafetyScreen: true },
  [MtssTier.TIER_3]: { durations: [4, 6], frequencies: [MtssFrequency.TWICE_WEEKLY, MtssFrequency.DAILY], needsMeasure: true, minStrategies: 1, needsSafetyScreen: true },
};

export const TIERS: readonly MtssTier[] = [MtssTier.TIER_1, MtssTier.TIER_2, MtssTier.TIER_3];

export const TIER_LABEL: Record<MtssTier, InterventionStepText> = {
  [MtssTier.TIER_1]: InterventionStepText.TIER_1,
  [MtssTier.TIER_2]: InterventionStepText.TIER_2,
  [MtssTier.TIER_3]: InterventionStepText.TIER_3,
};

export const TIER_ABOUT: Record<MtssTier, InterventionStepText> = {
  [MtssTier.TIER_1]: InterventionStepText.TIER_1_ABOUT,
  [MtssTier.TIER_2]: InterventionStepText.TIER_2_ABOUT,
  [MtssTier.TIER_3]: InterventionStepText.TIER_3_ABOUT,
};

export const STATUS_LABEL: Record<MtssInterventionStatus, InterventionStatusText> = {
  [MtssInterventionStatus.ACTIVE]: InterventionStatusText.ACTIVE,
  [MtssInterventionStatus.PAUSED]: InterventionStatusText.PAUSED,
  [MtssInterventionStatus.COMPLETED]: InterventionStatusText.COMPLETED,
};

export const STATUS_TONE: Record<MtssInterventionStatus, BadgeTone> = {
  [MtssInterventionStatus.ACTIVE]: BadgeTone.SUCCESS,
  [MtssInterventionStatus.PAUSED]: BadgeTone.WARNING,
  [MtssInterventionStatus.COMPLETED]: BadgeTone.NEUTRAL,
};

export const TIER_TONE: Record<MtssTier, BadgeTone> = {
  [MtssTier.TIER_1]: BadgeTone.INFO,
  [MtssTier.TIER_2]: BadgeTone.WARNING,
  [MtssTier.TIER_3]: BadgeTone.DANGER,
};

export const FREQUENCY_LABEL: Record<MtssFrequency, InterventionFrequencyText> = {
  [MtssFrequency.BIWEEKLY]: InterventionFrequencyText.BIWEEKLY,
  [MtssFrequency.WEEKLY]: InterventionFrequencyText.WEEKLY,
  [MtssFrequency.TWICE_WEEKLY]: InterventionFrequencyText.TWICE_WEEKLY,
  [MtssFrequency.DAILY]: InterventionFrequencyText.DAILY,
};

export const CRITERION_LABEL: Record<MtssCriterion, InterventionCriterionText> = {
  [MtssCriterion.TARGET_ONCE]: InterventionCriterionText.TARGET_ONCE,
  [MtssCriterion.TARGET_TWICE_IN_ROW]: InterventionCriterionText.TARGET_TWICE_IN_ROW,
  [MtssCriterion.TARGET_THREE_IN_ROW]: InterventionCriterionText.TARGET_THREE_IN_ROW,
  [MtssCriterion.TARGET_HELD_TWO_WEEKS]: InterventionCriterionText.TARGET_HELD_TWO_WEEKS,
  [MtssCriterion.CONSISTENT_TWICE_IN_ROW]: InterventionCriterionText.CONSISTENT_TWICE_IN_ROW,
  [MtssCriterion.CONSISTENT_THREE_IN_ROW]: InterventionCriterionText.CONSISTENT_THREE_IN_ROW,
};

export const SIGNAL_LABEL: Record<MtssSignal, InterventionSignalText> = {
  [MtssSignal.EMERGING]: InterventionSignalText.EMERGING,
  [MtssSignal.DEVELOPING]: InterventionSignalText.DEVELOPING,
  [MtssSignal.CONSISTENT]: InterventionSignalText.CONSISTENT,
};

export const SAFETY_FACTS: readonly MtssSafetyFact[] = Object.values(MtssSafetyFact);

export const FACT_TEXT: Record<MtssSafetyFact, InterventionStepText> = {
  [MtssSafetyFact.IMMEDIATE_DANGER]: InterventionStepText.FACT_DANGER,
  [MtssSafetyFact.SAFETY_CONCERN]: InterventionStepText.FACT_CONCERN,
  [MtssSafetyFact.SELF_HARM_OR_THREAT]: InterventionStepText.FACT_SELF_HARM,
  [MtssSafetyFact.MEDICAL_CONCERN]: InterventionStepText.FACT_MEDICAL,
  [MtssSafetyFact.DEVELOPMENTAL_NEED]: InterventionStepText.FACT_DEVELOPMENTAL,
  [MtssSafetyFact.FORMAL_REQUEST]: InterventionStepText.FACT_REQUEST,
};

export const OUTCOME_LABEL: Record<MtssSafetyOutcome, InterventionStepText> = {
  [MtssSafetyOutcome.CLEAR_FOR_MTSS]: InterventionStepText.OUTCOME_CLEAR_LABEL,
  [MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY]: InterventionStepText.OUTCOME_PARALLEL_LABEL,
  [MtssSafetyOutcome.STOP_AND_ESCALATE]: InterventionStepText.OUTCOME_STOP_LABEL,
};

export const OUTCOME_MEANING: Record<MtssSafetyOutcome, InterventionStepText> = {
  [MtssSafetyOutcome.CLEAR_FOR_MTSS]: InterventionStepText.OUTCOME_CLEAR,
  [MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY]: InterventionStepText.OUTCOME_PARALLEL,
  [MtssSafetyOutcome.STOP_AND_ESCALATE]: InterventionStepText.OUTCOME_STOP,
};

export const OUTCOME_TONE: Record<MtssSafetyOutcome, BadgeTone> = {
  [MtssSafetyOutcome.CLEAR_FOR_MTSS]: BadgeTone.SUCCESS,
  [MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY]: BadgeTone.WARNING,
  [MtssSafetyOutcome.STOP_AND_ESCALATE]: BadgeTone.DANGER,
};

// Where the facts send an intervention, as the server works it out.
export function outcomeOf(safety: Record<MtssSafetyFact, boolean>): MtssSafetyOutcome {
  if (safety[MtssSafetyFact.IMMEDIATE_DANGER] || safety[MtssSafetyFact.SAFETY_CONCERN] || safety[MtssSafetyFact.SELF_HARM_OR_THREAT] || safety[MtssSafetyFact.MEDICAL_CONCERN]) {
    return MtssSafetyOutcome.STOP_AND_ESCALATE;
  }
  if (safety[MtssSafetyFact.DEVELOPMENTAL_NEED] || safety[MtssSafetyFact.FORMAL_REQUEST]) return MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY;
  return MtssSafetyOutcome.CLEAR_FOR_MTSS;
}

export const INTERVENTION_COLUMNS: readonly TableColumn[] = [
  { key: "student", label: InterventionText.COLUMN_STUDENT },
  { key: "focus_area", label: InterventionText.COLUMN_AREA },
  { key: "tier", label: InterventionText.COLUMN_TIER },
  { key: "strategy", label: InterventionText.COLUMN_STRATEGY },
  { key: "owner", label: InterventionText.COLUMN_OWNER },
  { key: "status", label: InterventionText.COLUMN_STATUS },
  { key: "progress", label: InterventionText.COLUMN_PROGRESS },
  { key: "next_check_in", label: InterventionText.COLUMN_NEXT },
];

const levelOf = (value: number | MtssSignal | null, unit: string | null) =>
  value === null ? null : typeof value === "number" ? `${value}${unit ? ` ${unit}` : ""}` : SIGNAL_LABEL[value];

// Where the student stands: the baseline, the latest check-in and the target in its unit, or the levels of an observation goal.
export function progressLabel(item: Pick<MtssIntervention, "progress" | "goal">): string {
  const { baseline, latest, target } = item.progress;
  const unit = item.goal.mode === MtssProgressMode.QUANTITATIVE ? item.goal.unit : null;
  const parts = [
    baseline === null ? null : `${InterventionText.BASELINE} ${levelOf(baseline, null)}`,
    latest === null ? null : `${InterventionText.NOW} ${levelOf(latest, null)}`,
    target === null ? null : `${InterventionText.TARGET} ${levelOf(target, unit)}`,
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? InterventionText.NO_PROGRESS : parts.join(", ");
}

// A check-in that was due before today is overdue. An intervention that is not running has none due.
export const isOverdue = (due: string | null, today: string) => due !== null && due < today;
export const dueLabel = (due: string | null) => (due === null ? "" : shortDateLabel(due));

// The steps of the form for a tier. A tier is chosen before the safety step, so before it Tier 1 shows no safety step.
const ALL_STEPS: readonly { value: MtssInterventionStep; label: InterventionStepText }[] = [
  { value: MtssInterventionStep.STUDENT, label: InterventionStepText.STUDENT },
  { value: MtssInterventionStep.FOCUS_AREA, label: InterventionStepText.FOCUS_AREA },
  { value: MtssInterventionStep.TIER, label: InterventionStepText.TIER },
  { value: MtssInterventionStep.GOAL, label: InterventionStepText.GOAL },
  { value: MtssInterventionStep.STRATEGY, label: InterventionStepText.STRATEGY },
  { value: MtssInterventionStep.SCHEDULE, label: InterventionStepText.SCHEDULE },
  { value: MtssInterventionStep.SAFETY, label: InterventionStepText.SAFETY },
  { value: MtssInterventionStep.REVIEW, label: InterventionStepText.REVIEW },
];

export const stepsFor = (tier: MtssTier | null) => ALL_STEPS.filter((step) => step.value !== MtssInterventionStep.SAFETY || (tier !== null && TIER_RULES[tier].needsSafetyScreen));

// What is typed or chosen so far. Numbers are kept as typed.
export type InterventionForm = {
  student_id: string;
  focus_area_id: string;
  tier: MtssTier | null;
  goal_template_id: string;
  baseline_value: string;
  target_value: string;
  baseline_signal: MtssSignal | null;
  criterion: MtssCriterion | null;
  duration_weeks: number | null;
  frequency: MtssFrequency | null;
  // A custom schedule lasts any number of weeks and may start on an earlier day. An empty start date is today.
  custom_schedule: boolean;
  started_on: string;
  strategy_ids: string[];
  safety: Record<MtssSafetyFact, boolean>;
  pathway_reference: string;
};

export const emptyInterventionForm = (studentId = ""): InterventionForm => ({
  student_id: studentId,
  focus_area_id: "",
  tier: null,
  goal_template_id: "",
  baseline_value: "",
  target_value: "",
  baseline_signal: null,
  criterion: null,
  duration_weeks: null,
  frequency: null,
  custom_schedule: false,
  started_on: "",
  strategy_ids: [],
  safety: Object.fromEntries(SAFETY_FACTS.map((fact) => [fact, false])) as Record<MtssSafetyFact, boolean>,
  pathway_reference: "",
});

export type InterventionFormErrors = Partial<Record<"student" | "focus_area" | "tier" | "goal" | "criterion" | "baseline" | "target" | "level" | "strategies" | "duration" | "start" | "frequency" | "pathway", string>>;

export const hasErrors = (errors: InterventionFormErrors) => Object.keys(errors).length > 0;

// A number written as a decimal with at most two places, from nothing to the most the server takes.
export function parseNumber(text: string): number | null {
  const value = text.trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(value)) return null;
  const parsed = Number(value);
  return parsed <= LIMITS.MTSS_VALUE_MAX ? parsed : null;
}

const isNumber = (text: string) => parseNumber(text) !== null;

// What is wrong at a step, from the rules of the tier and what the goal measures. Review holds every step.
export function stepErrors(form: InterventionForm, step: MtssInterventionStep, goal: MtssGoalTemplate | null, today: string = todayIn(SCHOOL_TIME_ZONE)): InterventionFormErrors {
  const errors: InterventionFormErrors = {};
  const rule = form.tier === null ? null : TIER_RULES[form.tier];
  const all = step === MtssInterventionStep.REVIEW;
  if ((all || step === MtssInterventionStep.STUDENT) && form.student_id === "") errors.student = InterventionStepText.ERROR_STUDENT;
  if ((all || step === MtssInterventionStep.FOCUS_AREA) && form.focus_area_id === "") errors.focus_area = InterventionStepText.ERROR_AREA;
  if ((all || step === MtssInterventionStep.TIER) && form.tier === null) errors.tier = InterventionStepText.ERROR_TIER;
  if ((all || step === MtssInterventionStep.GOAL) && rule) Object.assign(errors, goalErrors(form, rule, goal));
  if ((all || step === MtssInterventionStep.STRATEGY) && rule && (form.strategy_ids.length < rule.minStrategies || form.strategy_ids.length > LIMITS.MTSS_STRATEGIES_MAX)) {
    errors.strategies = InterventionStepText.ERROR_STRATEGIES;
  }
  if ((all || step === MtssInterventionStep.SCHEDULE) && rule) {
    if (form.custom_schedule) {
      if (form.duration_weeks === null || !Number.isInteger(form.duration_weeks) || form.duration_weeks < 1 || form.duration_weeks > LIMITS.MTSS_CUSTOM_WEEKS_MAX) errors.duration = InterventionStepText.ERROR_CUSTOM_WEEKS;
      if (form.started_on !== "" && !startDateFits(form.started_on, today)) errors.start = InterventionStepText.ERROR_START_DATE;
    } else if (form.duration_weeks === null || !rule.durations.includes(form.duration_weeks)) errors.duration = InterventionStepText.ERROR_DURATION;
    if (form.frequency === null || !rule.frequencies.includes(form.frequency)) errors.frequency = InterventionStepText.ERROR_FREQUENCY;
  }
  if ((all || step === MtssInterventionStep.SAFETY) && rule?.needsSafetyScreen && form.pathway_reference.trim() !== "" && outcomeOf(form.safety) !== MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY) {
    errors.pathway = InterventionStepText.ERROR_PATHWAY;
  }
  return errors;
}

function goalErrors(form: InterventionForm, rule: TierRule, goal: MtssGoalTemplate | null): InterventionFormErrors {
  const errors: InterventionFormErrors = {};
  if (form.goal_template_id === "" || goal === null) {
    errors.goal = InterventionStepText.ERROR_GOAL;
    return errors;
  }
  if (form.criterion === null || !goal.criteria.includes(form.criterion)) errors.criterion = InterventionStepText.ERROR_CRITERION;
  if (goal.mode === MtssProgressMode.QUALITATIVE) {
    if (rule.needsMeasure && form.baseline_signal === null) errors.level = InterventionStepText.ERROR_LEVEL;
    return errors;
  }
  const baseline = form.baseline_value.trim();
  const target = form.target_value.trim();
  if (baseline === "" && target === "") {
    if (rule.needsMeasure) {
      errors.baseline = InterventionStepText.ERROR_NUMBER;
      errors.target = InterventionStepText.ERROR_NUMBER;
    }
    return errors;
  }
  if (baseline === "" || target === "") {
    if (baseline === "") errors.baseline = InterventionStepText.ERROR_MEASURE_BOTH;
    if (target === "") errors.target = InterventionStepText.ERROR_MEASURE_BOTH;
    return errors;
  }
  if (!isNumber(baseline)) errors.baseline = InterventionStepText.ERROR_NUMBER;
  if (!isNumber(target)) errors.target = InterventionStepText.ERROR_NUMBER;
  if (hasErrors(errors)) return errors;
  const lower = goal.direction === MtssDirection.LOWER_IS_BETTER;
  const better = lower ? parseNumber(target)! < parseNumber(baseline)! : parseNumber(target)! > parseNumber(baseline)!;
  if (!better) errors.target = lower ? InterventionStepText.ERROR_TARGET_LOWER : InterventionStepText.ERROR_TARGET_HIGHER;
  return errors;
}

// A start date is today or a day back, up to the most the server takes.
export function startDateFits(date: string, today: string): boolean {
  try {
    return isIsoDate(date) && date <= today && date >= addDays(today, -LIMITS.MTSS_START_BACKDATE_DAYS);
  } catch {
    // A day that does not exist, such as month 13, does not parse.
    return false;
  }
}

// A step can be gone to when it is behind the one the person is at, or ahead when every step before it is right.
export function canGoToStep(form: InterventionForm, goal: MtssGoalTemplate | null, from: MtssInterventionStep, to: MtssInterventionStep): boolean {
  const steps = stepsFor(form.tier).map((step) => step.value);
  const target = steps.indexOf(to);
  if (target < 0) return false;
  if (target <= steps.indexOf(from)) return true;
  if (form.tier !== null && TIER_RULES[form.tier].needsSafetyScreen && target > steps.indexOf(MtssInterventionStep.SAFETY) && outcomeOf(form.safety) === MtssSafetyOutcome.STOP_AND_ESCALATE) return false;
  return steps.slice(0, target).every((step) => !hasErrors(stepErrors(form, step, goal)));
}

// The request, from a form that has no errors.
export function interventionBody(form: InterventionForm, goal: MtssGoalTemplate): StartInterventionBody | null {
  if (form.tier === null || form.criterion === null || form.duration_weeks === null || form.frequency === null) return null;
  const quantitative = goal.mode === MtssProgressMode.QUANTITATIVE;
  const parallel = outcomeOf(form.safety) === MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY;
  return {
    student_id: form.student_id,
    focus_area_id: form.focus_area_id,
    tier: form.tier,
    goal_template_id: form.goal_template_id,
    baseline_value: quantitative ? parseNumber(form.baseline_value) : null,
    target_value: quantitative ? parseNumber(form.target_value) : null,
    baseline_signal: quantitative ? null : form.baseline_signal,
    criterion: form.criterion,
    duration_weeks: form.duration_weeks,
    frequency: form.frequency,
    custom_schedule: form.custom_schedule,
    started_on: form.custom_schedule && form.started_on !== "" ? form.started_on : null,
    strategy_ids: form.strategy_ids,
    safety: TIER_RULES[form.tier].needsSafetyScreen ? { ...form.safety, pathway_reference: parallel && form.pathway_reference.trim() !== "" ? form.pathway_reference.trim() : null } : null,
  };
}

// The day an intervention is reviewed: the day it starts and its duration.
export const reviewOn = (start: string, weeks: number) => addDays(start, weeks * 7);

// The day an intervention starts: the day typed for a custom schedule, otherwise today.
export const startsOn = (form: InterventionForm, today: string) => (form.custom_schedule && form.started_on !== "" ? form.started_on : today);

export const FREQUENCY_DAYS: Record<MtssFrequency, number> = {
  [MtssFrequency.BIWEEKLY]: 14,
  [MtssFrequency.WEEKLY]: 7,
  [MtssFrequency.TWICE_WEEKLY]: 4,
  [MtssFrequency.DAILY]: 1,
};

// The days a check-in falls due while the intervention lasts, from the day it starts, as the server spaces them.
export function checkInDates(start: string, weeks: number, frequency: MtssFrequency): string[] {
  const end = reviewOn(start, weeks);
  const dates: string[] = [];
  for (let day = addDays(start, FREQUENCY_DAYS[frequency]); day < end; day = addDays(day, FREQUENCY_DAYS[frequency])) dates.push(day);
  return dates;
}
