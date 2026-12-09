import { z } from "zod";
import { IepEvidenceState, IepGoalReviewStatus, IepGoalStatus, IepOutstanding, IepOverviewReason, IepNoteField, IepPlanBoardSkip, IepPlanStatus, IepWeekPlanStatus, IepReportStatus, IepReportType, SpecialNeedType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-iep.md.
const person = z.object({ person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), name: z.string().max(LIMITS.MEMBER_NAME_MAX), email: z.string().max(LIMITS.EMAIL_MAX) });
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
// Read, not written: a point from before the limit of a point may be longer than one can be written now.
const points = z.array(z.string().min(1).max(LIMITS.IEP_TEXT_MAX)).min(1).max(LIMITS.IEP_POINTS_MAX);

export const iepVersionSchema = z.object({
  id: z.uuid(),
  version: z.number().int().positive(),
  goal_points: points,
  strategy_points: points,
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
  days: z.number().int().min(1).max(LIMITS.IEP_WEEK_DAYS_MAX),
  closing: z.array(z.enum(["MONTH", "MID_SEMESTER", "SEMESTER"])).max(3),
});

const iepReportRefSchema = z.object({ id: z.uuid(), status: z.string().max(LIMITS.IEP_STATUS_MAX) });

// A week of a plan: a plan holds the weeks of a month, each with where its evidence stands and its weekly report.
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
  units: z.array(iepPlanUnitSchema).max(LIMITS.IEP_WEEKS_PER_MONTH_MAX),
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
});

export const iepStudentSchema = z.object({
  plan: iepPlanInfoSchema.nullable(),
  student: z.object({ id: z.uuid(), nis: z.string().max(LIMITS.NIS_MAX).nullable(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) }),
  class: z.object({ id: z.uuid(), name: z.string().min(1).max(LIMITS.CLASS_NAME_MAX) }).nullable(),
  plan_status: z.enum(IepPlanStatus),
  plan_version: z.number().int().min(0),
  ready_to_mark: z.boolean(),
  ready_plan_count: z.number().int().min(0).max(LIMITS.IEP_PLANS_MAX),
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
  attention: z.boolean(),
});
export const iepWorkResponseSchema = z.object({ data: iepWorkSchema });

export const iepQueueCountsSchema = z.object({ all: z.number().int().min(0), ready_to_mark: z.number().int().min(0), reports_to_review: z.number().int().min(0), attention: z.boolean() });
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

