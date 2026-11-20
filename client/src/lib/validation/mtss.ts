import { z } from "zod";
import { Gender, TeacherRole } from "#lib/constants/academic.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import {
  MtssChangeAction,
  MtssCriterion,
  MtssDirection,
  MtssFrequency,
  MtssInterventionStatus,
  MtssNextStep,
  MtssOutcome,
  MtssPauseReason,
  MtssProgressMode,
  MtssSafetyOutcome,
  MtssSignal,
  MtssSkipReason,
  MtssTier,
  MtssWeeklyFocus,
} from "#lib/constants/mtss.ts";

// Shapes from docs/server/api-mtss.md (interventions, goals, strategies, focus areas). Read, not written.
const person = z.object({ person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), name: z.string().max(LIMITS.MEMBER_NAME_MAX) });
const paging = z.object({ page: z.number().int().min(1), size: z.number().int().min(1).max(100), total: z.number().int().min(0), total_pages: z.number().int().min(1) });
const named = z.object({ id: z.uuid(), name: z.string().max(LIMITS.MTSS_NAME_MAX) });

export const mtssFocusAreaSchema = named.extend({ is_universal: z.boolean().optional(), is_active: z.boolean().optional() });

export const mtssInterventionSchema = z.object({
  id: z.uuid(),
  student: z.object({
    id: z.uuid(),
    nis: z.string().max(LIMITS.NIS_MAX).nullable(),
    full_name: z.string().max(LIMITS.STUDENT_NAME_MAX),
    gender: z.enum(Gender),
    grade: z.object({ id: z.uuid(), name: z.string().max(LIMITS.CLASS_NAME_MAX) }).nullable(),
    se_teachers: z.array(person).max(LIMITS.ROSTER_LIST_MAX),
  }),
  class: z.object({ id: z.uuid(), name: z.string().max(LIMITS.CLASS_NAME_MAX) }).nullable(),
  focus_area: named,
  tier: z.enum(MtssTier),
  status: z.enum(MtssInterventionStatus),
  owner: person,
  goal: z.object({ template_id: z.uuid(), title: z.string().max(LIMITS.MTSS_NAME_MAX), mode: z.enum(MtssProgressMode), unit: z.string().max(LIMITS.MTSS_UNIT_MAX).nullable(), direction: z.enum(MtssDirection).nullable() }),
  baseline: z.object({ value: z.number().nullable(), signal: z.enum(MtssSignal).nullable() }),
  target_value: z.number().nullable(),
  criterion: z.enum(MtssCriterion),
  frequency: z.enum(MtssFrequency),
  duration_weeks: z.number().int().positive(),
  started_on: z.string(),
  review_on: z.string(),
  resumed_on: z.string().nullable(),
  strategies: z.array(named.extend({ overview: z.string().max(LIMITS.MTSS_STRATEGY_TEXT_MAX), duration_minutes: z.number().int().positive().nullable(), group_friendly: z.boolean() })).max(LIMITS.MTSS_STRATEGIES_MAX),
  safety: z.object({ outcome: z.enum(MtssSafetyOutcome), pathway_reference: z.string().nullable(), completed_at: z.string() }).nullable(),
  progress: z.object({
    baseline: z.union([z.number(), z.enum(MtssSignal)]).nullable(),
    latest: z.union([z.number(), z.enum(MtssSignal)]).nullable(),
    target: z.number().nullable(),
    unit: z.string().nullable(),
    direction: z.enum(MtssDirection).nullable(),
  }),
  pause_reason: z.enum(MtssPauseReason).nullable().optional(),
  outcome: z.enum(MtssOutcome).nullable().optional(),
  next_step: z.enum(MtssNextStep).nullable().optional(),
  completed_at: z.string().nullable().optional(),
  check_ins_done: z.number().int().min(0),
  criterion_met: z.boolean(),
  next_check_in_due: z.string().nullable(),
  can_check_in: z.boolean(),
  can_edit: z.boolean(),
  can_end: z.boolean(),
  version: z.number().int().positive(),
  history: z.array(z.object({ action: z.enum(MtssChangeAction), at: z.string(), by: person, reason: z.string().max(LIMITS.MTSS_HISTORY_REASON_MAX).nullable() })).optional(),
});

export const mtssCheckInSchema = z.object({
  id: z.uuid(),
  date: z.string(),
  performed: z.boolean(),
  skip_reason: z.enum(MtssSkipReason).nullable(),
  value: z.number().nullable(),
  signal: z.enum(MtssSignal).nullable(),
  note: z.string().max(LIMITS.MTSS_CHECK_IN_NOTE_MAX).nullable(),
  weekly_focus: z.enum(MtssWeeklyFocus).nullable(),
  author: person,
  version: z.number().int().positive(),
  can_edit: z.boolean(),
});
export const mtssCheckInsResponseSchema = z.object({ data: z.array(mtssCheckInSchema) });
export const mtssCheckInResponseSchema = z.object({ data: mtssCheckInSchema });
export type MtssCheckIn = z.infer<typeof mtssCheckInSchema>;

