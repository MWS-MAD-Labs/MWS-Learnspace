import { z } from "zod";
import { IepEvidenceState, IepGoalReviewStatus, IepGoalStatus, IepOutstanding, IepOverviewReason, IepNoteField, IepPlanStatus, IepReportStatus, IepReportType, SpecialNeedType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-iep.md.
const person = z.object({ person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), name: z.string().max(LIMITS.MEMBER_NAME_MAX), email: z.string().max(LIMITS.EMAIL_MAX) });
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
// Read, not written: a point from before the limit of a point may be longer than one can be written now.
const strategies = z.array(z.string().min(1).max(LIMITS.IEP_TEXT_MAX)).max(LIMITS.IEP_POINTS_MAX);
const points = strategies.min(1);

export const iepVersionSchema = z.object({
  id: z.uuid(),
  version: z.number().int().positive(),
  goal_points: points,
  // Empty when the short term goal it comes from has no strategy.
  strategy_points: strategies,
  // The short term goal of the IEP of the semester this goal follows, with its number ("1.1"); null when it was written without one.
  short_goal: z.object({ id: z.uuid(), number: z.string().nullable() }).nullable(),
  owners: z.array(person).max(LIMITS.IEP_OWNERS_MAX),
  // Where the student stood before the goal began; both are optional.
  baseline_score: z.number().int().min(1).max(5).nullable().optional(),
  baseline_response: z.string().max(LIMITS.IEP_BASELINE_RESPONSE_MAX).nullable().optional(),
  created_at: z.string(),
  created_by: z.string().max(LIMITS.EMAIL_MAX),
});

export const iepGoalSchema = z.object({
  id: z.uuid(),
  number: z.number().int().positive(),
  status: z.enum(IepGoalStatus),
  review_status: z.enum(IepGoalReviewStatus),
  lifecycle_version: z.number().int().positive(),
  achieved_at: z.string().nullable(),
  can_delete: z.boolean(),
  current: iepVersionSchema,
  history: z.array(iepVersionSchema),
});

export const iepNoteSchema = z.object({
  id: z.uuid(),
  goal_id: z.uuid().nullable(),
  // The part of the goal a plan sent back asks to revise.
  field: z.enum(IepNoteField).nullable().optional(),
  text: z.string().min(1).max(LIMITS.IEP_NOTE_MAX),
  author: z.string().max(LIMITS.EMAIL_MAX),
  created_at: z.string(),
  resolved_at: z.string().nullable(),
});

// The period of a plan, as the server names it.
export const iepPlanInfoSchema = z.object({
  id: z.uuid(),
  period_start: date,
  period_end: date,
  weeks: z.number().int().min(1),
  copied_from_id: z.uuid().nullable(),
  // The month the week counts for (YYYY-MM), its place in the month, how many days it lasts, and what it closes.
  month: z.string().regex(/^\d{4}-\d{2}$/),
  week_number: z.number().int().min(1).max(LIMITS.IEP_WEEKS_PER_MONTH_MAX),
  days: z.number().int().min(1).max(LIMITS.IEP_PLAN_DAYS_MAX),
  closing: z.array(z.enum(["MONTH", "MID_SEMESTER", "SEMESTER"])).max(3),
});

const iepReportRefSchema = z.object({ id: z.uuid(), status: z.string().max(LIMITS.IEP_STATUS_MAX) });

// A week of a plan: a plan holds the weeks of a school year, each with where its evidence stands and its weekly report.
export const iepPlanUnitSchema = z.object({
  week_starting: date,
  week_number: z.number().int().min(1).max(LIMITS.IEP_WEEKS_PER_MONTH_MAX),
  evidence_state: z.enum(IepEvidenceState),
  report: iepReportRefSchema.nullable(),
});

export const iepPlanItemSchema = iepPlanInfoSchema.extend({
  plan_status: z.enum(IepPlanStatus),
  goal_count: z.number().int().min(0),
  evidence_state: z.enum(IepEvidenceState),
  report: iepReportRefSchema.nullable(),
  units: z.array(iepPlanUnitSchema).max(LIMITS.IEP_PLAN_UNITS_MAX),
});
export const iepPlanListResponseSchema = z.object({ data: z.object({ items: z.array(iepPlanItemSchema).max(LIMITS.IEP_PLANS_MAX) }) });

