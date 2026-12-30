import { z } from "zod";
import { IepCoverageStatus, IepDeliveryState, IepNoticeState, IepReportStatus, IepReportType, IepReviewDecision } from "#lib/constants/iep.ts";
import { IepNarrativeStatus } from "#lib/constants/iep-report-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { revisionItemSchema } from "./iep-revision.ts";

// Shapes from docs/server/api-iep.md, "Laporan".
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const email = z.string().max(LIMITS.EMAIL_MAX);

// Someone who acted on a report, with the role they have, so the teacher, the coordinator and anyone else can be told apart.
export const iepPersonSchema = z.object({
  name: z.string().min(1).max(LIMITS.MEMBER_NAME_MAX),
  email,
  role: z.string().max(LIMITS.ROLE_MAX),
  permissions: z.array(z.string().max(LIMITS.PERMISSION_KEY_MAX)).max(LIMITS.PERMISSIONS_MAX),
});
const goalText = z.string().min(1).max(LIMITS.IEP_TEXT_MAX);
const evidenceText = z.string().min(1).max(LIMITS.IEP_EVIDENCE_TEXT_MAX);
const context = z.string().max(LIMITS.IEP_EVIDENCE_CONTEXT_MAX).nullable();

// What the SE teacher writes about a month or a semester: trimmed, within the limit the server holds too.
// What is said of one goal of the mid semester report: trimmed, within the limit the server holds too.
export const goalNoteSchema = z.string().trim().max(LIMITS.IEP_GOAL_NOTE_MAX);

export const reportNarrativeSchema = z.string().trim().max(LIMITS.IEP_NARRATIVE_MAX);

// What the parents are asked to do, one point each: every point says something and is within the limit, and there are no more than the server holds.
export const reportRecommendationsSchema = z.array(z.string().trim().min(1).max(LIMITS.IEP_RECOMMENDATION_MAX)).max(LIMITS.IEP_RECOMMENDATIONS_MAX);

export const reportSnapshotSchema = z.object({
  student: z.object({ id: z.uuid(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) }),
  report_type: z.enum(IepReportType),
  period_start: date,
  period_end: date,
  generated_at: z.string(),
  // How many weeks the period asks for and how many were written: a report made before has neither.
  weeks_expected: z.number().int().min(0).optional(),
  weeks_written: z.number().int().min(0).optional(),
  // What the SE teacher wrote about a month or a semester.
  narrative: z.string().max(LIMITS.IEP_NARRATIVE_MAX).optional(),
  recommendations: z.array(z.string().max(LIMITS.IEP_RECOMMENDATION_MAX)).max(LIMITS.IEP_RECOMMENDATIONS_MAX).optional(),
  goal_notes: z.array(z.object({ goal_id: z.string(), text: z.string().max(LIMITS.IEP_GOAL_NOTE_MAX) })).max(LIMITS.IEP_GOAL_NOTES_MAX).optional(),
  goals: z
    .array(
      z.object({
        goal_id: z.uuid(),
        // Goal 1, Goal 2. A report made before the numbers has none.
        goal_number: z.number().int().positive().optional(),
        // Where the goal sits in the IEP of the semester, when it follows a short term goal: a report made before has none.
        short_goal: z.object({ id: z.uuid(), number: z.string() }).optional(),
        // Only a report made while a long term goal still had an area holds one.
        long_goal: z.object({ id: z.uuid(), number: z.string(), area: z.string().optional(), statement: z.string() }).optional(),
        goal_version_id: z.uuid(),
        goal_text: goalText,
        strategy_support: goalText,
        // Only a report made before the condition was written into the goal has criteria.
        success_criteria: goalText.optional(),
        status: z.enum(["ACTIVE", "ACHIEVED"]),
        latest_score: z.number().int().min(LIMITS.IEP_SCORE_MIN).max(LIMITS.IEP_SCORE_MAX),
        evidence_count: z.number().int().min(1),
      }),
    )
    .max(LIMITS.IEP_EVIDENCE_ENTRIES_MAX),
  entries: z.array(
    z.object({
      entry_id: z.uuid(),
      week_starting: date,
      goal_id: z.uuid(),
      score: z.number().int().min(LIMITS.IEP_SCORE_MIN).max(LIMITS.IEP_SCORE_MAX),
      achievement_confirmed: z.boolean(),
      strategy_support: evidenceText,
      response_outcome: z.string().min(1).max(LIMITS.IEP_EVIDENCE_OUTCOME_MAX),
      // A snapshot made before the notes were written once for the week has them here.
      strengths: evidenceText.optional(),
      support_needs: evidenceText.optional(),
      home_school_connection: evidenceText.optional(),
      activity: context.optional(),
      setting: context.optional(),
      frequency: context.optional(),
    }),
  ),
  week_notes: z
    .array(
      z.object({
        week_starting: date,
        strengths: z.string().max(LIMITS.IEP_EVIDENCE_TEXT_MAX),
        challenges: z.string().max(LIMITS.IEP_EVIDENCE_TEXT_MAX),
        special_note: z.string().max(LIMITS.IEP_EVIDENCE_TEXT_MAX).nullable(),
        home_school_points: z.array(z.string().max(LIMITS.IEP_HOME_POINT_MAX)).max(LIMITS.IEP_POINTS_MAX),
        // The photos of the week (documentation); a report made before has none.
        photos: z.array(z.object({ attachment_id: z.uuid(), name: z.string().min(1).max(LIMITS.IEP_ATTACHMENT_NAME_MAX) })).max(LIMITS.IEP_ATTACHMENTS_MAX).optional(),
      }),
    )
    .optional(),
});

