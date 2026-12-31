import { z } from "zod";
import { IepAttachmentType, IepEvidenceState, IepEvidenceVersionAction } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-iep.md, "Bukti mingguan".
const person = z.object({ person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), name: z.string().max(LIMITS.MEMBER_NAME_MAX), email: z.string().max(LIMITS.EMAIL_MAX) });
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = z.string().min(1).max(LIMITS.IEP_EVIDENCE_TEXT_MAX);
const weekText = z.string().max(LIMITS.IEP_EVIDENCE_TEXT_MAX);

export const evidenceGoalSchema = z.object({
  id: z.uuid(),
  number: z.number().int().positive(),
  // Its number in the Plan IEP (1.1); null for a goal that follows no short term goal.
  short_goal_number: z.string().nullable(),
  lifecycle_version: z.number().int().positive(),
  goal_text: z.string().min(1).max(LIMITS.IEP_TEXT_MAX),
  // Empty when the short term goal has no strategy.
  strategy_support: z.string().max(LIMITS.IEP_TEXT_MAX),
  owners: z.array(person).max(LIMITS.IEP_OWNERS_MAX),
  can_write: z.boolean(),
});

export const evidenceEntrySchema = z.object({
  id: z.uuid(),
  goal_id: z.uuid(),
  goal_text: z.string().min(1).max(LIMITS.IEP_TEXT_MAX),
  goal_version: z.number().int().positive(),
  goal_lifecycle_version: z.number().int().positive(),
  score: z.number().int().min(LIMITS.IEP_SCORE_MIN).max(LIMITS.IEP_SCORE_MAX),
  achievement_confirmed: z.boolean(),
  strategy_support: text,
  response_outcome: z.string().min(1).max(LIMITS.IEP_EVIDENCE_OUTCOME_MAX),
  author: z.string().max(LIMITS.EMAIL_MAX),
  updated_at: z.string(),
});

export const attachmentSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(LIMITS.IEP_ATTACHMENT_NAME_MAX),
  content_type: z.enum(IepAttachmentType),
  size_bytes: z.number().int().min(1).max(LIMITS.IEP_ATTACHMENT_BYTES_MAX),
  created_at: z.string(),
  uploaded_by: z.string().max(LIMITS.EMAIL_MAX),
  can_delete: z.boolean(),
});

export const evidenceSchema = z.object({
  student: z.object({ id: z.uuid(), nis: z.string().max(LIMITS.NIS_MAX).nullable(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) }),
  week_starting: date,
  state: z.enum(IepEvidenceState),
  version: z.number().int().min(0),
  submitted_at: z.string().nullable(),
  goals: z.array(evidenceGoalSchema).max(LIMITS.IEP_EVIDENCE_ENTRIES_MAX),
  entries: z.array(evidenceEntrySchema).max(LIMITS.IEP_EVIDENCE_ENTRIES_MAX),
  strengths: weekText,
  challenges: weekText,
  special_note: weekText.nullable(),
  home_school_points: z.array(z.string().min(1).max(LIMITS.IEP_HOME_POINT_MAX)).max(LIMITS.IEP_POINTS_MAX),
  month_observation: z.string().max(LIMITS.IEP_NARRATIVE_MAX).default(""),
  month_recommendations: z.array(z.string().max(LIMITS.IEP_RECOMMENDATION_MAX)).max(LIMITS.IEP_RECOMMENDATIONS_MAX).default([]),
  last_week_of_month: z.boolean().default(false),
  attachments: z.array(attachmentSchema).max(LIMITS.IEP_ATTACHMENTS_MAX),
  no_school: z.boolean(),
  holiday_names: z.array(z.string().max(LIMITS.HOLIDAY_NAME_MAX)).max(LIMITS.IEP_COVERAGE_HOLIDAYS_MAX),
  can_write: z.boolean(),
  can_manage: z.boolean(),
  review_status: z.enum(["IN_REVIEW", "APPROVED", "REVISION_REQUESTED"]).nullable().default(null),
  review_note: z.string().max(LIMITS.IEP_EVIDENCE_TEXT_MAX).nullable().default(null),
  // While the week is in review: whether the reader decides on it, and whether nobody set as a reviewer can.
  can_review: z.boolean().default(false),
  review_blocked: z.boolean().default(false),
});

export const evidenceWeeksSchema = z.object({
  items: z.array(z.object({ week_starting: date, state: z.enum(IepEvidenceState), version: z.number().int().min(0), entry_count: z.number().int().min(0), submitted_at: z.string().nullable() })).max(LIMITS.IEP_WEEKS_SIZE_MAX),
  no_school_weeks: z.array(date).max(LIMITS.IEP_WEEKS_SIZE_MAX),
});

export const evidenceResponseSchema = z.object({ data: evidenceSchema });
export const evidenceWeeksResponseSchema = z.object({ data: evidenceWeeksSchema });

export type EvidenceGoal = z.infer<typeof evidenceGoalSchema>;
export type EvidenceAttachment = z.infer<typeof attachmentSchema>;
export type EvidenceEntry = z.infer<typeof evidenceEntrySchema>;
export type Evidence = z.infer<typeof evidenceSchema>;
export type EvidenceWeeks = z.infer<typeof evidenceWeeksSchema>;

// What the server takes for one goal of a week.
export type EvidenceEntryBody = {
  goal_id: string;
  expected_goal_lifecycle_version: number;
  score: number;
  achievement_confirmed: boolean;
  strategy_support: string;
  response_outcome: string;
};

// What the server takes for the whole week besides its goals.
export type EvidenceWeekNotesBody = { strengths: string; challenges: string; special_note: string | null; home_school_points: string[] };

// One version of the evidence of a week, as it was kept: the notes of the week and the entry of each goal with the goal as it was worded.
export const evidenceVersionSnapshotSchema = z.object({
  strengths: weekText,
  challenges: weekText,
  special_note: weekText.nullable(),
  home_school_points: z.array(z.string().max(LIMITS.IEP_HOME_POINT_MAX)).max(LIMITS.IEP_POINTS_MAX),
  entries: z
    .array(
      z.object({
        goal_id: z.uuid(),
        goal_text: z.string().max(LIMITS.IEP_TEXT_MAX),
        score: z.number().int().min(LIMITS.IEP_SCORE_MIN).max(LIMITS.IEP_SCORE_MAX),
        achievement_confirmed: z.boolean(),
        strategy_support: z.string().max(LIMITS.IEP_EVIDENCE_TEXT_MAX),
        response_outcome: z.string().max(LIMITS.IEP_EVIDENCE_OUTCOME_MAX),
      }),
    )
    .max(LIMITS.IEP_EVIDENCE_ENTRIES_MAX),
});
export const evidenceVersionSchema = z.object({
  version_number: z.number().int().min(1),
  action: z.enum(IepEvidenceVersionAction),
  author: z.string().max(LIMITS.EMAIL_MAX),
  created_at: z.string(),
  entry_count: z.number().int().min(0),
  snapshot: evidenceVersionSnapshotSchema,
});
export const evidenceVersionsResponseSchema = z.object({ data: z.object({ items: z.array(evidenceVersionSchema).max(LIMITS.IEP_EVIDENCE_VERSIONS_MAX) }) });
export type EvidenceVersion = z.infer<typeof evidenceVersionSchema>;
export type EvidenceVersionSnapshot = z.infer<typeof evidenceVersionSnapshotSchema>;
