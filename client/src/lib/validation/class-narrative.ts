import { z } from "zod";
import { LIMITS } from "#lib/constants/limits.ts";
import { FinalCheckKey, DEFAULT_SCALE, LearningObjectiveStatus, NarrativeKind, NarrativePart, NarrativeRevisionStatus, NarrativeStatus, ReviewBlock, type NarrativeRevisionTarget } from "#lib/constants/class-narrative.ts";
import { ReportScale } from "#lib/constants/class-report.ts";

const group = z.object({
  level: z.number().int().min(1).max(LIMITS.SCALE_LEVELS_MAX),
  is_rest: z.boolean(),
  student_ids: z.array(z.string()),
  texts: z.partialRecord(z.enum(NarrativePart), z.string()),
});

const subject = z.object({
  subject_id: z.string(),
  subject_name: z.string(),
  grades: z.array(z.object({ id: z.uuid(), name: z.string().max(LIMITS.GRADE_NAME_MAX) })).optional(),
  homeroom_held: z.boolean(),
  // The scale of the levels of a monthly subject; null for a Mid Semester or Semester activity.
  scale: z.enum(ReportScale).nullable().default(null),
  // The names of the levels of that scale, lowest first; null for an activity, missing from an older answer (`levelNamesOf`).
  level_names: z.array(z.string().max(LIMITS.SCALE_LEVEL_NAME_MAX)).min(LIMITS.SCALE_LEVELS_MIN).max(LIMITS.SCALE_LEVELS_MAX).nullable().optional(),
  writers: z.array(z.object({ person_id: z.string(), name: z.string() })).default([]),
  focus: z.string(),
  objectives: z.array(z.object({ id: z.string(), text: z.string() })).default([]),
  objective_levels: z.record(z.string(), z.record(z.string(), z.number().int().min(0).max(LIMITS.SCALE_LEVELS_MAX))).default({}),
  version: z.number().int().min(0),
  done: z.boolean(),
  revision_parts: z.array(z.enum(NarrativePart)).default([]),
  revision_levels: z.array(z.object({ level: z.number().int().min(1).max(LIMITS.SCALE_LEVELS_MAX), parts: z.array(z.enum(NarrativePart)) })).default([]),
  can_reopen: z.boolean().default(false),
  has_writer: z.boolean(),
  can_write: z.boolean(),
  groups: z.array(group),
  learning_objective_source: z.enum(["SUBJECT", "CUSTOM"]).optional(),
  learning_objective_status: z.enum(LearningObjectiveStatus).optional(),
  can_mark_learning_objectives_not_applicable: z.boolean().optional(),
  is_religion_subject: z.boolean().optional(),
  religion_coverage_mode: z.enum(["ALL", "SELECTED"]).optional(),
  religion_codes: z.array(z.string()).optional(),
  religions: z.array(z.object({ code: z.string(), name: z.string(), student_ids: z.array(z.string()), focus: z.string(), objectives: z.array(z.object({ id: z.string(), text: z.string() })), objective_levels: z.record(z.string(), z.record(z.string(), z.number().int())), version: z.number().int().min(0), done: z.boolean(), groups: z.array(group) })).optional(),
});

const summary = z.object({
  version: z.number().int().min(0),
  focus_general: z.string().max(LIMITS.REPORT_FOCUS_GENERAL_MAX).default(""),
  done: z.boolean(),
  focus_done: z.boolean().optional(),
  levels_done: z.boolean().optional(),
  focus_can_reopen: z.boolean().optional(),
  levels_can_reopen: z.boolean().optional(),
  revision_parts: z.array(z.enum(NarrativePart)).default([]),
  revision_levels: z.array(z.object({ level: z.number().int().min(1).max(LIMITS.SCALE_LEVELS_MAX), parts: z.array(z.enum(NarrativePart)) })).default([]),
  can_reopen: z.boolean().default(false),
  has_writer: z.boolean(),
  writers: z.array(z.object({ person_id: z.string(), name: z.string() })).default([]),
  can_write: z.boolean(),
  groups: z.array(group),
});

