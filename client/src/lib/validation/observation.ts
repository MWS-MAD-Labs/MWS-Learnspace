import { z } from "zod";
import { FedcRating, ObservationAction, ObservationStatus, ObservationType } from "#lib/constants/observation.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-observations.md.
const text = (max: number) => z.string().trim().min(1).max(max);

export const fedcItemSchema = z.object({
  id: text(LIMITS.OBSERVATION_ITEM_ID_MAX),
  number: text(LIMITS.OBSERVATION_ITEM_NUMBER_MAX),
  text: text(LIMITS.OBSERVATION_ITEM_TEXT_MAX),
});

export const fedcMilestoneSchema = z.object({
  id: z.number().int().positive(),
  title: text(LIMITS.OBSERVATION_MILESTONE_TITLE_MAX),
  items: z.array(fedcItemSchema).min(1).max(LIMITS.OBSERVATION_ITEMS_PER_MILESTONE_MAX),
});

// What a person types when adding an instrument, checked before it is sent.
export const fedcBodySchema = z
  .object({ milestones: z.array(fedcMilestoneSchema).min(1).max(LIMITS.OBSERVATION_MILESTONES_MAX) })
  .strict()
  .superRefine((body, context) => {
    const milestoneIds = new Set<number>();
    const itemIds = new Set<string>();
    for (const milestone of body.milestones) {
      if (milestoneIds.has(milestone.id)) context.addIssue({ code: "custom", message: `Milestone id ${milestone.id} is used twice` });
      milestoneIds.add(milestone.id);
      for (const item of milestone.items) {
        if (itemIds.has(item.id)) context.addIssue({ code: "custom", message: `Item id ${item.id} is used twice` });
        itemIds.add(item.id);
      }
    }
  });

export const definitionSchema = z.object({
  id: z.uuid(),
  key: z.string().min(1).max(LIMITS.OBSERVATION_KEY_MAX),
  version: z.number().int().positive(),
  type: z.enum(ObservationType),
  title: z.string().min(1).max(LIMITS.OBSERVATION_TITLE_MAX),
  body: fedcBodySchema,
  published: z.boolean(),
  published_at: z.string().nullable(),
});

const studentRefSchema = z.object({ id: z.uuid(), nis: z.string().nullable(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) });
const definitionRefSchema = z.object({
  id: z.uuid(),
  key: z.string(),
  version: z.number().int(),
  type: z.enum(ObservationType),
  title: z.string(),
});
const assigneeSchema = z.object({ person_id: z.string(), name: z.string().max(LIMITS.MEMBER_NAME_MAX), email: z.string().max(LIMITS.EMAIL_MAX) });

export const fedcResultSchema = z.object({
  version: z.number().int(),
  observation_date: z.string(),
  responses: z.record(z.string(), z.object({ rating: z.enum(FedcRating), score: z.number().int() })),
  milestone_scores: z.record(z.string(), z.number().int()),
  total_score: z.number().int(),
  max_score: z.number().int(),
  notes: z.string().nullable(),
  completed_at: z.string().nullable(),
});

export const assignmentSchema = z.object({
  id: z.uuid(),
  student: studentRefSchema,
  definition: definitionRefSchema,
  assigned_to: assigneeSchema,
  due_date: z.string(),
  notes: z.string().nullable(),
  status: z.enum(ObservationStatus),
  completed_at: z.string().nullable(),
  cancelled_at: z.string().nullable(),
  cancellation_reason: z.string().nullable(),
  created_at: z.string(),
});

export const assignmentDetailSchema = assignmentSchema.extend({
  definition: definitionRefSchema.extend({ body: fedcBodySchema }),
  fedc: fedcResultSchema.nullable(),
  can_record: z.boolean(),
});

export const assignmentListSchema = z.object({
  items: z.array(assignmentSchema).max(LIMITS.OBSERVATION_PAGE_SIZE_MAX),
  paging: z.object({ page: z.number().int(), size: z.number().int(), total: z.number().int(), total_pages: z.number().int() }),
});

export const historyItemSchema = z.object({
  assignment_id: z.uuid(),
  definition: definitionRefSchema,
  assigned_to: assigneeSchema,
  fedc: fedcResultSchema,
});

