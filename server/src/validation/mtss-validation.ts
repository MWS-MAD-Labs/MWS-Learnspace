import { z } from "zod";
import { MtssActiveFilter, MtssErrorMessage, MtssPeopleRole, MtssSortOrder, MtssStudentSort, MtssStudentStatus } from "../constants/mtss";
import { LIMITS } from "../constants/limits";
import { Gender, MtssArea, MtssCaseStatus, MtssDecisionStatus, MtssDecisionType, MtssTier } from "../generated/prisma/client";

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
  areas: areas(),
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

export class MtssValidation {
  static readonly PARAMS = z.object({ id: id() }).strict();

  static readonly STRATEGY_QUERY = z
    .object({
      tier: tier().optional(),
      area: area().optional(),
      is_active: z.enum(MtssActiveFilter, { error: MtssErrorMessage.INVALID_ACTIVE }).default(MtssActiveFilter.TRUE),
      search: z.string().trim().max(LIMITS.MTSS_SEARCH_MAX).optional(),
      ...page(),
    })
    .strict();

  static readonly STRATEGY = z.object(strategyFields).strict();

  static readonly STRATEGY_UPDATE = z.object({ ...strategyFields, expected_version: version() }).strict();

  static readonly STRATEGY_ACTIVE = z.object({ is_active: z.boolean(), expected_version: version() }).strict();

  static readonly STUDENT_QUERY = z
    .object({
      search: z.string().trim().max(LIMITS.MTSS_SEARCH_MAX).optional(),
      class_id: id().optional(),
      has_open_case: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
      gender: z.enum(Gender, { error: MtssErrorMessage.INVALID_GENDER }).optional(),
      status: z.enum(MtssStudentStatus, { error: MtssErrorMessage.INVALID_STUDENT_STATUS }).optional(),
      sort: z.enum(MtssStudentSort, { error: MtssErrorMessage.INVALID_SORT }).optional(),
      order: z.enum(MtssSortOrder, { error: MtssErrorMessage.INVALID_ORDER }).default(MtssSortOrder.ASC),
      ...page(),
    })
    .strict();

  static readonly CLASS_QUERY = z
    .object({
      search: z.string().trim().max(LIMITS.MTSS_SEARCH_MAX).optional(),
      ...page(),
    })
    .strict();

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

  static readonly SAFETY = z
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

export type MtssStrategyQuery = z.infer<typeof MtssValidation.STRATEGY_QUERY>;
export type MtssStrategyRequest = z.infer<typeof MtssValidation.STRATEGY>;
export type MtssStrategyUpdateRequest = z.infer<typeof MtssValidation.STRATEGY_UPDATE>;
export type MtssStrategyActiveRequest = z.infer<typeof MtssValidation.STRATEGY_ACTIVE>;
export type MtssClassQuery = z.infer<typeof MtssValidation.CLASS_QUERY>;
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