export const iepDesignSchema = z.object({
  plan: iepPlanInfoSchema.nullable(),
  student: z.object({
    id: z.uuid(),
    nis: z.string().max(LIMITS.NIS_MAX).nullable(),
    full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX),
    special_need_types: z.array(z.enum(SpecialNeedType)),
    learning_support_summary: z.string().max(LIMITS.LEARNING_SUPPORT_SUMMARY_MAX).nullable(),
    classroom_accommodations: z.string().max(LIMITS.CLASSROOM_ACCOMMODATIONS_MAX).nullable(),
    class: z.object({ id: z.uuid(), name: z.string().min(1).max(LIMITS.CLASS_NAME_MAX) }).nullable(),
  }),
  plan_status: z.enum(IepPlanStatus),
  version: z.number().int().min(0),
  goals: z.array(iepGoalSchema),
  supports: z.array(person),
  can_write: z.boolean(),
  can_manage: z.boolean(),
  notes: z.array(iepNoteSchema).max(LIMITS.IEP_NOTES_READ_MAX),
  open_note_count: z.number().int().min(0),
  // The Plan IEP of the semester of the week is approved: the weekly work and the reports wait for it.
  plan_iep_approved: z.boolean(),
  // The semesters of the plan and any other with an approved Plan IEP: whether a week is open is told from these.
  plan_iep_semesters: z.array(z.object({ name: z.string().min(1), start_date: date, end_date: date, approved: z.boolean() })).max(LIMITS.IEP_PAGE_SIZE_MAX),
});

export const iepStudentSchema = z.object({
  plan: iepPlanInfoSchema.nullable(),
  student: z.object({ id: z.uuid(), nis: z.string().max(LIMITS.NIS_MAX).nullable(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) }),
  class: z.object({ id: z.uuid(), name: z.string().min(1).max(LIMITS.CLASS_NAME_MAX) }).nullable(),
  plan_status: z.enum(IepPlanStatus),
  plan_version: z.number().int().min(0),
  open_note_count: z.number().int().min(0),
  active_goal_count: z.number().int().min(0),
  outstanding_actions: z.array(z.enum(IepOutstanding)),
  owners: z.array(z.string().max(LIMITS.MEMBER_NAME_MAX)),
  need_types: z.array(z.enum(SpecialNeedType)),
  support_teacher: z.string().max(LIMITS.MEMBER_NAME_MAX).nullable(),
  awaiting_review: z.number().int().min(0),
  overdue_weeks: z.number().int().min(0),
  updated_at: z.string().nullable(),
});

export const iepListSchema = z.object({
  items: z.array(iepStudentSchema).max(LIMITS.IEP_PAGE_SIZE_MAX),
  paging: z.object({ page: z.number().int().min(1), size: z.number().int().min(1).max(LIMITS.IEP_PAGE_SIZE_MAX), total: z.number().int().min(0), total_pages: z.number().int().min(1) }),
});

export const iepDesignResponseSchema = z.object({ data: iepDesignSchema });
export const iepListResponseSchema = z.object({ data: iepListSchema });

// A week of the master data the plans follow: four a month, the last one to the end of the month.
export const iepCalendarWeekSchema = z.object({
  id: z.uuid(),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  week_number: z.number().int().min(1).max(LIMITS.IEP_WEEKS_PER_MONTH_MAX),
  start_date: date,
  end_date: date,
  days: z.number().int().min(1).max(LIMITS.IEP_WEEK_DAYS_MAX),
  closing: z.array(z.enum(["MONTH", "MID_SEMESTER", "SEMESTER"])).max(3),
  semester_id: z.uuid(),
  // A person moved its dates, and a plan of it already holds submitted evidence or a report (then its dates stay).
  edited: z.boolean(),
  locked: z.boolean(),
  started: z.boolean(),
});
export const iepWeekResponseSchema = z.object({ data: iepCalendarWeekSchema });
export const iepWeeksResponseSchema =z.object({ data: z.object({ items: z.array(iepCalendarWeekSchema).max(LIMITS.IEP_CALENDAR_WEEKS_MAX) }) });

// The students an SE teacher still owes evidence for this week.
export const iepWorkSchema = z.object({
  items: z
    .array(
      z.object({
        student: z.object({ id: z.uuid(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) }),
        plan: iepPlanInfoSchema,
        state: z.enum([IepEvidenceState.NOT_STARTED, IepEvidenceState.DRAFT]),
        goal_count: z.number().int().min(1).max(LIMITS.IEP_EVIDENCE_ENTRIES_MAX),
      }),
    )
    .max(LIMITS.IEP_WORK_MAX),
  total: z.number().int().min(0),
  // The Plan IEPs, weeks and reports sent back to them.
  revisions: z.number().int().min(0).default(0),
  attention: z.boolean(),
});
export const iepWorkResponseSchema = z.object({ data: iepWorkSchema });

