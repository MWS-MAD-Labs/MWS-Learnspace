import { z } from "zod";
import { MtssArea, MtssCaseStatus, MtssDecisionStatus, MtssDecisionType, MtssSafetyOutcome, MtssTeamRole, MtssTier } from "#lib/constants/mtss.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-mtss.md. Read, not written: text from before a limit may be longer than can be written now.
const person = z.object({ person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), name: z.string().max(LIMITS.MEMBER_NAME_MAX) });
const text = z.string().max(LIMITS.MTSS_CASE_TEXT_MAX * 2);
const paging = z.object({ page: z.number().int().min(1), size: z.number().int().min(1).max(100), total: z.number().int().min(0), total_pages: z.number().int().min(1) });
const classRef = z.object({ id: z.uuid(), name: z.string().max(LIMITS.CLASS_NAME_MAX) }).nullable();

export const mtssStrategySchema = z.object({
  id: z.uuid(),
  name: z.string().max(LIMITS.MTSS_STRATEGY_NAME_MAX),
  overview: text,
  how_it_works: text,
  tiers: z.array(z.enum(MtssTier)).min(1).max(3),
  areas: z.array(z.enum(MtssArea)).min(1).max(LIMITS.MTSS_CASE_AREAS_MAX),
  best_for: z.array(z.string()).max(LIMITS.MTSS_STRATEGY_POINTS_MAX * 2),
  steps: z.array(z.string()).max(LIMITS.MTSS_STRATEGY_POINTS_MAX * 2),
  materials: z.array(z.string()).max(LIMITS.MTSS_STRATEGY_POINTS_MAX * 2),
  duration_minutes: z.number().int().positive().nullable(),
  group_friendly: z.boolean(),
  tags: z.array(z.string()).max(LIMITS.MTSS_STRATEGY_TAGS_MAX * 2),
  is_active: z.boolean(),
  version: z.number().int().positive(),
  created_by: person,
  created_at: z.string(),
  updated_at: z.string(),
});

export const mtssStrategyListSchema = z.object({ items: z.array(mtssStrategySchema), paging });
export const mtssStrategyListResponseSchema = z.object({ data: mtssStrategyListSchema });
export const mtssStrategyResponseSchema = z.object({ data: mtssStrategySchema });

export const mtssCaseSchema = z.object({
  id: z.uuid(),
  case_number: z.string().max(20),
  student: z.object({ id: z.uuid(), nis: z.string().max(LIMITS.NIS_MAX).nullable(), full_name: z.string().max(LIMITS.STUDENT_NAME_MAX), class: classRef }),
  areas: z.array(z.enum(MtssArea)).min(1),
  status: z.enum(MtssCaseStatus),
  tier: z.enum(MtssTier).nullable(),
  concern: text,
  strengths: text,
  student_voice: text.nullable(),
  family_input: text.nullable(),
  lead: person,
  team: z.array(person.extend({ role: z.enum(MtssTeamRole) })).max(LIMITS.MTSS_CASE_TEAM_MAX + 1),
  safety: z
    .object({ outcome: z.enum(MtssSafetyOutcome), pathway_reference: z.string().nullable(), completed_by: person, completed_at: z.string() })
    .nullable(),
  next_review_at: z.string().nullable(),
  opened_at: z.string(),
  version: z.number().int().positive(),
  can_edit: z.boolean(),
  can_manage: z.boolean(),
  can_team: z.boolean(),
  can_propose: z.boolean(),
  pending_decision: z.object({ id: z.uuid(), type: z.enum(MtssDecisionType), proposed_by: person, proposed_at: z.string() }).nullable(),
});