// The people around a student that a text may name; an older server sends none.
export const studentWordsSchema = z
  .object({
    nick_name: z.string(),
    homeroom_teachers: z.array(z.string()),
    supporting_homeroom_teachers: z.array(z.string()),
    subject_teachers: z.array(z.object({ subject: z.string(), name: z.string() })),
    principal: z.string().nullable(),
    se_head: z.string().nullable(),
    guardians: z.array(z.object({ name: z.string(), relationship: z.enum(["FATHER", "MOTHER", "GUARDIAN"]) })),
  })
  .default({ nick_name: "", homeroom_teachers: [], supporting_homeroom_teachers: [], subject_teachers: [], principal: null, se_head: null, guardians: [] });
export type StudentWords = z.infer<typeof studentWordsSchema>;

export const reportSchema = z.object({
  id: z.uuid(),
  student: z.object({ id: z.uuid(), nis: z.string().max(LIMITS.NIS_MAX).nullable(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) }),
  // "9 Monte Rosa" and the SE teachers of the student, for the head of the printed report.
  class_label: z.string().nullable(),
  se_teachers: z.array(z.string()),
  student_words: studentWordsSchema,
  plan_id: z.uuid().nullable(),
  report_type: z.enum(IepReportType),
  period_start: date,
  period_end: date,
  status: z.enum(IepReportStatus),
  version: z.number().int().positive(),
  is_stale: z.boolean(),
  current: z.object({ id: z.uuid(), version_number: z.number().int().positive(), generated_at: z.string(), generated_by: iepPersonSchema, snapshot: reportSnapshotSchema }),
  reviews: z.array(
    z.object({
      id: z.uuid(),
      report_version: z.number().int().positive(),
      decision: z.enum(IepReviewDecision),
      comment: z.string().max(LIMITS.IEP_REPORT_COMMENT_MAX).nullable(),
      actor: iepPersonSchema,
      created_at: z.string(),
      // The fields a revision of a weekly report asked to be put right.
      items: z.array(revisionItemSchema).max(LIMITS.IEP_REVISION_ITEMS_MAX),
    }),
  ),
  // The days of the report are over: only then it can be sent for review.
  period_ended: z.boolean(),
  can_publish: z.boolean(),
  // The coordinator can mail again the guardians who did not get the email.
  can_resend: z.boolean(),
  // How the approved weekly report goes to the guardians; null for any other report.
  delivery: z
    .object({
      state: z.enum(IepDeliveryState).nullable(),
      send_on: date.nullable(),
      sent_at: z.string().nullable(),
      guardian_count: z.number().int().min(0),
      acknowledged_count: z.number().int().min(0),
      note: z.string().max(LIMITS.IEP_REASON_MAX).nullable(),
      can_send: z.boolean(),
    })
    .nullable(),
  publication: z
    .object({
      number: z.number().int().positive(),
      report_version: z.number().int().positive(),
      published_at: z.string(),
      published_by: iepPersonSchema,
      guardian_count: z.number().int().min(0),
      acknowledged_count: z.number().int().min(0),
    })
    .nullable(),
});

