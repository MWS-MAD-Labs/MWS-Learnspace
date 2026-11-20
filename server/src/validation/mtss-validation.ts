import { z } from "zod";
import { MtssActiveFilter, MtssErrorMessage, MtssPeopleRole } from "../constants/mtss";
import { RosterValidation } from "./roster-validation";
import { LIMITS } from "../constants/limits";
import {
  MtssArea,
  MtssCaseStatus,
  MtssCriterion,
  MtssDecisionStatus,
  MtssDecisionType,
  MtssDirection,
  MtssFrequency,
  MtssInterventionStatus,
  MtssNextStep,
  MtssOutcome,
  MtssPauseReason,
  MtssProgressMode,
  MtssSignal,
  MtssSkipReason,
  MtssTier,
  MtssWeeklyFocus,
  TeacherRole,
} from "../generated/prisma/client";
import { keyOf } from "../utils/mtss-focus-area";

const id = () => z.uuid(MtssErrorMessage.INVALID_ID);
const text = (max: number) => z.string().trim().min(1).max(max);
const version = () => z.number({ error: MtssErrorMessage.INVALID_VERSION }).int().positive();

const wholeNumber = (message: string, min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);

const unique = <T>(values: readonly T[]) => new Set(values).size === values.length;

const area = () => z.enum(MtssArea, { error: MtssErrorMessage.INVALID_AREA });
const tier = () => z.enum(MtssTier, { error: MtssErrorMessage.INVALID_TIER });
const areas = () => z.array(area()).min(1).max(LIMITS.MTSS_CASE_AREAS_MAX).refine(unique, MtssErrorMessage.DUPLICATE_VALUE);

// Points of a strategy: none to ten, one line each.
const points = () =>
  z
    .array(text(LIMITS.MTSS_STRATEGY_POINT_MAX).refine((point) => !/[\r\n]/.test(point), MtssErrorMessage.POINT_ONE_LINE))
    .max(LIMITS.MTSS_STRATEGY_POINTS_MAX);

const page = () => ({
  page: wholeNumber(MtssErrorMessage.INVALID_PAGE, 1, 1_000_000).default(1),
  size: wholeNumber(MtssErrorMessage.INVALID_PAGE_SIZE, 1, LIMITS.MTSS_PAGE_SIZE_MAX).default(LIMITS.MTSS_PAGE_SIZE_DEFAULT),
});

const strategyFields = {
  name: text(LIMITS.MTSS_STRATEGY_NAME_MAX),
  overview: text(LIMITS.MTSS_STRATEGY_TEXT_MAX),
  how_it_works: text(LIMITS.MTSS_STRATEGY_TEXT_MAX),
  tiers: z.array(tier()).min(1).max(3).refine(unique, MtssErrorMessage.DUPLICATE_VALUE),
  focus_area_ids: z.array(id()).min(1).max(LIMITS.MTSS_STRATEGY_FOCUS_AREAS_MAX).refine(unique, MtssErrorMessage.DUPLICATE_VALUE),
  best_for: points().default([]),
  steps: points().default([]),
  materials: points().default([]),
  duration_minutes: z.number().int().min(LIMITS.MTSS_STRATEGY_MINUTES_MIN).max(LIMITS.MTSS_STRATEGY_MINUTES_MAX).nullable().default(null),
  group_friendly: z.boolean(),
  tags: z
    .array(z.string().trim().toLowerCase().min(1).max(LIMITS.MTSS_STRATEGY_TAG_MAX))
    .max(LIMITS.MTSS_STRATEGY_TAGS_MAX)
    .refine(unique, MtssErrorMessage.DUPLICATE_VALUE)
    .default([]),
};

const caseFields = {
  areas: areas(),
  concern: text(LIMITS.MTSS_CASE_TEXT_MAX),
  strengths: text(LIMITS.MTSS_CASE_TEXT_MAX),
  student_voice: text(LIMITS.MTSS_CASE_TEXT_MAX).nullable().default(null),
  family_input: text(LIMITS.MTSS_CASE_TEXT_MAX).nullable().default(null),
};

const date = () => z.string({ error: MtssErrorMessage.INVALID_DATE }).regex(/^\d{4}-\d{2}-\d{2}$/, MtssErrorMessage.INVALID_DATE);

const personId = () => z.string().trim().min(1).max(64);