export const auditItemSchema = z.object({
  changed_at: z.string(),
  changed_by: z.string().max(LIMITS.EMAIL_MAX),
  changed_by_name: z.string().min(1).max(LIMITS.MEMBER_NAME_MAX).nullable(),
  action: z.enum(ObservationAction),
  assignment_id: z.uuid(),
  student: studentRefSchema,
  definition: z.object({ title: z.string().max(LIMITS.OBSERVATION_TITLE_MAX), version: z.number().int() }),
});

export const auditSchema = z.object({
  items: z.array(auditItemSchema).max(LIMITS.OBSERVATION_PAGE_SIZE_MAX),
  paging: z.object({ page: z.number().int(), size: z.number().int(), total: z.number().int(), total_pages: z.number().int() }),
});

export const supportTeacherSchema = assigneeSchema;

export const auditResponseSchema = z.object({ data: auditSchema });
export const definitionsResponseSchema = z.object({ data: z.array(definitionSchema) });
export const definitionResponseSchema = z.object({ data: definitionSchema });
export const assignmentResponseSchema = z.object({ data: assignmentSchema });
export const assignmentDetailResponseSchema = z.object({ data: assignmentDetailSchema });
export const assignmentListResponseSchema = z.object({ data: assignmentListSchema });
export const fedcResultResponseSchema = z.object({ data: fedcResultSchema });
export const historyResponseSchema = z.object({ data: z.array(historyItemSchema) });
export const supportTeachersResponseSchema = z.object({ data: z.array(supportTeacherSchema) });

export type FedcBody = z.infer<typeof fedcBodySchema>;
export type FedcMilestone = z.infer<typeof fedcMilestoneSchema>;
export type ObservationDefinition = z.infer<typeof definitionSchema>;
export type FedcResult = z.infer<typeof fedcResultSchema>;
export type ObservationAssignment = z.infer<typeof assignmentSchema>;
export type ObservationDetail = z.infer<typeof assignmentDetailSchema>;
export type ObservationList = z.infer<typeof assignmentListSchema>;
export type ObservationHistoryItem = z.infer<typeof historyItemSchema>;
export type ObservationAuditItem = z.infer<typeof auditItemSchema>;
export type ObservationAudit = z.infer<typeof auditSchema>;
export type SupportTeacher = z.infer<typeof supportTeacherSchema>;

export type AssignBody = { student_id: string; definition_id: string; assigned_to_person_id: string; due_date: string; notes: string | null };
export type DefinitionBody = { key: string; type: ObservationType; title: string; body: FedcBody };
export type AnswersBody = {
  expected_version: number;
  observation_date: string;
  notes: string | null;
  responses: { item_id: string; rating: FedcRating }[];
};

const countOf = () => z.number().int().min(0);

export const observationSummarySchema = z.object({
  by_status: z.object({
    [ObservationStatus.PENDING]: countOf(),
    [ObservationStatus.IN_PROGRESS]: countOf(),
    [ObservationStatus.COMPLETED]: countOf(),
    [ObservationStatus.CANCELLED]: countOf(),
  }),
  overdue: countOf(),
  due_this_week: countOf(),
  students_without_assignment: countOf(),
  teachers: z
    .array(
      z.object({
        person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX),
        name: z.string().max(LIMITS.MEMBER_NAME_MAX),
        email: z.string().max(LIMITS.EMAIL_MAX),
        pending: countOf(),
        in_progress: countOf(),
        overdue: countOf(),
        completed: countOf(),
      }),
    )
    .max(LIMITS.OBSERVATION_SUMMARY_TEACHERS_MAX),
  truncated: z.boolean(),
  completed_per_week: z
    .array(z.object({ week_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), completed: countOf() }))
    .max(LIMITS.OBSERVATION_TREND_WEEKS),
});

export const observationSummaryResponseSchema = z.object({ data: observationSummarySchema });
export type ObservationSummary = z.infer<typeof observationSummarySchema>;

const auditWeekStart = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const auditSummarySchema = z.object({
  attendance: z.array(z.object({ week_start: auditWeekStart, submitted: countOf(), corrected: countOf() })).max(LIMITS.OBSERVATION_TREND_WEEKS),
  observations: z.array(z.object({
    week_start: auditWeekStart,
    assigned: countOf(),
    draft_saved: countOf(),
    completed: countOf(),
    cancelled: countOf(),
    viewed: countOf(),
  })).max(LIMITS.OBSERVATION_TREND_WEEKS),
});
export const auditSummaryResponseSchema = z.object({ data: auditSummarySchema });
export type AuditSummary = z.infer<typeof auditSummarySchema>;