// An event of a Mid Semester or Semester narrative (Independence Day): one text for every student.
const narrativeEvent = z.object({ id: z.uuid(), title: z.string().max(LIMITS.EVENT_TITLE_MAX), text: z.string().max(LIMITS.EVENT_TEXT_MAX), version: z.number().int().min(0), done: z.boolean(), can_write: z.boolean(), can_reopen: z.boolean() });

export const classNarrativeResponseSchema = z.object({
  data: z.object({
    grades: z.array(z.object({ id: z.uuid(), name: z.string().max(LIMITS.GRADE_NAME_MAX), student_ids: z.array(z.uuid()) })).default([]),
    selected_grade_id: z.uuid().nullable().default(null),
    summary: summary.nullable().default(null),
    sees_all: z.boolean().default(true),
    progress: z.object({ done: z.number().int().min(0), total: z.number().int().min(0), pending: z.array(z.object({ key: z.string().max(80), name: z.string().max(LIMITS.SUBJECT_NAME_MAX), writers: z.array(z.string().max(200)) })).default([]) }).nullable().default(null),
    photos_done: z.boolean().optional(),
    photos_can_done: z.boolean().optional(),
    photos_can_reopen: z.boolean().optional(),
    sections: z.array(z.object({ key: z.string().max(80), name: z.string().max(LIMITS.SUBJECT_NAME_MAX), writers: z.array(z.string().max(200)) })).max(LIMITS.REPORT_SUBJECTS_MAX + LIMITS.NARRATIVE_EVENTS_MAX + 1).default([]),
    token_gaps: z.array(z.object({ student_id: z.uuid(), student_name: z.string().max(LIMITS.STUDENT_NAME_MAX), section: z.string().max(LIMITS.SUBJECT_NAME_MAX), token: z.string().max(82) })).max(LIMITS.NARRATIVE_TOKEN_GAPS_MAX).default([]),
    religion_gaps: z.array(z.object({ student_id: z.uuid(), student_name: z.string().max(LIMITS.STUDENT_NAME_MAX), section: z.string().max(LIMITS.SUBJECT_NAME_MAX), religion: z.string().max(LIMITS.RELIGION_NAME_MAX) })).max(LIMITS.NARRATIVE_TOKEN_GAPS_MAX).default([]),
    can_return: z.boolean().default(false),
    status: z.enum(NarrativeStatus).nullable(),
    version: z.number().int().min(0),
    scale: z.array(z.string().max(LIMITS.SCALE_LEVEL_NAME_MAX)).min(LIMITS.SCALE_LEVELS_MIN).max(LIMITS.SCALE_LEVELS_MAX).default([...DEFAULT_SCALE]),
    subjects: z.array(subject),
    learning_objective_options: z.array(z.object({ id: z.string(), name: z.string().max(LIMITS.SUBJECT_NAME_MAX), can_add: z.boolean() })).optional(),
    can_add_custom_learning_objective: z.boolean().optional(),
    can_add_learning_objective: z.boolean().optional(),
    events: z.array(narrativeEvent).max(LIMITS.NARRATIVE_EVENTS_MAX).default([]),
    can_add_event: z.boolean().default(false),
    can_decide: z.boolean(),
    teaches_class: z.boolean().default(false),
    review: z.object({ phases: z.array(z.object({ position: z.number().int().min(0), name: z.string().max(LIMITS.MEMBER_NAME_MAX).nullable().default(null), reviewers: z.array(z.object({ id: z.uuid(), name: z.string().max(200), approved: z.boolean() })).max(LIMITS.REVIEWERS_PER_PHASE_MAX) })).max(LIMITS.REVIEW_PHASES_MAX), phase: z.number().int().min(0).nullable(), blocked: z.enum(ReviewBlock).nullable().default(null) }).default({ phases: [], phase: null, blocked: null }),
    delivery: z.object({ state: z.string().nullable(), send_on: z.string().nullable(), note: z.string().nullable(), photos: z.object({ have: z.number().int().min(0), total: z.number().int().min(0) }).nullable().default(null), checks: z.array(z.object({ key: z.enum(FinalCheckKey), have: z.number().int().min(0), total: z.number().int().min(0) })).max(LIMITS.FINAL_CHECKS_MAX).nullable().default(null) }).nullable().default(null),
  }),
});
export type ClassNarrative = z.infer<typeof classNarrativeResponseSchema>["data"];
export type NarrativeSubject = ClassNarrative["subjects"][number];
export type NarrativeSummary = NonNullable<ClassNarrative["summary"]>;
export type NarrativeEvent = ClassNarrative["events"][number];
export type NarrativeGroup = NarrativeSubject["groups"][number];