// A focus area rule: one or more conditions on a teaching assignment. A job position or a subject is written in any case and spacing.
const key = (max: number) => z.string().trim().min(1).max(max).transform(keyOf);
const rule = () =>
  z
    .object({
      subject_key: key(LIMITS.SUBJECT_NAME_MAX).nullable().default(null),
      job_position: key(LIMITS.JOB_POSITION_MAX).nullable().default(null),
      role: z.enum(TeacherRole).nullable().default(null),
    })
    .strict()
    .refine((value) => value.subject_key !== null || value.job_position !== null || value.role !== null, MtssErrorMessage.RULE_NEEDS_CONDITION);

const rules = () =>
  z
    .array(rule())
    .max(LIMITS.MTSS_FOCUS_AREA_RULES_MAX)
    .refine((items) => new Set(items.map((item) => JSON.stringify([item.subject_key, item.job_position, item.role]))).size === items.length, MtssErrorMessage.RULE_DUPLICATE);

const focusAreaFields = { name: text(LIMITS.MTSS_FOCUS_AREA_NAME_MAX), is_universal: z.boolean().default(false), rules: rules() };

const QUANTITATIVE_CRITERIA = [MtssCriterion.TARGET_ONCE, MtssCriterion.TARGET_TWICE_IN_ROW, MtssCriterion.TARGET_THREE_IN_ROW, MtssCriterion.TARGET_HELD_TWO_WEEKS] as const;
const QUALITATIVE_CRITERIA = [MtssCriterion.CONSISTENT_TWICE_IN_ROW, MtssCriterion.CONSISTENT_THREE_IN_ROW] as const;

// The criteria that fit each mode, as the server counts them from the check-ins.
export const CRITERIA_BY_MODE: Record<MtssProgressMode, readonly MtssCriterion[]> = {
  [MtssProgressMode.QUANTITATIVE]: QUANTITATIVE_CRITERIA,
  [MtssProgressMode.QUALITATIVE]: QUALITATIVE_CRITERIA,
};

const goalShape = {
  focus_area_id: id(),
  tiers: z.array(tier()).min(1).max(3).refine(unique, MtssErrorMessage.DUPLICATE_VALUE),
  title: text(LIMITS.MTSS_GOAL_TITLE_MAX),
  mode: z.enum(MtssProgressMode, { error: MtssErrorMessage.INVALID_MODE }),
  unit: text(LIMITS.MTSS_GOAL_UNIT_MAX).nullable().default(null),
  direction: z.enum(MtssDirection, { error: MtssErrorMessage.INVALID_DIRECTION }).nullable().default(null),
  criteria: z.array(z.enum(MtssCriterion, { error: MtssErrorMessage.INVALID_CRITERION })).min(1).max(LIMITS.MTSS_GOAL_CRITERIA_MAX).refine(unique, MtssErrorMessage.DUPLICATE_VALUE),
};

// A number comes with a unit and a direction and counts toward a target; an observation has neither and counts consistency.
const goalFits = (value: { mode: MtssProgressMode; unit: string | null; direction: MtssDirection | null; criteria: MtssCriterion[] }, context: z.RefinementCtx) => {
  const quantitative = value.mode === MtssProgressMode.QUANTITATIVE;
  const fitsMeasure = quantitative ? value.unit !== null && value.direction !== null : value.unit === null && value.direction === null;
  const fitsCriteria = value.criteria.every((criterion) => CRITERIA_BY_MODE[value.mode].includes(criterion));
  if (!fitsMeasure || !fitsCriteria) context.addIssue({ code: "custom", message: quantitative ? MtssErrorMessage.GOAL_MODE_QUANTITATIVE : MtssErrorMessage.GOAL_MODE_QUALITATIVE });
};

const measure = () => z.number().min(0).max(LIMITS.MTSS_VALUE_MAX);
const strategyIds = () => z.array(id()).max(3).refine(unique, MtssErrorMessage.DUPLICATE_VALUE);

// What a check-in says. Which of the value, the signal and the reasons fit is worked out against the intervention and its mode.
const checkInFields = {
  performed: z.boolean(),
  skip_reason: z.enum(MtssSkipReason, { error: MtssErrorMessage.INVALID_SKIP_REASON }).nullable().default(null),
  value: measure().nullable().default(null),
  signal: z.enum(MtssSignal, { error: MtssErrorMessage.INVALID_SIGNAL }).nullable().default(null),
  note: text(LIMITS.MTSS_CHECK_IN_NOTE_MAX).nullable().default(null),
  weekly_focus: z.enum(MtssWeeklyFocus, { error: MtssErrorMessage.INVALID_WEEKLY_FOCUS }).nullable().default(null),
};

