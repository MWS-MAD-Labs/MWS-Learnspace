import { MtssAreaText, MtssDecisionCopy, MtssDecisionStatusText, MtssDecisionText, MtssOutcomeText, MtssStatusText, MtssText, MtssTierText, MtssWizardText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { MtssArea, MtssCaseStatus, MtssCaseStep, MtssDecisionStatus, MtssDecisionType, MtssSafetyFact, MtssSafetyOutcome, MtssTab, MtssTier } from "#lib/constants/mtss.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import type { MtssCase, MtssCaseUpdateBody, MtssOpenCaseBody, MtssProposeBody, MtssStrategy, MtssStrategyBody } from "#lib/validation/mtss.ts";
import { addDays, shortDateLabel } from "./school-date.ts";

export const AREA_LABEL: Record<MtssArea, MtssAreaText> = {
  [MtssArea.LITERACY]: MtssAreaText.LITERACY,
  [MtssArea.MATHEMATICS]: MtssAreaText.MATHEMATICS,
  [MtssArea.INDONESIAN]: MtssAreaText.INDONESIAN,
  [MtssArea.ENGLISH]: MtssAreaText.ENGLISH,
  [MtssArea.BEHAVIOR]: MtssAreaText.BEHAVIOR,
  [MtssArea.SEL]: MtssAreaText.SEL,
  [MtssArea.ATTENDANCE]: MtssAreaText.ATTENDANCE,
  [MtssArea.OTHER]: MtssAreaText.OTHER,
};

export const TIER_LABEL: Record<MtssTier, MtssTierText> = {
  [MtssTier.TIER_1]: MtssTierText.TIER_1,
  [MtssTier.TIER_2]: MtssTierText.TIER_2,
  [MtssTier.TIER_3]: MtssTierText.TIER_3,
};

export const STATUS_LABEL: Record<MtssCaseStatus, MtssStatusText> = {
  [MtssCaseStatus.INTAKE]: MtssStatusText.INTAKE,
  [MtssCaseStatus.DATA_REVIEW]: MtssStatusText.DATA_REVIEW,
  [MtssCaseStatus.PLANNING]: MtssStatusText.PLANNING,
  [MtssCaseStatus.ACTIVE]: MtssStatusText.ACTIVE,
  [MtssCaseStatus.UNDER_REVIEW]: MtssStatusText.UNDER_REVIEW,
  [MtssCaseStatus.MONITORING]: MtssStatusText.MONITORING,
  [MtssCaseStatus.CLOSED]: MtssStatusText.CLOSED,
};

export const STATUS_TONE: Record<MtssCaseStatus, BadgeTone> = {
  [MtssCaseStatus.INTAKE]: BadgeTone.INFO,
  [MtssCaseStatus.DATA_REVIEW]: BadgeTone.INFO,
  [MtssCaseStatus.PLANNING]: BadgeTone.INFO,
  [MtssCaseStatus.ACTIVE]: BadgeTone.SUCCESS,
  [MtssCaseStatus.UNDER_REVIEW]: BadgeTone.WARNING,
  [MtssCaseStatus.MONITORING]: BadgeTone.PRIMARY,
  [MtssCaseStatus.CLOSED]: BadgeTone.NEUTRAL,
};

export const OUTCOME_LABEL: Record<MtssSafetyOutcome, MtssOutcomeText> = {
  [MtssSafetyOutcome.CLEAR_FOR_MTSS]: MtssOutcomeText.CLEAR_FOR_MTSS,
  [MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY]: MtssOutcomeText.PARALLEL_FORMAL_PATHWAY,
  [MtssSafetyOutcome.STOP_AND_ESCALATE]: MtssOutcomeText.STOP_AND_ESCALATE,
};

export const OUTCOME_TONE: Record<MtssSafetyOutcome, BadgeTone> = {
  [MtssSafetyOutcome.CLEAR_FOR_MTSS]: BadgeTone.SUCCESS,
  [MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY]: BadgeTone.WARNING,
  [MtssSafetyOutcome.STOP_AND_ESCALATE]: BadgeTone.DANGER,
};

export const OUTCOME_MEANING: Record<MtssSafetyOutcome, MtssText> = {
  [MtssSafetyOutcome.CLEAR_FOR_MTSS]: MtssText.OUTCOME_CLEAR,
  [MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY]: MtssText.OUTCOME_PARALLEL,
  [MtssSafetyOutcome.STOP_AND_ESCALATE]: MtssText.OUTCOME_STOP,
};

export const areaOptions = Object.values(MtssArea).map((value) => ({ value, label: AREA_LABEL[value] }));
export const tierOptions = Object.values(MtssTier).map((value) => ({ value, label: TIER_LABEL[value] }));

// The views a person has: cases and strategies for anyone who may read MTSS, and the decisions that wait for a manager. None for anyone else.
export function mtssTabs(permissions: readonly string[]) {
  if (!permissions.includes(Permission.MTSS_READ)) return [];
  return [
    { value: MtssTab.CASES, label: MtssText.TAB_CASES },
    { value: MtssTab.STRATEGIES, label: MtssText.TAB_STRATEGIES },
    ...(permissions.includes(Permission.MTSS_MANAGE) ? [{ value: MtssTab.DECISIONS, label: MtssDecisionCopy.TAB }] : []),
  ];
}

// Who may open a case: a teacher who writes MTSS, or a manager. The server decides which students.
export const canOpenCase = (permissions: readonly string[]) => permissions.includes(Permission.MTSS_WRITE) || permissions.includes(Permission.MTSS_MANAGE);
// Who keeps the library: managers.
export const canKeepStrategies = (permissions: readonly string[]) => permissions.includes(Permission.MTSS_MANAGE);

export enum CaseColumn {
  STUDENT = "student",
  CASE = "case",
  AREAS = "areas",
  STATUS = "status",
  TIER = "tier",
  LEAD = "lead",
  OPENED = "opened",
}

export const CASE_COLUMNS: readonly TableColumn[] = [
  { key: CaseColumn.STUDENT, label: MtssText.COLUMN_STUDENT },
  { key: CaseColumn.CASE, label: MtssText.COLUMN_CASE },
  { key: CaseColumn.AREAS, label: MtssText.COLUMN_AREAS },
  { key: CaseColumn.STATUS, label: MtssText.COLUMN_STATUS },
  { key: CaseColumn.TIER, label: MtssText.COLUMN_TIER },
  { key: CaseColumn.LEAD, label: MtssText.COLUMN_LEAD },
  { key: CaseColumn.OPENED, label: MtssText.COLUMN_OPENED },
];

export const openedLabel = (item: Pick<MtssCase, "opened_at">) => shortDateLabel(item.opened_at.slice(0, 10));

export enum StrategyColumn {
  NAME = "name",
  TIERS = "tiers",
  AREAS = "areas",
  DURATION = "duration",
  GROUP = "group",
  ACTIVE = "active",
  ACTIONS = "actions",
}

export const strategyColumns = (keeper: boolean): readonly TableColumn[] => [
  { key: StrategyColumn.NAME, label: MtssText.COLUMN_NAME },
  { key: StrategyColumn.TIERS, label: MtssText.COLUMN_TIERS },
  { key: StrategyColumn.AREAS, label: MtssText.COLUMN_AREAS },
  { key: StrategyColumn.DURATION, label: MtssText.COLUMN_DURATION },
  { key: StrategyColumn.GROUP, label: MtssText.COLUMN_GROUP },
  ...(keeper ? [{ key: StrategyColumn.ACTIVE, label: MtssText.COLUMN_ACTIVE }] : []),
  { key: StrategyColumn.ACTIONS, label: MtssText.COLUMN_ACTIONS },
];

export const durationLabel = (strategy: Pick<MtssStrategy, "duration_minutes">) => (strategy.duration_minutes === null ? null : `${strategy.duration_minutes} ${MtssText.MINUTES}`);

// Points are written one to a line. Blank lines go, and each line is trimmed.
export const pointsOf = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");

export const tagsOf = (text: string): string[] =>
  [...new Set(text.split(",").map((tag) => tag.trim().toLowerCase()).filter((tag) => tag !== ""))];

// The form of a strategy: texts the person types, turned to the body only when it is sent.
export type StrategyForm = {
  name: string;
  overview: string;
  how_it_works: string;
  tiers: MtssTier[];
  areas: MtssArea[];
  best_for: string;
  steps: string;
  materials: string;
  duration: string;
  group_friendly: boolean;
  tags: string;
};

export const emptyStrategyForm = (): StrategyForm => ({ name: "", overview: "", how_it_works: "", tiers: [], areas: [], best_for: "", steps: "", materials: "", duration: "", group_friendly: false, tags: "" });

export const toStrategyForm = (strategy: MtssStrategy): StrategyForm => ({
  name: strategy.name,
  overview: strategy.overview,
  how_it_works: strategy.how_it_works,
  tiers: [...strategy.tiers],
  areas: [...strategy.areas],
  best_for: strategy.best_for.join("\n"),
  steps: strategy.steps.join("\n"),
  materials: strategy.materials.join("\n"),
  duration: strategy.duration_minutes === null ? "" : String(strategy.duration_minutes),
  group_friendly: strategy.group_friendly,
  tags: strategy.tags.join(", "),
});

export type StrategyFormErrors = Partial<Record<"name" | "overview" | "how_it_works" | "tiers" | "areas" | "best_for" | "steps" | "materials" | "duration" | "tags", MtssText>>;

const pointsBad = (text: string) => {
  const points = pointsOf(text);
  return points.length > LIMITS.MTSS_STRATEGY_POINTS_MAX || points.some((point) => point.length > LIMITS.MTSS_STRATEGY_POINT_MAX);
};

// The same rules as the server, which keeps the last word.
export function strategyFormErrors(form: StrategyForm): StrategyFormErrors {
  const errors: StrategyFormErrors = {};
  if (form.name.trim() === "") errors.name = MtssText.ERROR_NAME;
  if (form.overview.trim() === "") errors.overview = MtssText.ERROR_OVERVIEW;
  if (form.how_it_works.trim() === "") errors.how_it_works = MtssText.ERROR_HOW;
  if (form.tiers.length === 0) errors.tiers = MtssText.ERROR_TIERS;
  if (form.areas.length === 0 || form.areas.length > LIMITS.MTSS_CASE_AREAS_MAX) errors.areas = MtssText.ERROR_STRATEGY_AREAS;
  if (pointsBad(form.best_for)) errors.best_for = MtssText.ERROR_POINTS;
  if (pointsBad(form.steps)) errors.steps = MtssText.ERROR_POINTS;
  if (pointsBad(form.materials)) errors.materials = MtssText.ERROR_POINTS;
  if (form.duration.trim() !== "") {
    const minutes = Number(form.duration);
    if (!Number.isInteger(minutes) || minutes < LIMITS.MTSS_STRATEGY_MINUTES_MIN || minutes > LIMITS.MTSS_STRATEGY_MINUTES_MAX) errors.duration = MtssText.ERROR_DURATION;
  }
  const tags = tagsOf(form.tags);
  if (tags.length > LIMITS.MTSS_STRATEGY_TAGS_MAX || tags.some((tag) => tag.length > LIMITS.MTSS_STRATEGY_TAG_MAX)) errors.tags = MtssText.ERROR_TAGS;
  return errors;
}

export const hasErrors = (errors: object) => Object.keys(errors).length > 0;

export function strategyBody(form: StrategyForm): MtssStrategyBody {
  return {
    name: form.name.trim(),
    overview: form.overview.trim(),
    how_it_works: form.how_it_works.trim(),
    tiers: form.tiers,
    areas: form.areas,
    best_for: pointsOf(form.best_for),
    steps: pointsOf(form.steps),
    materials: pointsOf(form.materials),
    duration_minutes: form.duration.trim() === "" ? null : Number(form.duration),
    group_friendly: form.group_friendly,
    tags: tagsOf(form.tags),
  };
}

export type CaseForm = {
  student_id: string;
  areas: MtssArea[];
  concern: string;
  strengths: string;
  student_voice: string;
  family_input: string;
  safety: Record<MtssSafetyFact, boolean>;
  pathway_reference: string;
};

export const emptyCaseForm = (): CaseForm => ({
  student_id: "",
  areas: [],
  concern: "",
  strengths: "",
  student_voice: "",
  family_input: "",
  safety: {
    [MtssSafetyFact.IMMEDIATE_DANGER]: false,
    [MtssSafetyFact.SAFEGUARDING]: false,
    [MtssSafetyFact.SELF_HARM_OR_THREAT]: false,
    [MtssSafetyFact.MEDICAL_CONCERN]: false,
    [MtssSafetyFact.DEVELOPMENTAL_NEED]: false,
    [MtssSafetyFact.FORMAL_REQUEST]: false,
  },
  pathway_reference: "",
});

export const toCaseForm = (item: MtssCase): Pick<CaseForm, "areas" | "concern" | "strengths" | "student_voice" | "family_input"> => ({
  areas: [...item.areas],
  concern: item.concern,
  strengths: item.strengths,
  student_voice: item.student_voice ?? "",
  family_input: item.family_input ?? "",
});

// What the facts mean, as the server judges them: danger, child protection, self-harm or a threat, or a medical concern stop
// the case; a developmental need or a formal request runs beside it. Shown at once; the server decides.
export function outcomeOf(safety: Record<MtssSafetyFact, boolean>): MtssSafetyOutcome {
  if (safety[MtssSafetyFact.IMMEDIATE_DANGER] || safety[MtssSafetyFact.SAFEGUARDING] || safety[MtssSafetyFact.SELF_HARM_OR_THREAT] || safety[MtssSafetyFact.MEDICAL_CONCERN]) {
    return MtssSafetyOutcome.STOP_AND_ESCALATE;
  }
  if (safety[MtssSafetyFact.DEVELOPMENTAL_NEED] || safety[MtssSafetyFact.FORMAL_REQUEST]) return MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY;
  return MtssSafetyOutcome.CLEAR_FOR_MTSS;
}

export type CaseFormErrors = Partial<Record<"student_id" | "areas" | "concern" | "strengths" | "pathway_reference", MtssText>>;

// `withStudent` is for the form that opens a case; editing one keeps its student.
export function caseFormErrors(form: CaseForm, withStudent: boolean): CaseFormErrors {
  const errors: CaseFormErrors = {};
  if (withStudent && form.student_id === "") errors.student_id = MtssText.ERROR_STUDENT;
  if (form.areas.length === 0 || form.areas.length > LIMITS.MTSS_CASE_AREAS_MAX) errors.areas = MtssText.ERROR_AREAS;
  if (form.concern.trim() === "") errors.concern = MtssText.ERROR_CONCERN;
  if (form.strengths.trim() === "") errors.strengths = MtssText.ERROR_STRENGTHS;
  if (withStudent && form.pathway_reference.trim() !== "" && outcomeOf(form.safety) !== MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY) errors.pathway_reference = MtssText.ERROR_PATHWAY;
  return errors;
}

const optional = (text: string) => (text.trim() === "" ? null : text.trim());

export function openCaseBody(form: CaseForm): MtssOpenCaseBody {
  return {
    student_id: form.student_id,
    areas: form.areas,
    concern: form.concern.trim(),
    strengths: form.strengths.trim(),
    student_voice: optional(form.student_voice),
    family_input: optional(form.family_input),
    safety: { ...form.safety, pathway_reference: outcomeOf(form.safety) === MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY ? optional(form.pathway_reference) : null },
  };
}

export function caseUpdateBody(form: Pick<CaseForm, "areas" | "concern" | "strengths" | "student_voice" | "family_input">, version: number): MtssCaseUpdateBody {
  return { areas: form.areas, concern: form.concern.trim(), strengths: form.strengths.trim(), student_voice: optional(form.student_voice), family_input: optional(form.family_input), expected_version: version };
}

export const SAFETY_FACTS: readonly MtssSafetyFact[] = Object.values(MtssSafetyFact);

export const DECISION_LABEL: Record<MtssDecisionType, MtssDecisionText> = {
  [MtssDecisionType.CONTINUE_TIER_1]: MtssDecisionText.CONTINUE_TIER_1,
  [MtssDecisionType.START_TARGETED]: MtssDecisionText.START_TARGETED,
  [MtssDecisionType.CHANGE_SUPPORT]: MtssDecisionText.CHANGE_SUPPORT,
  [MtssDecisionType.INTENSIFY]: MtssDecisionText.INTENSIFY,
  [MtssDecisionType.FADE]: MtssDecisionText.FADE,
  [MtssDecisionType.CLOSE]: MtssDecisionText.CLOSE,
};

export const DECISION_STATUS_LABEL: Record<MtssDecisionStatus, MtssDecisionStatusText> = {
  [MtssDecisionStatus.PROPOSED]: MtssDecisionStatusText.PROPOSED,
  [MtssDecisionStatus.APPROVED]: MtssDecisionStatusText.APPROVED,
  [MtssDecisionStatus.REJECTED]: MtssDecisionStatusText.REJECTED,
  [MtssDecisionStatus.WITHDRAWN]: MtssDecisionStatusText.WITHDRAWN,
};

export const DECISION_STATUS_TONE: Record<MtssDecisionStatus, BadgeTone> = {
  [MtssDecisionStatus.PROPOSED]: BadgeTone.WARNING,
  [MtssDecisionStatus.APPROVED]: BadgeTone.SUCCESS,
  [MtssDecisionStatus.REJECTED]: BadgeTone.DANGER,
  [MtssDecisionStatus.WITHDRAWN]: BadgeTone.NEUTRAL,
};

// Where a decision leaves a case, from the tier it is at now (null: not decided). Same table as the server; null when it does not fit.
export function decisionResult(type: MtssDecisionType, tier: MtssTier | null): { tier: MtssTier | null; status: MtssCaseStatus } | null {
  switch (type) {
    case MtssDecisionType.CONTINUE_TIER_1:
      return tier === null || tier === MtssTier.TIER_1 ? { tier: MtssTier.TIER_1, status: MtssCaseStatus.MONITORING } : null;
    case MtssDecisionType.START_TARGETED:
      return tier === null || tier === MtssTier.TIER_1 ? { tier: MtssTier.TIER_2, status: MtssCaseStatus.PLANNING } : null;
    case MtssDecisionType.CHANGE_SUPPORT:
      return tier === MtssTier.TIER_2 || tier === MtssTier.TIER_3 ? { tier, status: MtssCaseStatus.PLANNING } : null;
    case MtssDecisionType.INTENSIFY:
      return tier === null || tier === MtssTier.TIER_1 || tier === MtssTier.TIER_2 ? { tier: MtssTier.TIER_3, status: MtssCaseStatus.PLANNING } : null;
    case MtssDecisionType.FADE:
      if (tier === MtssTier.TIER_3) return { tier: MtssTier.TIER_2, status: MtssCaseStatus.MONITORING };
      if (tier === MtssTier.TIER_2) return { tier: MtssTier.TIER_1, status: MtssCaseStatus.MONITORING };
      return null;
    case MtssDecisionType.CLOSE:
      return { tier, status: MtssCaseStatus.CLOSED };
  }
}

// The decisions a team may propose for a case at this tier.
export const decisionOptions = (tier: MtssTier | null) =>
  Object.values(MtssDecisionType)
    .filter((type) => decisionResult(type, tier) !== null)
    .map((type) => ({ value: type, label: DECISION_LABEL[type] }));

// "Tier 1 to Tier 2, Planning" for a proposal, so the person sees what approval does.
export function decisionEffect(type: MtssDecisionType, tier: MtssTier | null): string {
  const result = decisionResult(type, tier);
  if (!result) return "";
  const from = tier ? TIER_LABEL[tier] : MtssDecisionCopy.NOT_DECIDED;
  const to = result.tier ? TIER_LABEL[result.tier] : MtssDecisionCopy.NOT_DECIDED;
  return from === to ? STATUS_LABEL[result.status] : `${from} ${MtssDecisionCopy.FROM_TO} ${to}, ${STATUS_LABEL[result.status]}`;
}

export const REVIEW_DAYS_MAX = LIMITS.MTSS_REVIEW_DAYS_MAX;
export const earliestReview = (today: string) => addDays(today, 1);
export const latestReview = (today: string) => addDays(today, REVIEW_DAYS_MAX);

export type ProposeForm = { type: MtssDecisionType | ""; rationale: string; review: string; closure: string };

export const emptyProposeForm = (): ProposeForm => ({ type: "", rationale: "", review: "", closure: "" });

export type ProposeErrors = Partial<Record<"type" | "rationale" | "review" | "closure", MtssDecisionCopy>>;

// The same rules as the server: a type, why, a review day after today (none when closing), and a reason when closing.
export function proposeErrors(form: ProposeForm, today: string): ProposeErrors {
  const errors: ProposeErrors = {};
  if (form.type === "") errors.type = MtssDecisionCopy.ERROR_TYPE;
  if (form.rationale.trim() === "") errors.rationale = MtssDecisionCopy.ERROR_RATIONALE;
  if (form.type === MtssDecisionType.CLOSE) {
    if (form.closure.trim() === "") errors.closure = MtssDecisionCopy.ERROR_CLOSURE;
  } else if (form.type !== "") {
    if (form.review === "" || form.review <= today) errors.review = MtssDecisionCopy.ERROR_REVIEW;
    else if (form.review > latestReview(today)) errors.review = MtssDecisionCopy.ERROR_REVIEW_FAR;
  }
  return errors;
}

export function proposeBody(form: ProposeForm): MtssProposeBody | null {
  if (form.type === "") return null;
  const closing = form.type === MtssDecisionType.CLOSE;
  return { type: form.type, rationale: form.rationale.trim(), next_review_at: closing ? null : form.review, closure_reason: closing ? form.closure.trim() : null };
}

export enum DecisionColumn {
  STUDENT = "student",
  TYPE = "type",
  PROPOSED_BY = "proposed_by",
  PROPOSED = "proposed",
  STATUS = "status",
}

export const DECISION_COLUMNS: readonly TableColumn[] = [
  { key: DecisionColumn.STUDENT, label: MtssDecisionCopy.COLUMN_STUDENT },
  { key: DecisionColumn.TYPE, label: MtssDecisionCopy.COLUMN_TYPE },
  { key: DecisionColumn.PROPOSED_BY, label: MtssDecisionCopy.COLUMN_PROPOSED_BY },
  { key: DecisionColumn.PROPOSED, label: MtssDecisionCopy.COLUMN_PROPOSED },
  { key: DecisionColumn.STATUS, label: MtssDecisionCopy.COLUMN_STATUS },
];

export const dayLabel = (iso: string) => shortDateLabel(iso.slice(0, 10));

// The steps of the form that opens a case.
export const CASE_STEPS: readonly { value: MtssCaseStep; label: MtssWizardText }[] = [
  { value: MtssCaseStep.STUDENT, label: MtssWizardText.STEP_STUDENT },
  { value: MtssCaseStep.CONCERN, label: MtssWizardText.STEP_CONCERN },
  { value: MtssCaseStep.SAFETY, label: MtssWizardText.STEP_SAFETY },
  { value: MtssCaseStep.REVIEW, label: MtssWizardText.STEP_REVIEW },
];

export const stepIndex = (step: MtssCaseStep) => CASE_STEPS.findIndex((entry) => entry.value === step);

// What must be right before a step is left, from the rules of the whole form: the student, then the intake, then the pathway
// reference. Review holds them all.
export function stepErrors(form: CaseForm, step: MtssCaseStep): CaseFormErrors {
  const all = caseFormErrors(form, true);
  switch (step) {
    case MtssCaseStep.STUDENT:
      return all.student_id ? { student_id: all.student_id } : {};
    case MtssCaseStep.CONCERN: {
      const { areas, concern, strengths } = all;
      return { ...(areas ? { areas } : {}), ...(concern ? { concern } : {}), ...(strengths ? { strengths } : {}) };
    }
    case MtssCaseStep.SAFETY:
      return all.pathway_reference ? { pathway_reference: all.pathway_reference } : {};
    case MtssCaseStep.REVIEW:
      return all;
  }
}

// A step can be gone to when it is behind the one the person is at, or the next one with everything before it right.
export function canGoToStep(form: CaseForm, from: MtssCaseStep, to: MtssCaseStep): boolean {
  const target = stepIndex(to);
  if (target <= stepIndex(from)) return true;
  if (target > stepIndex(MtssCaseStep.SAFETY) && outcomeOf(form.safety) === MtssSafetyOutcome.STOP_AND_ESCALATE) return false;
  return CASE_STEPS.slice(0, target).every((entry) => !hasErrors(stepErrors(form, entry.value)));
}