// What a check-in sends: which of the value, the signal and the reasons is filled follows the intervention and the result.
export type CheckInBody = {
  date: string;
  performed: boolean;
  skip_reason: MtssSkipReason | null;
  value: number | null;
  signal: MtssSignal | null;
  note: string | null;
  weekly_focus: MtssWeeklyFocus | null;
};
export type CheckInUpdateBody = Omit<CheckInBody, "date"> & { expected_version: number };

export const mtssPersonSchema = z.object({ person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), name: z.string().max(LIMITS.MEMBER_NAME_MAX), email: z.string().max(LIMITS.EMAIL_MAX) });
export const mtssPeopleResponseSchema = z.object({ data: z.object({ items: z.array(mtssPersonSchema), paging }) });
export type MtssPerson = z.infer<typeof mtssPersonSchema>;

// What changing an intervention sends: its target, criterion, frequency and strategies. Tier, goal and mode never change.
export type UpdateInterventionBody = { target_value: number | null; criterion: MtssCriterion; frequency: MtssFrequency; strategy_ids: string[]; expected_version: number };
export type PauseBody = { reason: MtssPauseReason; expected_version: number };
export type ResumeBody = { expected_version: number };
export type EndBody = { outcome: MtssOutcome; next_step: MtssNextStep; expected_version: number };
export type OwnerBody = { owner_person_id: string; expected_version: number };

// A focus area as the catalog shows it, with who may use it. An area of the system has no one who made it.
export const mtssFocusAreaCatalogSchema = z.object({
  id: z.uuid(),
  name: z.string().max(LIMITS.MTSS_FOCUS_AREA_NAME_MAX),
  is_universal: z.boolean(),
  is_active: z.boolean(),
  rules: z.array(
    z.object({
      subject: z.object({ key: z.string().max(LIMITS.MTSS_NAME_MAX), name: z.string().max(LIMITS.MTSS_NAME_MAX) }).nullable(),
      job_position: z.string().max(LIMITS.MTSS_NAME_MAX).nullable(),
      role: z.enum(TeacherRole).nullable(),
    }),
  ).max(LIMITS.MTSS_FOCUS_AREA_RULES_MAX),
  version: z.number().int().positive(),
  created_by: person.nullable(),
});
export const mtssFocusAreaCatalogListResponseSchema = z.object({ data: z.array(mtssFocusAreaCatalogSchema) });
export const mtssFocusAreaCatalogResponseSchema = z.object({ data: mtssFocusAreaCatalogSchema });
export const mtssFocusAreaOptionsResponseSchema = z.object({
  data: z.object({
    subjects: z.array(z.object({ key: z.string().max(LIMITS.MTSS_NAME_MAX), name: z.string().max(LIMITS.MTSS_NAME_MAX) })),
    job_positions: z.array(z.string().max(LIMITS.MTSS_NAME_MAX)),
    roles: z.array(z.enum(TeacherRole)),
  }),
});
export type MtssFocusAreaCatalog = z.infer<typeof mtssFocusAreaCatalogSchema>;
export type MtssFocusAreaOptions = z.infer<typeof mtssFocusAreaOptionsResponseSchema>["data"];

// What saving a focus area sends: a name, whether it fits every focus, and the rules of who may use it.
export type FocusAreaBody = { name: string; is_universal: boolean; rules: { subject_key?: string; job_position?: string; role?: TeacherRole }[] };
export type FocusAreaUpdateBody = FocusAreaBody & { expected_version: number };
export type FocusAreaActiveBody = { is_active: boolean; expected_version: number };

export const mtssInterventionListResponseSchema = z.object({ data: z.object({ items: z.array(mtssInterventionSchema), paging }) });
export const mtssInterventionResponseSchema = z.object({ data: mtssInterventionSchema });

export const mtssInterventionOptionsResponseSchema = z.object({
  data: z.object({
    areas: z.array(mtssFocusAreaSchema),
    students: z.array(z.object({ student_id: z.uuid(), active_area_ids: z.array(z.uuid()) })),
  }),
});

export const mtssFocusAreasResponseSchema = z.object({ data: z.array(mtssFocusAreaSchema) });

export const mtssGoalTemplateSchema = z.object({
  id: z.uuid(),
  focus_area: named,
  tiers: z.array(z.enum(MtssTier)).min(1).max(3),
  title: z.string().max(LIMITS.MTSS_NAME_MAX),
  mode: z.enum(MtssProgressMode),
  unit: z.string().max(LIMITS.MTSS_UNIT_MAX).nullable(),
  direction: z.enum(MtssDirection).nullable(),
  criteria: z.array(z.enum(MtssCriterion)).min(1).max(4),
  is_active: z.boolean(),
  version: z.number().int().positive(),
  created_by: person.nullable().optional(),
});