const safetyFacts = z
  .object({
    immediate_danger: z.boolean(),
    safeguarding: z.boolean(),
    self_harm_or_threat: z.boolean(),
    medical_concern: z.boolean(),
    developmental_need: z.boolean(),
    formal_request: z.boolean(),
    pathway_reference: text(LIMITS.MTSS_PATHWAY_REFERENCE_MAX).nullable().default(null),
  })
.strict();

export class MtssValidation {
  static readonly PARAMS = z.object({ id: id() }).strict();

  static readonly STRATEGY_QUERY = z
    .object({
      tier: tier().optional(),
      focus_area_id: id().optional(),
      // Also the strategies of a universal focus area, which fit every area. For choosing a strategy for an intervention.
      include_universal: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
      is_active: z.enum(MtssActiveFilter, { error: MtssErrorMessage.INVALID_ACTIVE }).default(MtssActiveFilter.TRUE),
      search: z.string().trim().max(LIMITS.MTSS_SEARCH_MAX).optional(),
      ...page(),
    })
    .strict();

  static readonly STRATEGY = z.object(strategyFields).strict();

  static readonly STRATEGY_UPDATE = z.object({ ...strategyFields, expected_version: version() }).strict();

  static readonly STRATEGY_ACTIVE = z.object({ is_active: z.boolean(), expected_version: version() }).strict();

  static readonly FOCUS_AREA_QUERY = z
    .object({ is_active: z.enum(MtssActiveFilter, { error: MtssErrorMessage.INVALID_ACTIVE }).default(MtssActiveFilter.TRUE) })
    .strict();

  static readonly FOCUS_AREA = z.object(focusAreaFields).strict();

  static readonly FOCUS_AREA_UPDATE = z.object({ ...focusAreaFields, expected_version: version() }).strict();

  static readonly FOCUS_AREA_ACTIVE = z.object({ is_active: z.boolean(), expected_version: version() }).strict();

  // The focus areas the person may make an intervention for in one class.
  static readonly ALLOWED_QUERY = z.object({ class_id: z.uuid(MtssErrorMessage.INVALID_CLASS_ID) }).strict();

  static readonly GOAL_TEMPLATE_QUERY = z
    .object({
      focus_area_id: id().optional(),
      tier: tier().optional(),
      is_active: z.enum(MtssActiveFilter, { error: MtssErrorMessage.INVALID_ACTIVE }).default(MtssActiveFilter.TRUE),
      ...page(),
    })
    .strict();

  static readonly INTERVENTION_OPTIONS_QUERY = z.object({ class_id: z.uuid(MtssErrorMessage.INVALID_CLASS_ID) }).strict();

  static readonly INTERVENTION_QUERY = z
    .object({
      class_id: z.uuid(MtssErrorMessage.INVALID_CLASS_ID).optional(),
      student_id: id().optional(),
      focus_area_id: id().optional(),
      tier: tier().optional(),
      status: z.enum(MtssInterventionStatus, { error: MtssErrorMessage.INVALID_INTERVENTION_STATUS }).optional(),
      ...page(),
    })
    .strict();

  // A baseline and a target are numbers for a number goal; an observation goal has a baseline level. Which fits is worked out
  // against the goal, and whether they are required against the tier.
  static readonly INTERVENTION = z
    .object({
      student_id: id(),
      focus_area_id: id(),
      tier: tier(),
      goal_template_id: id(),
      baseline_value: measure().nullable().default(null),
      target_value: measure().nullable().default(null),
      baseline_signal: z.enum(MtssSignal, { error: MtssErrorMessage.INVALID_SIGNAL }).nullable().default(null),
      criterion: z.enum(MtssCriterion, { error: MtssErrorMessage.INVALID_CRITERION }),
      duration_weeks: z.number().int().min(1).max(52),
      frequency: z.enum(MtssFrequency, { error: MtssErrorMessage.INVALID_FREQUENCY }),
      // A custom schedule may last any number of weeks and start on an earlier day.
      custom_schedule: z.boolean({ error: MtssErrorMessage.INVALID_CUSTOM_SCHEDULE }).default(false),
      started_on: date().nullable().default(null),
      strategy_ids: strategyIds().default([]),
      safety: safetyFacts.nullable().default(null),
    })
    .strict();