export const mtssDecisionSchema = z.object({
  id: z.uuid(),
  case: z.object({ id: z.uuid(), case_number: z.string().max(20), student: z.object({ id: z.uuid(), full_name: z.string().max(LIMITS.STUDENT_NAME_MAX) }) }),
  type: z.enum(MtssDecisionType),
  status: z.enum(MtssDecisionStatus),
  from_tier: z.enum(MtssTier).nullable(),
  to_tier: z.enum(MtssTier).nullable(),
  to_status: z.enum(MtssCaseStatus),
  rationale: text,
  closure_reason: z.string().nullable(),
  next_review_at: z.string().nullable(),
  proposed_by: person,
  proposed_at: z.string(),
  decided_by: person.nullable(),
  decided_at: z.string().nullable(),
  decision_note: z.string().nullable(),
  version: z.number().int().positive(),
  can_decide: z.boolean(),
  can_withdraw: z.boolean(),
});
export const mtssDecisionResponseSchema = z.object({ data: mtssDecisionSchema });
export const mtssCaseDecisionsResponseSchema = z.object({ data: z.object({ items: z.array(mtssDecisionSchema) }) });
export const mtssDecisionQueueResponseSchema = z.object({ data: z.object({ items: z.array(mtssDecisionSchema), paging }) });

export const mtssCaseListSchema = z.object({ items: z.array(mtssCaseSchema), paging });
export const mtssCaseListResponseSchema = z.object({ data: mtssCaseListSchema });
export const mtssCaseResponseSchema = z.object({ data: mtssCaseSchema });

export const mtssStudentSchema = z.object({
  id: z.uuid(),
  nis: z.string().max(LIMITS.NIS_MAX).nullable(),
  full_name: z.string().max(LIMITS.STUDENT_NAME_MAX),
  class: classRef,
  open_cases: z.array(z.object({ id: z.uuid(), case_number: z.string(), areas: z.array(z.enum(MtssArea)), status: z.enum(MtssCaseStatus), tier: z.enum(MtssTier).nullable() })),
});
export const mtssStudentListResponseSchema = z.object({ data: z.object({ items: z.array(mtssStudentSchema), paging }) });

export const mtssPersonSchema = z.object({ person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), name: z.string().max(LIMITS.MEMBER_NAME_MAX), email: z.string().max(LIMITS.EMAIL_MAX) });
export const mtssPeopleResponseSchema = z.object({ data: z.object({ items: z.array(mtssPersonSchema), paging }) });

export type MtssPerson = z.infer<typeof mtssPersonSchema>;
export type MtssStrategy = z.infer<typeof mtssStrategySchema>;
export type MtssStrategyList = z.infer<typeof mtssStrategyListSchema>;
export type MtssCase = z.infer<typeof mtssCaseSchema>;
export type MtssDecision = z.infer<typeof mtssDecisionSchema>;
export type MtssDecisionQueue = z.infer<typeof mtssDecisionQueueResponseSchema>["data"];
export type MtssCaseList = z.infer<typeof mtssCaseListSchema>;
export type MtssStudent = z.infer<typeof mtssStudentSchema>;
export type MtssStudentList = z.infer<typeof mtssStudentListResponseSchema>["data"];

// What is written. Same fields as the server validation.
export type MtssSafetyBody = {
  immediate_danger: boolean;
  safeguarding: boolean;
  self_harm_or_threat: boolean;
  medical_concern: boolean;
  developmental_need: boolean;
  formal_request: boolean;
  pathway_reference: string | null;
};

export type MtssOpenCaseBody = {
  student_id: string;
  areas: MtssArea[];
  concern: string;
  strengths: string;
  student_voice: string | null;
  family_input: string | null;
  safety: MtssSafetyBody;
};

export type MtssProposeBody = { type: MtssDecisionType; rationale: string; next_review_at: string | null; closure_reason: string | null };

export type MtssCaseUpdateBody = { areas: MtssArea[]; concern: string; strengths: string; student_voice: string | null; family_input: string | null; expected_version: number };

export type MtssStrategyBody = {
  name: string;
  overview: string;
  how_it_works: string;
  tiers: MtssTier[];
  areas: MtssArea[];
  best_for: string[];
  steps: string[];
  materials: string[];
  duration_minutes: number | null;
  group_friendly: boolean;
  tags: string[];
};