export type IepGoalBody = {
  goal_points: string[];
  strategy_points: string[];
  short_goal_id: string | null;
  baseline_score?: number | null;
  baseline_response?: string | null;
  // The week of the plan the goal is written for; the current week when left out.
  week_starting?: string;
};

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
// How each goal of a student went over the whole school year: a goal carried from month to month is one series.
export const iepStudentProgressSchema = z.object({
  goals: z.array(
    z.object({
      chain_id: z.uuid(),
      number: z.number().int().positive(),
      goal_text: z.string().max(LIMITS.IEP_TEXT_MAX),
      status: z.enum(["ACTIVE", "ACHIEVED"]),
      points: z.array(z.object({ week_starting: weekDate, score: z.number().int().min(LIMITS.IEP_SCORE_MIN).max(LIMITS.IEP_SCORE_MAX) })),
    }),
  ),
  semesters: z.array(z.object({ id: z.uuid(), name: z.string(), start_date: weekDate, end_date: weekDate })),
  summary: z.object({
    active_goals: z.number().int().min(0),
    achieved_goals: z.number().int().min(0),
    weeks_submitted: z.number().int().min(0),
    weeks_expected: z.number().int().min(0),
    reports_awaiting_review: z.number().int().min(0),
  }),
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

// The plan of a month for all the students of the SE teacher, and what writing goals for many of them came to.
export type IepWeekProgress = { week: string; total: number; written: number; in_review: number; approved: number };
export const iepPlanBoardSchema = z.object({
  month: z.string(),
  week: z.string().nullable(),
  weeks: z.array(z.string()).max(LIMITS.IEP_WEEKS_PER_MONTH_MAX),
  week_progress: z.array(z.object({ week: z.string(), total: z.number().int().min(0), written: z.number().int().min(0), in_review: z.number().int().min(0), approved: z.number().int().min(0) })).max(LIMITS.IEP_WEEKS_PER_MONTH_MAX),
  items: z.array(
    z.object({
      student: z.object({ id: z.uuid(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) }),
      plan_id: z.uuid(),
      plan_status: z.enum(IepPlanStatus),
      active_goal_count: z.number().int().min(0),
      fillable: z.boolean(),
      previous_goal_count: z.number().int().min(0),
      week_status: z.enum(IepWeekPlanStatus),
      week_version: z.number().int().min(0),
      needs_previous_week: z.string().nullable().default(null),
      week_goals: z.array(z.object({ id: z.uuid(), goal_text: z.string().max(LIMITS.IEP_TEXT_MAX), strategy_support: z.string().max(LIMITS.IEP_TEXT_MAX), introduced_week: z.string() })).max(LIMITS.IEP_PLAN_BOARD_GOALS_MAX * 10),
      revision_notes: z.array(z.object({ id: z.uuid(), goal_text: z.string().max(LIMITS.IEP_TEXT_MAX).nullable(), field: z.enum(IepNoteField).nullable(), text: z.string().max(LIMITS.IEP_NOTE_MAX) })).max(LIMITS.IEP_PLAN_BOARD_GOALS_MAX * 10),
    }),
  ),
  // The goals of the week written together; the id is null for goals written before groups were kept.
  groups: z
    .array(
      z.object({
        id: z.uuid().nullable(),
        is_rest: z.boolean(),
        students: z.array(z.object({ id: z.uuid(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) })).max(LIMITS.IEP_PAGE_SIZE_MAX * 10),
        goals: z.array(z.object({ goal_text: z.string().max(LIMITS.IEP_TEXT_MAX), strategy_support: z.string().max(LIMITS.IEP_TEXT_MAX) })).max(LIMITS.IEP_PLAN_BOARD_GOALS_MAX),
        editable: z.boolean(),
      }),
    )
    .max(LIMITS.IEP_PLAN_BOARD_GROUPS_MAX * 10)
    .default([]),
});
// The plan of each week of a plan, as it is after a week is sent or decided.
export const iepWeekPlanListResponseSchema = z.object({ data: z.object({ plan_id: z.uuid(), weeks: z.array(z.object({ week_starting: z.string(), status: z.enum(IepWeekPlanStatus), version: z.number().int().min(0), goal_count: z.number().int().min(0) })).max(LIMITS.IEP_CALENDAR_WEEKS_MAX) }) });
export const iepPlanBoardResponseSchema = z.object({ data: iepPlanBoardSchema });
export const iepPlanBoardResultSchema = z.object({
  data: z.object({
    applied: z.array(z.object({ student_id: z.uuid(), plan_id: z.uuid(), goal_count: z.number().int().min(0) })),
    skipped: z.array(z.object({ student_id: z.uuid(), reason: z.enum(IepPlanBoardSkip) })),
  }),
});
export type IepPlanBoard = z.infer<typeof iepPlanBoardSchema>;
export type IepPlanBoardRow = IepPlanBoard["items"][number];
export type IepPlanBoardGroupInfo = IepPlanBoard["groups"][number];
export type IepPlanBoardResult = z.infer<typeof iepPlanBoardResultSchema>["data"];
export type IepPlanBoardGroupBody = { month: string; student_ids?: string[]; goals: { goal_points: string[]; strategy_points: string[] }[] };
export type IepPlanBoardBody = { month: string; week: string | null; groups: { student_ids: string[]; is_rest: boolean; goals: { goal_points: string[]; strategy_points: string[] }[] }[] };

// What sending or approving the plans of a week for all students came to.
export const iepWeekBulkResponseSchema = z.object({ data: z.object({ done: z.array(z.uuid()), skipped: z.array(z.object({ student_id: z.uuid(), message: z.string().max(LIMITS.IEP_TEXT_MAX) })) }) });
export type IepWeekBulk = z.infer<typeof iepWeekBulkResponseSchema>["data"];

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

// The words about the week written once for groups of students, with #N for the nickname.
const weekNarrativeGroupSchema = z.object({
  key: z.string().min(1).max(64),
  is_rest: z.boolean(),
  student_ids: z.array(z.uuid()).max(LIMITS.IEP_PAGE_SIZE_MAX * 10),
  response_outcome: z.string().max(LIMITS.IEP_EVIDENCE_OUTCOME_MAX),
  strengths: z.string().max(LIMITS.IEP_EVIDENCE_TEXT_MAX),
  challenges: z.string().max(LIMITS.IEP_EVIDENCE_TEXT_MAX),
  special_note: z.string().max(LIMITS.IEP_EVIDENCE_TEXT_MAX).nullable(),
  home_school_points: z.array(z.string().max(LIMITS.IEP_HOME_POINT_MAX)).max(LIMITS.IEP_POINTS_MAX),
  // Written in the last week of the month only.
  observation: z.string().max(LIMITS.IEP_NARRATIVE_MAX).default(""),
  recommendations: z.array(z.string().max(LIMITS.IEP_RECOMMENDATION_MAX)).max(LIMITS.IEP_RECOMMENDATIONS_MAX).default([]),
});
export const iepWeekNarrativeResponseSchema = z.object({
  data: z.object({
    week_starting: z.string(),
    version: z.number().int().min(0),
    is_last_week: z.boolean().default(false),
    students: z.array(z.object({ id: z.uuid(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX), locked: z.boolean() })).max(LIMITS.IEP_PAGE_SIZE_MAX * 10),
    subjects: z.array(z.string().min(1).max(LIMITS.SUBJECT_NAME_MAX)).max(LIMITS.IEP_PAGE_SIZE_MAX),
    groups: z.array(weekNarrativeGroupSchema).max(LIMITS.IEP_PLAN_BOARD_GROUPS_MAX),
  }),
});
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
export type IepWeekNarrative = z.infer<typeof iepWeekNarrativeResponseSchema>["data"];
export type IepWeekNarrativeGroup = IepWeekNarrative["groups"][number];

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