  static readonly INTERVENTION_UPDATE = z
    .object({
      target_value: measure().nullable().default(null),
      criterion: z.enum(MtssCriterion, { error: MtssErrorMessage.INVALID_CRITERION }),
      frequency: z.enum(MtssFrequency, { error: MtssErrorMessage.INVALID_FREQUENCY }),
      strategy_ids: strategyIds().default([]),
      expected_version: version(),
    })
    .strict();

  static readonly INTERVENTION_PAUSE = z
    .object({ reason: z.enum(MtssPauseReason, { error: MtssErrorMessage.INVALID_PAUSE_REASON }), expected_version: version() })
    .strict();

  static readonly INTERVENTION_RESUME = z.object({ expected_version: version() }).strict();

  static readonly INTERVENTION_END = z
    .object({
      outcome: z.enum(MtssOutcome, { error: MtssErrorMessage.INVALID_OUTCOME }),
      next_step: z.enum(MtssNextStep, { error: MtssErrorMessage.INVALID_NEXT_STEP }),
      expected_version: version(),
    })
    .strict();

  static readonly INTERVENTION_OWNER = z.object({ owner_person_id: personId(), expected_version: version() }).strict();

  static readonly CHECK_IN = z.object({ date: date(), ...checkInFields }).strict();

  static readonly CHECK_IN_UPDATE = z.object({ ...checkInFields, expected_version: version() }).strict();

  static readonly GOAL_TEMPLATE = z.object(goalShape).strict().superRefine(goalFits);

  static readonly GOAL_TEMPLATE_UPDATE = z.object({ ...goalShape, expected_version: version() }).strict().superRefine(goalFits);

  static readonly GOAL_TEMPLATE_ACTIVE = z.object({ is_active: z.boolean(), expected_version: version() }).strict();

  // The students of MTSS, by every class a person reaches: the student list query with an optional class.
  static readonly STUDENT_QUERY = RosterValidation.QUERY.extend({ class_id: id().optional() }).strict();

  static readonly CASE_QUERY = z
    .object({
      student_id: id().optional(),
      status: z.enum(MtssCaseStatus, { error: MtssErrorMessage.INVALID_STATUS }).optional(),
      tier: tier().optional(),
      area: area().optional(),
      lead_person_id: personId().optional(),
      ...page(),
    })
    .strict();

  static readonly PEOPLE_QUERY = z
    .object({
      role: z.enum(MtssPeopleRole, { error: MtssErrorMessage.INVALID_PEOPLE_ROLE }).default(MtssPeopleRole.MEMBER),
      search: z.string().trim().max(LIMITS.MTSS_SEARCH_MAX).optional(),
      ...page(),
    })
    .strict();

  static readonly PROPOSE = z
    .object({
      type: z.enum(MtssDecisionType, { error: MtssErrorMessage.INVALID_DECISION_TYPE }),
      rationale: text(LIMITS.MTSS_CASE_TEXT_MAX),
      next_review_at: date().nullable().default(null),
      closure_reason: text(LIMITS.MTSS_REASON_MAX).nullable().default(null),
    })
    .strict()
    .superRefine((value, ctx) => {
      const closing = value.type === MtssDecisionType.CLOSE;
      if (closing && value.next_review_at !== null) ctx.addIssue({ code: "custom", message: MtssErrorMessage.REVIEW_DATE_NOT_ALLOWED });
      if (!closing && value.next_review_at === null) ctx.addIssue({ code: "custom", message: MtssErrorMessage.REVIEW_DATE_REQUIRED });
      if (closing && value.closure_reason === null) ctx.addIssue({ code: "custom", message: MtssErrorMessage.CLOSURE_REASON_REQUIRED });
      if (!closing && value.closure_reason !== null) ctx.addIssue({ code: "custom", message: MtssErrorMessage.CLOSURE_REASON_NOT_ALLOWED });
    });

  static readonly DECIDE = z.object({ expected_version: version() }).strict();

  static readonly REJECT = z.object({ note: text(LIMITS.MTSS_REASON_MAX), expected_version: version() }).strict();

  static readonly DECISION_QUERY = z
    .object({
      status: z.enum(MtssDecisionStatus, { error: MtssErrorMessage.INVALID_DECISION_STATUS }).default(MtssDecisionStatus.PROPOSED),
      ...page(),
    })
    .strict();

  static readonly SAFETY = safetyFacts;