export const iepQueueCountsSchema = z.object({ all: z.number().int().min(0), reports_to_review: z.number().int().min(0), waiting: z.number().int().min(0), attention: z.boolean() });
export const iepQueueCountsResponseSchema = z.object({ data: iepQueueCountsSchema });

export type IepVersion = z.infer<typeof iepVersionSchema>;
export type IepGoal = z.infer<typeof iepGoalSchema>;
export type IepDesign = z.infer<typeof iepDesignSchema>;
export type IepStudent = z.infer<typeof iepStudentSchema>;
export type IepList = z.infer<typeof iepListSchema>;
export type IepQueueCounts = z.infer<typeof iepQueueCountsSchema>;
export type IepPlanInfo = z.infer<typeof iepPlanInfoSchema>;
export type IepPlanItem = z.infer<typeof iepPlanItemSchema>;
export type IepPlanUnit = z.infer<typeof iepPlanUnitSchema>;
export type IepWork = z.infer<typeof iepWorkSchema>;
export type IepWorkItem = IepWork["items"][number];
export type IepCalendarWeek = z.infer<typeof iepCalendarWeekSchema>;
export type IepNote = z.infer<typeof iepNoteSchema>;

// Shapes from docs/server/api-iep.md, "Progres siswa".
const weekDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const iepProgressSchema = z.object({
  goals: z.array(
    z.object({
      goal_id: z.uuid(),
      number: z.number().int().positive(),
      goal_text: z.string().max(LIMITS.IEP_TEXT_MAX),
      status: z.enum(["ACTIVE", "ACHIEVED"]),
      points: z.array(z.object({ week_starting: weekDate, score: z.number().int().min(LIMITS.IEP_SCORE_MIN).max(LIMITS.IEP_SCORE_MAX) })).max(LIMITS.IEP_PROGRESS_WEEKS),
    }),
  ),
  summary: z.object({
    active_goals: z.number().int().min(0),
    achieved_goals: z.number().int().min(0),
    weeks_submitted: z.number().int().min(0),
    weeks_expected: z.number().int().min(0),
    reports_awaiting_review: z.number().int().min(0),
  }),
});
// How the goals of a student went. `short_number` and `semester_id` come from the Plan IEP the goal was written in, null for a goal without one;
// `weeks` are those it was picked for, and a goal carried from plan to plan is one series.
export const iepStudentProgressSchema = z.object({
  goals: z.array(
    z.object({
      chain_id: z.uuid(),
      goal_id: z.uuid(),
      number: z.number().int().positive(),
      short_number: z.string().nullable(),
      semester_id: z.uuid().nullable(),
      goal_text: z.string().max(LIMITS.IEP_TEXT_MAX),
      status: z.enum(IepGoalStatus),
      weeks: z.array(weekDate),
      points: z.array(z.object({ week_starting: weekDate, score: z.number().int().min(LIMITS.IEP_SCORE_MIN).max(LIMITS.IEP_SCORE_MAX) })),
    }),
  ),
  semesters: z.array(z.object({ id: z.uuid(), name: z.string(), start_date: weekDate, end_date: weekDate })),
  weeks: z.array(z.object({ week_starting: weekDate, month: z.string().regex(/^\d{4}-\d{2}$/), semester_id: z.uuid().nullable(), asked: z.boolean(), submitted: z.boolean() })),
});
export const iepStudentProgressResponseSchema = z.object({ data: iepStudentProgressSchema });
export type IepStudentProgress = z.infer<typeof iepStudentProgressSchema>;
export const iepProgressResponseSchema = z.object({ data: iepProgressSchema });
export type IepProgress = z.infer<typeof iepProgressSchema>;