export const mtssGoalTemplateResponseSchema = z.object({ data: mtssGoalTemplateSchema });
export const mtssGoalTemplateListResponseSchema = z.object({ data: z.object({ items: z.array(mtssGoalTemplateSchema), paging }) });

export const mtssStrategySchema = z.object({
  id: z.uuid(),
  name: z.string().max(LIMITS.MTSS_NAME_MAX),
  overview: z.string().max(LIMITS.MTSS_TEXT_MAX * 2),
  tiers: z.array(z.enum(MtssTier)).min(1).max(3),
  duration_minutes: z.number().int().positive().nullable(),
  group_friendly: z.boolean(),
  is_active: z.boolean(),
});

// A strategy as the catalog shows and edits it, with how it works and where it is used. A strategy of the system has no one who made it.
export const mtssStrategyCatalogSchema = mtssStrategySchema.extend({
  how_it_works: z.string().max(LIMITS.MTSS_STRATEGY_TEXT_MAX),
  overview: z.string().max(LIMITS.MTSS_STRATEGY_TEXT_MAX),
  focus_areas: z.array(named).max(LIMITS.MTSS_STRATEGY_FOCUS_AREAS_MAX),
  best_for: z.array(z.string().max(LIMITS.MTSS_STRATEGY_POINT_MAX)).max(LIMITS.MTSS_STRATEGY_POINTS_MAX),
  steps: z.array(z.string().max(LIMITS.MTSS_STRATEGY_POINT_MAX)).max(LIMITS.MTSS_STRATEGY_POINTS_MAX),
  materials: z.array(z.string().max(LIMITS.MTSS_STRATEGY_POINT_MAX)).max(LIMITS.MTSS_STRATEGY_POINTS_MAX),
  tags: z.array(z.string().max(LIMITS.MTSS_STRATEGY_TAG_MAX)).max(LIMITS.MTSS_STRATEGY_TAGS_MAX),
  version: z.number().int().positive(),
  created_by: person.nullable().optional(),
});
export const mtssStrategyCatalogListResponseSchema = z.object({ data: z.object({ items: z.array(mtssStrategyCatalogSchema), paging }) });
export const mtssStrategyCatalogResponseSchema = z.object({ data: mtssStrategyCatalogSchema });
export type MtssStrategyCatalog = z.infer<typeof mtssStrategyCatalogSchema>;

// What saving a strategy sends.
export type StrategyBody = {
  name: string;
  overview: string;
  how_it_works: string;
  tiers: MtssTier[];
  focus_area_ids: string[];
  best_for: string[];
  steps: string[];
  materials: string[];
  duration_minutes: number | null;
  group_friendly: boolean;
  tags: string[];
};
export type StrategyUpdateBody = StrategyBody & { expected_version: number };
export type StrategyActiveBody = { is_active: boolean; expected_version: number };

export const mtssStrategyListResponseSchema = z.object({ data: z.object({ items: z.array(mtssStrategySchema), paging }) });

export type MtssFocusArea = z.infer<typeof mtssFocusAreaSchema>;
export type MtssIntervention = z.infer<typeof mtssInterventionSchema>;
export type MtssInterventionList = z.infer<typeof mtssInterventionListResponseSchema>["data"];
export type MtssInterventionOptions = z.infer<typeof mtssInterventionOptionsResponseSchema>["data"];
// What saving a goal sends: where it belongs, the tiers it fits, its title, how it is measured and how it counts as met.
export type GoalTemplateBody = { focus_area_id: string; tiers: MtssTier[]; title: string; mode: MtssProgressMode; unit: string | null; direction: MtssDirection | null; criteria: MtssCriterion[] };
export type GoalTemplateUpdateBody = GoalTemplateBody & { expected_version: number };
export type GoalTemplateActiveBody = { is_active: boolean; expected_version: number };
export type MtssGoalTemplate = z.infer<typeof mtssGoalTemplateSchema>;
export type MtssStrategy = z.infer<typeof mtssStrategySchema>;

// What the form sends to start an intervention, as the server reads it.
export type StartInterventionBody = {
  student_id: string;
  focus_area_id: string;
  tier: MtssTier;
  goal_template_id: string;
  baseline_value: number | null;
  target_value: number | null;
  baseline_signal: MtssSignal | null;
  criterion: MtssCriterion;
  duration_weeks: number;
  frequency: MtssFrequency;
  custom_schedule: boolean;
  started_on: string | null;
  strategy_ids: string[];
  safety: {
    immediate_danger: boolean;
    safeguarding: boolean;
    self_harm_or_threat: boolean;
    medical_concern: boolean;
    developmental_need: boolean;
    formal_request: boolean;
    pathway_reference: string | null;
  } | null;
};