  static readonly OPEN_CASE = z
    .object({
      student_id: id(),
      ...caseFields,
      lead_person_id: personId().optional(),
      safety: MtssValidation.SAFETY,
    })
    .strict();

  static readonly CASE_UPDATE = z.object({ ...caseFields, expected_version: version() }).strict();

  static readonly LEAD = z.object({ lead_person_id: personId(), expected_version: version() }).strict();

  static readonly TEAM = z
    .object({
      members: z.array(personId()).max(LIMITS.MTSS_CASE_TEAM_MAX).refine(unique, MtssErrorMessage.DUPLICATE_VALUE),
      expected_version: version(),
    })
    .strict();
}

export type MtssFocusAreaQuery = z.infer<typeof MtssValidation.FOCUS_AREA_QUERY>;
export type MtssFocusAreaRequest = z.infer<typeof MtssValidation.FOCUS_AREA>;
export type MtssFocusAreaUpdateRequest = z.infer<typeof MtssValidation.FOCUS_AREA_UPDATE>;
export type MtssFocusAreaActiveRequest = z.infer<typeof MtssValidation.FOCUS_AREA_ACTIVE>;
export type MtssAllowedQuery = z.infer<typeof MtssValidation.ALLOWED_QUERY>;
export type MtssGoalTemplateQuery = z.infer<typeof MtssValidation.GOAL_TEMPLATE_QUERY>;
export type MtssGoalTemplateRequest = z.infer<typeof MtssValidation.GOAL_TEMPLATE>;
export type MtssGoalTemplateUpdateRequest = z.infer<typeof MtssValidation.GOAL_TEMPLATE_UPDATE>;
export type MtssGoalTemplateActiveRequest = z.infer<typeof MtssValidation.GOAL_TEMPLATE_ACTIVE>;
export type MtssInterventionOptionsQuery = z.infer<typeof MtssValidation.INTERVENTION_OPTIONS_QUERY>;
export type MtssInterventionQuery = z.infer<typeof MtssValidation.INTERVENTION_QUERY>;
export type MtssInterventionRequest = z.infer<typeof MtssValidation.INTERVENTION>;
export type MtssInterventionUpdateRequest = z.infer<typeof MtssValidation.INTERVENTION_UPDATE>;
export type MtssInterventionPauseRequest = z.infer<typeof MtssValidation.INTERVENTION_PAUSE>;
export type MtssInterventionResumeRequest = z.infer<typeof MtssValidation.INTERVENTION_RESUME>;
export type MtssInterventionEndRequest = z.infer<typeof MtssValidation.INTERVENTION_END>;
export type MtssInterventionOwnerRequest = z.infer<typeof MtssValidation.INTERVENTION_OWNER>;
export type MtssCheckInRequest = z.infer<typeof MtssValidation.CHECK_IN>;
export type MtssCheckInUpdateRequest = z.infer<typeof MtssValidation.CHECK_IN_UPDATE>;
export type MtssStrategyQuery = z.infer<typeof MtssValidation.STRATEGY_QUERY>;
export type MtssStrategyRequest = z.infer<typeof MtssValidation.STRATEGY>;
export type MtssStrategyUpdateRequest = z.infer<typeof MtssValidation.STRATEGY_UPDATE>;
export type MtssStrategyActiveRequest = z.infer<typeof MtssValidation.STRATEGY_ACTIVE>;
export type MtssStudentQuery = z.infer<typeof MtssValidation.STUDENT_QUERY>;
export type MtssPeopleQuery = z.infer<typeof MtssValidation.PEOPLE_QUERY>;
export type MtssProposeRequest = z.infer<typeof MtssValidation.PROPOSE>;
export type MtssDecideRequest = z.infer<typeof MtssValidation.DECIDE>;
export type MtssRejectRequest = z.infer<typeof MtssValidation.REJECT>;
export type MtssDecisionQuery = z.infer<typeof MtssValidation.DECISION_QUERY>;
export type MtssCaseQuery = z.infer<typeof MtssValidation.CASE_QUERY>;
export type MtssOpenCaseRequest = z.infer<typeof MtssValidation.OPEN_CASE>;
export type MtssCaseUpdateRequest = z.infer<typeof MtssValidation.CASE_UPDATE>;
export type MtssLeadRequest = z.infer<typeof MtssValidation.LEAD>;
export type MtssTeamRequest = z.infer<typeof MtssValidation.TEAM>;