// The overview of all the students of the SE teacher.
export const iepOverviewSchema = z.object({
  period: z.object({ start: z.string(), end: z.string() }),
  students: z.number().int().min(0),
  goals: z.object({ active: z.number().int().min(0), achieved: z.number().int().min(0) }),
  weeks: z.object({ submitted: z.number().int().min(0), expected: z.number().int().min(0) }),
  reports: z.array(z.object({ report_type: z.enum(IepReportType), status: z.enum(IepReportStatus), count: z.number().int().min(0) })),
  trend: z.array(z.object({ week_starting: z.string(), average_score: z.number(), scored: z.number().int().min(0) })),
  distribution: z.array(z.object({ score: z.number().int(), count: z.number().int().min(0) })).max(LIMITS.IEP_SCORE_MAX),
  attention: z.array(z.object({ student: z.object({ id: z.uuid(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) }), reasons: z.array(z.enum(IepOverviewReason)) })).max(LIMITS.IEP_OVERVIEW_ATTENTION_MAX),
});
export const iepOverviewResponseSchema = z.object({ data: iepOverviewSchema });
export type IepOverview = z.infer<typeof iepOverviewSchema>;

// The goals of a week to score, gathered by their words: each item is the goal of one student.
export const iepScoreBoardResponseSchema = z.object({
  data: z.object({
    week_starting: z.string(),
    groups: z
      .array(
        z.object({
          key: z.string().min(1).max(LIMITS.IEP_TEXT_MAX * 2 + 1),
          goal_text: z.string().min(1).max(LIMITS.IEP_TEXT_MAX),
          strategy_support: z.string().max(LIMITS.IEP_TEXT_MAX),
          items: z.array(z.object({ goal_id: z.uuid(), student: z.object({ id: z.uuid(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) }), score: z.number().int().min(LIMITS.IEP_SCORE_MIN).max(LIMITS.IEP_SCORE_MAX).nullable(), previous_score: z.number().int().min(LIMITS.IEP_SCORE_MIN).max(LIMITS.IEP_SCORE_MAX).nullable(), achieved: z.boolean(), locked: z.boolean() })).max(LIMITS.IEP_PAGE_SIZE_MAX * 10),
        }),
      )
      .max(LIMITS.IEP_PAGE_SIZE_MAX * 10),
  }),
});
export type IepScoreBoard = z.infer<typeof iepScoreBoardResponseSchema>["data"];
export type IepScoreGroup = IepScoreBoard["groups"][number];

export const iepWeekPhotosResponseSchema = z.object({
  data: z.object({
    week_starting: z.string(),
    photos: z
      .array(
        z.object({
          key: z.string().length(64),
          name: z.string().min(1).max(LIMITS.IEP_ATTACHMENT_NAME_MAX),
          content_type: z.string(),
          size_bytes: z.number().int().min(0),
          created_at: z.string(),
          uploaded_by: z.string(),
          students: z.array(z.object({ student_id: z.uuid(), attachment_id: z.uuid() })).min(1).max(LIMITS.IEP_WEEK_PHOTO_STUDENTS_MAX),
        }),
      )
      .max(LIMITS.IEP_ATTACHMENTS_MAX * LIMITS.IEP_WEEK_PHOTO_STUDENTS_MAX),
  }),
});
export type IepWeekPhotos = z.infer<typeof iepWeekPhotosResponseSchema>["data"];
export type IepWeekPhoto = IepWeekPhotos["photos"][number];

// Where each student stands for the week, and what sending the week came to.
export const iepWeekSendResponseSchema = z.object({
  data: z.object({
    week_starting: z.string(),
    items: z
      .array(
        z.object({
          student: z.object({ id: z.uuid(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) }),
          plan_id: z.uuid(),
          goals: z.number().int().min(0),
          scored: z.number().int().min(0),
          written: z.number().int().min(0),
          notes_ready: z.boolean(),
          last_week: z.boolean().default(false),
          documents: z.number().int().min(0),
          submitted: z.boolean(),
          ready: z.boolean(),
          review_status: z.enum(["IN_REVIEW", "REVISION_REQUESTED", "APPROVED"]).nullable(),
          review_note: z.string().max(LIMITS.IEP_REASON_MAX).nullable(),
        }),
      )
      .max(LIMITS.IEP_PAGE_SIZE_MAX * 10),
  }),
});
// What the coordinator decided about the weeks sent: who was done, and who was passed over and why.
export const iepWeekReviewDecisionResponseSchema = z.object({ data: z.object({ done: z.array(z.uuid()), skipped: z.array(z.object({ student_id: z.uuid(), reason: z.string().max(64) })) }) });
export type IepWeekReviewDecision = z.infer<typeof iepWeekReviewDecisionResponseSchema>["data"];
export type IepWeekSend = z.infer<typeof iepWeekSendResponseSchema>["data"];
export type IepWeekSendRow = IepWeekSend["items"][number];