export const reportItemSchema = z.object({
  id: z.uuid(),
  student: z.object({ id: z.uuid(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) }),
  plan_id: z.uuid().nullable(),
  report_type: z.enum(IepReportType),
  period_start: date,
  period_end: date,
  status: z.enum(IepReportStatus),
  version: z.number().int().positive(),
  is_stale: z.boolean(),
  period_ended: z.boolean(),
  in_progress: z.boolean(),
  version_number: z.number().int().positive(),
  generated_at: z.string(),
  updated_at: z.string(),
  published_at: z.string().nullable(),
  // Only the list of the students of a period says how far the narrative has come.
  narrative: z.object({ status: z.enum(IepNarrativeStatus).nullable(), done: z.number().int().min(0), total: z.number().int().min(0) }).optional(),
});

export const reportPeriodsResponseSchema = z.object({ data: z.object({ items: z.array(z.object({ period_start: date, period_end: date })).max(LIMITS.IEP_REPORT_PERIODS_MAX) }) });

export const reportListSchema = z.object({
  items: z.array(reportItemSchema).max(LIMITS.IEP_REPORT_SIZE_MAX),
  paging: z.object({ page: z.number().int().min(1), size: z.number().int().min(1).max(LIMITS.IEP_REPORT_SIZE_MAX), total: z.number().int().min(0), total_pages: z.number().int().min(0) }),
});

// What the guardians will read: the copy made for them, shown to the staff before it is sent.
export const guardianCopySchema = z.object({
  student: z.object({ id: z.uuid(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) }),
  report_type: z.enum(IepReportType),
  period_start: date,
  period_end: date,
  published_at: z.string(),
  class_label: z.string().nullable(),
  se_teachers: z.array(z.string()),
  // The whole report, as the sheet the staff print holds it.
  snapshot: reportSnapshotSchema,
});
export const guardianPreviewSchema = guardianCopySchema;
export const guardianPreviewResponseSchema = z.object({ data: guardianPreviewSchema });

export const publicationListSchema = z.object({
  items: z.array(
    z.object({
      id: z.uuid(),
      number: z.number().int().positive(),
      status: z.enum(["PUBLISHED", "SUPERSEDED"]),
      report_version: z.number().int().positive(),
      published_at: z.string(),
      published_by: iepPersonSchema,
      guardians: z
        .array(
          z.object({
            id: z.uuid(),
            full_name: z.string().max(LIMITS.STUDENT_NAME_MAX),
            relationship: z.string().max(LIMITS.GUARDIAN_RELATIONSHIP_MAX),
            acknowledged_at: z.string().nullable(),
            // The email that told this guardian address the report was waiting; null for a publication made before it was kept.
            notice: z.object({ state: z.enum(IepNoticeState), at: z.string(), error: z.string().max(LIMITS.IEP_REASON_MAX).nullable() }).nullable(),
          }),
        )
        .max(LIMITS.GUARDIANS_PER_STUDENT_MAX),
    }),
  ),
});

export const coverageSchema = z.object({
  plan_id: z.uuid(),
  period_start: date,
  period_end: date,
  period_ended: z.boolean(),
  complete: z.boolean(),
  weeks: z.array(z.object({ week_starting: date, status: z.enum(IepCoverageStatus), note: z.string().max(LIMITS.HOLIDAY_NAME_MAX * 4).nullable() })).max(LIMITS.IEP_COVERAGE_WEEKS_MAX),
});
export const coverageResponseSchema = z.object({ data: coverageSchema });

export const reportResponseSchema = z.object({ data: reportSchema });
export const publicationListResponseSchema = z.object({ data: publicationListSchema });
export const reportListResponseSchema = z.object({ data: reportListSchema });

export type GuardianPreview = z.infer<typeof guardianPreviewSchema>;
export type IepPublicationList = z.infer<typeof publicationListSchema>;
export type IepReport = z.infer<typeof reportSchema>;
export type IepReportItem = z.infer<typeof reportItemSchema>;
export type IepCoverage = z.infer<typeof coverageSchema>;
export type IepReportList = z.infer<typeof reportListSchema>;
export type IepReportSnapshot = z.infer<typeof reportSnapshotSchema>;