const revisionTarget = z.object({ scope: z.enum(["GENERAL", "SUMMARY", "SUMMARY_PART", "SUBJECT", "SUBJECT_PART", "EVENT", "PHOTO"]), subject_id: z.string().optional(), event_id: z.string().optional(), student_id: z.string().optional(), level: z.number().int().min(1).max(LIMITS.SCALE_LEVELS_MAX).optional(), part: z.enum(NarrativePart).optional(), selected_text: z.string().max(800).optional(), source_text: z.string().max(600).optional() });
const revisionQuestion = z.object({ text: z.string().max(LIMITS.REPORT_COMMENT_MAX), by: z.string().max(200), at: z.string().max(40) });
const revisionItem = z.object({ id: z.string(), target: revisionTarget, comment: z.string(), status: z.enum(NarrativeRevisionStatus), question: revisionQuestion.optional(), closed: z.object({ by: z.string().max(200), at: z.string().max(40) }).optional(), replied_in: z.string().max(40).optional() });
export const narrativeReviewsResponseSchema = z.object({ data: z.array(z.object({ id: z.string(), decision: z.string(), comment: z.string(), phase: z.number().int().min(0).nullable().default(null), actor_name: z.string(), created_at: z.string(), target: revisionTarget.optional(), targets: z.array(revisionTarget).optional(), items: z.array(revisionItem).optional() })) });
export type NarrativeReview = z.infer<typeof narrativeReviewsResponseSchema>["data"][number];
export type NarrativeRevision = NarrativeRevisionTarget;

// The revision points an editor saved and has not sent yet, kept in the browser for the version of the narrative they were written on.
// `reply_to`: the unclear point a draft answers.
export const revisionReplyTo = z.object({ review_id: z.string().max(40), item_index: z.number().int().min(0).max(19) }).strict();
export const revisionDraftsSchema = z.object({ version: z.number().int().min(0), items: z.array(z.object({ target: revisionTarget.strict(), comment: z.string().min(1).max(LIMITS.REPORT_COMMENT_MAX), reply_to: revisionReplyTo.optional() }).strict()).max(20) }).strict();
export type RevisionReplyTo = z.infer<typeof revisionReplyTo>;
export type RevisionDrafts = z.infer<typeof revisionDraftsSchema>;

export const customEditsResponseSchema = z.object({
  data: z
    .array(z.object({ id: z.uuid(), student: z.object({ id: z.uuid(), full_name: z.string().max(LIMITS.STUDENT_NAME_MAX) }), text: z.string().max(LIMITS.REPORT_TEXT_MAX).default(""), subject_name: z.string().max(LIMITS.SUBJECT_NAME_MAX).nullable(), field: z.string().max(40), reason: z.string().max(LIMITS.NARRATIVE_CUSTOM_REASON_MAX), edited_by_name: z.string().max(200), created_at: z.string() }))
    .max(LIMITS.ROSTER_LIST_MAX * 20),
});
export type CustomEdit = z.infer<typeof customEditsResponseSchema>["data"][number];

export const narrativeApplyResponseSchema = z.object({ data: z.object({ written: z.number().int().min(0), kept: z.number().int().min(0), too_long: z.number().int().min(0) }).nullable() });

export const narrativeStatusesResponseSchema = z.object({ data: z.array(z.object({ kind: z.string(), key: z.string(), status: z.string() })) });

export const narrativesApproveResponseSchema = z.object({
  data: z.array(z.object({ class_id: z.uuid(), kind: z.enum(NarrativeKind), key: z.string().max(64), approved: z.boolean(), error: z.string().nullable() })).max(LIMITS.NARRATIVE_BATCH_MAX),
});
export type NarrativeApproveResult = z.infer<typeof narrativesApproveResponseSchema>["data"][number];
