import { z } from "zod";
import { TrackerDecision, WaitingAct, WaitingRole,
  ClassReportDecision,
  ClassReportDeliveryState,
  ClassReportStatus,
  ReportPillar,
  ReportProgress,
  ReportRailStage,
  ReportScale,
} from "#lib/constants/class-report.ts";
import {
  NarrativeKind,
  NarrativeStatus,
  ReviewBlock,
  ReviewKind,
} from "#lib/constants/class-narrative.ts";
import { Gender } from "#lib/constants/academic.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { studentWordsSchema } from "./iep-report.ts";

// Shapes from docs/server/api-class-reports.md.
const objective = z.object({
  id: z.uuid(),
  text: z.string().max(LIMITS.REPORT_OBJECTIVE_MAX),
});
const photos = z
  .array(
    z.object({ id: z.uuid(), name: z.string().max(255), is_main: z.boolean() }),
  )
  .max(LIMITS.REPORT_PHOTOS_MAX);
const subject = z.object({
  id: z.uuid(),
  name: z.string().max(LIMITS.SUBJECT_NAME_MAX),
});
// The subject of a report, with the pillar of the philosophy of the school it is under (none while Central has not placed it).
const reportSubject = subject.extend({
  pillar: z.enum(ReportPillar).nullable().default(null),
});
const writer = z.object({
  person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX),
  name: z.string().max(LIMITS.MEMBER_NAME_MAX),
});

// The names of the levels of the scale of a subject, lowest first; missing from what was kept before a unit could name them (`levelNamesOf`).
const levelNames = z
  .array(z.string().max(LIMITS.SCALE_LEVEL_NAME_MAX))
  .min(LIMITS.SCALE_LEVELS_MIN)
  .max(LIMITS.SCALE_LEVELS_MAX)
  .optional();
const objectiveLevel = z.number().int().min(1).max(LIMITS.SCALE_LEVELS_MAX);

export const reportSectionSchema = z.object({
  subject: reportSubject,
  homeroom_held: z.boolean().default(false),
  scale: z.enum(ReportScale),
  level_names: levelNames,
  focus: z.string().max(LIMITS.REPORT_FOCUS_MAX),
  objectives: z.array(objective).max(LIMITS.REPORT_OBJECTIVES_MAX),
  version: z.number().int().min(1),
  writers: z.array(writer).max(LIMITS.ROSTER_LIST_MAX),
  can_write: z.boolean(),
});

// Where the sending of an approved report to the guardians stands, the same for the monthly report and the Mid Semester one.
export const reportDeliverySchema = z.object({
  state: z.enum(ClassReportDeliveryState).nullable(),
  send_on: z.string().nullable(),
  sent_at: z.string().nullable(),
  guardian_count: z.number().int().min(0),
  acknowledged_count: z.number().int().min(0),
  notice_waiting: z.number().int().min(0).default(0),
  notice_failed: z.number().int().min(0).default(0),
  note: z.string().max(LIMITS.REPORT_COMMENT_MAX).nullable(),
  can_send: z.boolean(),
});

export const classReportResponseSchema = z.object({
  data: z.object({
    id: z.uuid(),
    month: z.string(),
    status: z.enum(ClassReportStatus),
    version: z.number().int(),
    subjects: z.array(reportSectionSchema).max(LIMITS.REPORT_SUBJECTS_MAX),
    delivery: reportDeliverySchema.nullable(),
    can_resend: z.boolean(),
    reviews: z
      .array(
        z.object({
          decision: z.enum(ClassReportDecision),
          comment: z.string().max(LIMITS.REPORT_COMMENT_MAX),
          actor_name: z.string().max(LIMITS.MEMBER_NAME_MAX),
          created_at: z.string(),
        }),
      )
      .max(LIMITS.REPORT_REVIEWS_MAX),
  }),
});

export const reportOverviewResponseSchema = z.object({
  data: z.object({
    month: z.string(),
    narrative_approved: z.boolean().default(false),
    can_add_photos: z.boolean().default(false),
    status: z.enum(ClassReportStatus),
    subjects: z.array(reportSubject).max(LIMITS.REPORT_SUBJECTS_MAX),
    students: z
      .array(
        z.object({
          id: z.uuid(),
          nis: z.string().nullable().default(null),
          full_name: z.string().max(LIMITS.STUDENT_NAME_MAX),
          nick_name: z.string(),
          homeroom: z.enum(ReportProgress),
          photos: z.number().int().min(0).default(0),
          subjects: z.record(z.string(), z.enum(ReportProgress)),
        }),
      )
      .max(LIMITS.ROSTER_LIST_MAX),
  }),
});

export const studentReportResponseSchema = z.object({
  data: z.object({
    student: z.object({
      id: z.uuid(),
      full_name: z.string(),
      nick_name: z.string(),
      gender: z.enum(Gender),
    }),
    // "Grade 1 Alpha" and the people around the student: the words a text of a level may name.
    class_label: z.string().nullable().default(null),
    grade_id: z.string().nullable().default(null),
    student_words: studentWordsSchema,
    month: z.string(),
    status: z.enum(ClassReportStatus),
    focus_general: z.string().max(LIMITS.REPORT_FOCUS_GENERAL_MAX).default(""),
    summary_level: z
      .number()
      .int()
      .min(1)
      .max(LIMITS.SCALE_LEVELS_MAX)
      .nullable()
      .default(null),
    highlights: z.string().max(LIMITS.REPORT_TEXT_MAX).default(""),
    areas_of_growth: z.string().max(LIMITS.REPORT_TEXT_MAX),
    goals_next_month: z.string().max(LIMITS.REPORT_TEXT_MAX),
    classroom_support: z.string().max(LIMITS.REPORT_TEXT_MAX),
    parental_support: z.string().max(LIMITS.REPORT_TEXT_MAX),
    closing: z.string().max(LIMITS.REPORT_CLOSING_MAX),
    version: z.number().int().min(0),
    can_write: z.boolean(),
    can_add_photos: z.boolean().default(false),
    narrative_approved: z.boolean().default(false),
    photos,
    subjects: z.array(
      z.object({
        subject: reportSubject,
        homeroom_held: z.boolean().default(false),
        scale: z.enum(ReportScale),
        level_names: levelNames,
        objectives: z.array(objective).max(LIMITS.REPORT_OBJECTIVES_MAX),
        highlight: z.string().max(LIMITS.REPORT_TEXT_MAX),
        levels: z.record(z.string(), objectiveLevel),
        version: z.number().int().min(0),
        can_write: z.boolean(),
      }),
    ),
  }),
});

export type ReportReviewEntry = ClassReport["reviews"][number];
export type ReportObjective = z.infer<typeof objective>;
export type ClassReport = z.infer<typeof classReportResponseSchema>["data"];
export type ReportSection = z.infer<typeof reportSectionSchema>;
export type ReportOverview = z.infer<
  typeof reportOverviewResponseSchema
>["data"];
export type StudentReport = z.infer<typeof studentReportResponseSchema>["data"];
export type StudentReportSubject = StudentReport["subjects"][number];

const reviewPhases = z
  .array(
    z.object({
      position: z.number().int().min(0),
      name: z.string().max(LIMITS.MEMBER_NAME_MAX).nullable().default(null),
      reviewers: z
        .array(z.object({ id: z.uuid(), name: z.string().max(200) }))
        .max(LIMITS.REVIEWERS_PER_PHASE_MAX),
    }),
  )
  .max(LIMITS.REVIEW_PHASES_MAX);
// One version of a chain: the phases used from its start ("YYYY-MM", null from the start) until the next version.
const chainVersion = z.object({
  effective_from: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .nullable(),
  phases: reviewPhases,
});
export type ChainVersion = z.infer<typeof chainVersion>;
export const reviewChainResponseSchema = z.object({
  data: z.object({
    unit_id: z.uuid(),
    class_id: z.uuid().optional(),
    inherited: z.boolean().optional(),
    kind: z.enum(ReviewKind),
    phases: reviewPhases,
    versions: z.array(chainVersion).max(LIMITS.REVIEW_VERSIONS_MAX).default([]),
  }),
});
export type ReviewChainSetup = z.infer<
  typeof reviewChainResponseSchema
>["data"];

export const reviewCandidatesResponseSchema = z.object({
  data: z
    .array(
      z.object({
        id: z.uuid(),
        name: z.string().max(200),
        can_review: z.boolean().default(true),
        can_sign_off: z.boolean().default(true),
      }),
    )
    .max(LIMITS.REVIEW_CANDIDATES_MAX),
});
export type ReviewCandidate = z.infer<
  typeof reviewCandidatesResponseSchema
>["data"][number];

// The names of the levels of the narrative of a unit for one kind of report, lowest first.
const reportScale = z.object({
  kind: z.enum(NarrativeKind),
  levels: z
    .array(z.string().max(LIMITS.SCALE_LEVEL_NAME_MAX))
    .min(LIMITS.SCALE_LEVELS_MIN)
    .max(LIMITS.SCALE_LEVELS_MAX),
});
export const reportScaleResponseSchema = z.object({ data: reportScale });
export type ReportScaleSet = z.infer<typeof reportScale>;
// The names of the levels of one subject scale in a unit, lowest first.
const subjectScale = z.object({
  scale: z.enum(ReportScale),
  levels: z
    .array(z.string().max(LIMITS.SCALE_LEVEL_NAME_MAX))
    .min(LIMITS.SCALE_LEVELS_MIN)
    .max(LIMITS.SCALE_LEVELS_MAX),
});
export const subjectScaleResponseSchema = z.object({ data: subjectScale });
export type SubjectScaleSet = z.infer<typeof subjectScale>;

// A part of the Monthly report of a grade: a TK area, subjects together (GSC), or a subject under the name the report gives it.
export const gradeSectionSchema = z.object({
  id: z.uuid(),
  subject_id: z.uuid(),
  name: z.string().max(LIMITS.REPORT_SECTION_NAME_MAX),
  scale: z.enum(ReportScale),
  position: z.number().int().min(0),
  subjects: z
    .array(subject.extend({ pillar: z.enum(ReportPillar).nullable() }))
    .max(LIMITS.REPORT_SUBJECTS_MAX),
});
export type GradeSection = z.infer<typeof gradeSectionSchema>;
export const gradeSectionsResponseSchema = z.object({
  data: z.array(gradeSectionSchema).max(LIMITS.REPORT_SECTIONS_MAX),
});

// What is sent for a section, checked as the server checks it.
export const saveGradeSectionSchema = z
  .object({
    name: z.string().trim().min(1).max(LIMITS.REPORT_SECTION_NAME_MAX),
    scale: z.enum(ReportScale),
    subject_ids: z
      .array(z.uuid())
      .max(LIMITS.REPORT_SUBJECTS_MAX)
      .refine((ids) => new Set(ids).size === ids.length),
  })
  .strict();
export type SaveGradeSection = z.infer<typeof saveGradeSectionSchema>;

export const gradeSetupResponseSchema = z.object({
  data: z.object({
    subjects: z.array(subject).max(LIMITS.SUBJECTS_MAX),
    units: z
      .array(
        z.object({
          id: z.uuid(),
          name: z.string(),
          phases: reviewPhases.default([]),
          chains: z
            .array(
              z.object({
                kind: z.enum(ReviewKind),
                phases: reviewPhases,
                versions: z
                  .array(chainVersion)
                  .max(LIMITS.REVIEW_VERSIONS_MAX)
                  .default([]),
                // What is still to be set, the reports that wait for it by month, and the classes whose own phases have no sign-off.
                missing: z.enum(ReviewBlock).nullable().default(null),
                waiting: z
                  .array(
                    z.object({
                      month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
                      count: z.number().int().min(1),
                    }),
                  )
                  .default([]),
                classes: z.array(z.string()).default([]),
              }),
            )
            .max(Object.values(ReviewKind).length)
            .default([]),
          scales: z
            .array(reportScale)
            .max(Object.values(NarrativeKind).length)
            .default([]),
          subject_scales: z
            .array(subjectScale)
            .max(Object.values(ReportScale).length)
            .default([]),
        }),
      )
      .default([]),
    grades: z
      .array(
        z.object({
          id: z.uuid(),
          name: z.string().max(LIMITS.GRADE_NAME_MAX),
          // Central lists the subjects of the grade: they are not chosen here, only their scale.
          from_central: z.boolean().default(false),
          unit: z.object({ id: z.uuid(), name: z.string() }).nullable(),
          classes: z
            .array(
              z.object({
                id: z.uuid(),
                name: z.string().max(LIMITS.CLASS_NAME_MAX),
              }),
            )
            .default([]),
          subjects: z
            .array(
              subject.extend({
                scale: z.enum(ReportScale),
                pillar: z.enum(ReportPillar).nullable().default(null),
              }),
            )
            .max(LIMITS.REPORT_SUBJECTS_MAX),
          sections: z
            .array(gradeSectionSchema)
            .max(LIMITS.REPORT_SECTIONS_MAX)
            .default([]),
        }),
      )
      .max(LIMITS.GRADES_MAX),
  }),
});

export type GradeSetup = z.infer<typeof gradeSetupResponseSchema>["data"];
export type SetupGrade = GradeSetup["grades"][number];

// Where each report of every class stands for a month (GET /api/class-reports/tracker).
export const trackerCell = z.object({
  narrative_status: z.enum(NarrativeStatus).nullable(),
  delivery_state: z.enum(ClassReportDeliveryState).nullable(),
  send_on: z.string().nullable(),
  progress: z
    .object({ done: z.number().int().min(0), total: z.number().int().min(0) })
    .nullable(),
  review: z
    .object({
      phase: z.number().int().min(0).max(LIMITS.REVIEW_PHASES_MAX),
      phase_name: z
        .string()
        .max(LIMITS.MEMBER_NAME_MAX)
        .nullable()
        .default(null),
      phases: z.number().int().min(1).max(LIMITS.REVIEW_PHASES_MAX),
      blocked: z.enum(ReviewBlock).nullable().default(null),
      reviewers: z
        .array(
          z.object({
            id: z.uuid(),
            name: z.string().max(LIMITS.MEMBER_NAME_MAX),
          }),
        )
        .max(LIMITS.REVIEWERS_PER_PHASE_MAX),
      waiting_for_me: z.boolean(),
      version: z.number().int().min(1),
    })
    .nullable(),
  late: z.boolean().default(false),
  signed_off: z.boolean().default(false),
  waiting_for: z.enum(WaitingRole).nullable().default(null),
  waiting_for_me: z.boolean().default(false),
  trail: z
    .array(
      z.object({
        decision: z.enum(TrackerDecision),
        actor_name: z.string().max(LIMITS.MEMBER_NAME_MAX),
        at: z.string(),
        phase: z.number().int().min(0).nullable(),
        points: z.number().int().min(0),
      }),
    )
    .max(LIMITS.TRACKER_TRAIL_MAX)
    .default([]),
});

// The reports of any month that wait for the person (GET /api/class-reports/waiting).
export const waitingReportsResponseSchema = z.object({
  data: z
    .array(
      z.object({
        class: z.object({ id: z.uuid(), name: z.string().max(LIMITS.CLASS_NAME_MAX) }),
        kind: z.enum(NarrativeKind),
        month: z.string(),
        semester: z.object({ id: z.uuid(), name: z.string().max(LIMITS.SEMESTER_NAME_MAX) }).nullable(),
        act: z.enum(WaitingAct),
        phase_name: z.string().max(LIMITS.MEMBER_NAME_MAX).nullable(),
        points: z.number().int().min(0),
        since: z.string().nullable(),
      }),
    )
    .max(LIMITS.WAITING_REPORTS_MAX),
});
export type WaitingReport = z.infer<typeof waitingReportsResponseSchema>["data"][number];

export const reportTrackerResponseSchema = z.object({
  data: z.object({
    month: z.string(),
    fill_deadline: z.string().nullable().default(null),
    items: z
      .array(
        z.object({
          class: z.object({
            id: z.uuid(),
            name: z.string().max(LIMITS.CLASS_NAME_MAX),
            grade_name: z.string().max(LIMITS.GRADE_NAME_MAX),
            unit_name: z.string().max(LIMITS.UNIT_NAME_MAX).nullable(),
          }),
          homeroom: z
            .array(
              z.object({
                person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX),
                name: z.string().max(LIMITS.MEMBER_NAME_MAX),
              }),
            )
            .max(LIMITS.ROSTER_LIST_MAX),
          kind: z.enum(NarrativeKind),
          semester: z
            .object({
              id: z.uuid(),
              name: z.string().max(LIMITS.SEMESTER_NAME_MAX),
            })
            .nullable(),
          report: trackerCell,
        }),
      )
      .max(LIMITS.OVERVIEW_CLASSES_MAX),
  }),
});

export type ReportTracker = z.infer<typeof reportTrackerResponseSchema>["data"];
export type ReportTrackerItem = ReportTracker["items"][number];
export type ReportTrackerCell = z.infer<typeof trackerCell>;

export const reportProgressResponseSchema = z.object({
  data: z.object({
    month: z.string().nullable(),
    months: z
      .array(
        z.object({
          month: z.string(),
          status: z.enum(ClassReportStatus),
          narrative_status: z.enum(NarrativeStatus).nullable().default(null),
          stage: z.enum(ReportRailStage).default(ReportRailStage.NONE),
          students: z.number().int().min(0),
          subjects: z
            .array(
              z.object({
                subject_id: z.uuid(),
                name: z.string().max(LIMITS.SUBJECT_NAME_MAX),
                scale: z.enum(ReportScale),
                level_names: levelNames,
                marked_students: z.number().int().min(0),
                levels: z
                  .array(z.number().int().min(0))
                  .max(LIMITS.SCALE_LEVELS_MAX),
                average: z
                  .number()
                  .min(1)
                  .max(LIMITS.SCALE_LEVELS_MAX)
                  .nullable(),
              }),
            )
            .max(LIMITS.REPORT_SUBJECTS_MAX),
        }),
      )
      .max(LIMITS.REPORT_MONTHS_MAX),
    completion: z
      .object({
        students: z.number().int(),
        students_done: z.number().int(),
        subjects: z.number().int(),
        subjects_done: z.number().int(),
        status: z.enum(ClassReportStatus),
      })
      .nullable(),
    attention: z
      .array(
        z.object({
          student: z.object({
            id: z.uuid(),
            full_name: z.string().max(LIMITS.STUDENT_NAME_MAX),
          }),
          subjects: z
            .array(z.string().max(LIMITS.SUBJECT_NAME_MAX))
            .max(LIMITS.REPORT_SUBJECTS_MAX),
        }),
      )
      .max(LIMITS.ROSTER_LIST_MAX),
  }),
});

export type ClassProgress = z.infer<
  typeof reportProgressResponseSchema
>["data"];
export type ReportProgressMonth = ClassProgress["months"][number];
export type ReportProgressSubject = ReportProgressMonth["subjects"][number];

export const reportSheetResponseSchema = z.object({
  data: z.object({
    student: z.object({
      id: z.uuid(),
      full_name: z.string().max(LIMITS.STUDENT_NAME_MAX),
      nick_name: z.string(),
      gender: z.enum(Gender),
    }),
    class: z.object({
      id: z.uuid(),
      name: z.string().max(LIMITS.CLASS_NAME_MAX),
    }),
    // Missing from the copies kept before the profile was on the sheet.
    profile: z
      .object({
        birth_date: z.string().nullable(),
        father: z.string().nullable(),
        mother: z.string().nullable(),
        father_phone: z.string().nullable(),
        mother_phone: z.string().nullable(),
        address: z.string().nullable(),
      })
      .optional(),
    month: z.string(),
    status: z.enum(ClassReportStatus),
    // Missing from the copies kept before the general focus existed.
    focus_general: z.string().max(LIMITS.REPORT_FOCUS_GENERAL_MAX).optional(),
    subjects: z
      .array(
        z.object({
          subject,
          scale: z.enum(ReportScale),
          level_names: levelNames,
          focus: z.string().max(LIMITS.REPORT_FOCUS_MAX),
          objectives: z.array(objective).max(LIMITS.REPORT_OBJECTIVES_MAX),
          highlight: z.string().max(LIMITS.REPORT_TEXT_MAX),
          levels: z.record(z.string(), objectiveLevel),
        }),
      )
      .max(LIMITS.REPORT_SUBJECTS_MAX),
    // The highlights of the month, one text across the subjects; missing from the copies kept before it was.
    highlights: z.string().max(LIMITS.REPORT_TEXT_MAX).optional(),
    areas_of_growth: z.string().max(LIMITS.REPORT_TEXT_MAX),
    goals_next_month: z.string().max(LIMITS.REPORT_TEXT_MAX),
    classroom_support: z.string().max(LIMITS.REPORT_TEXT_MAX),
    parental_support: z.string().max(LIMITS.REPORT_TEXT_MAX),
    closing: z.string().max(LIMITS.REPORT_CLOSING_MAX),
    photos,
  }),
});

export type ReportSheet = z.infer<typeof reportSheetResponseSchema>["data"];

export const studentPublicationsResponseSchema = z.object({
  data: z.object({
    items: z
      .array(
        z.object({
          id: z.uuid(),
          number: z.number().int().min(1),
          status: z.enum(["PUBLISHED", "SUPERSEDED"]),
          published_at: z.string(),
          published_by: z.object({
            name: z.string().max(LIMITS.MEMBER_NAME_MAX),
          }),
          guardians: z
            .array(
              z.object({
                id: z.uuid(),
                full_name: z.string().max(LIMITS.MEMBER_NAME_MAX),
                relationship: z.string().max(LIMITS.MEMBER_NAME_MAX),
                acknowledged_at: z.string().nullable(),
                notice: z
                  .object({
                    state: z.enum(["SENT", "FAILED", "SKIPPED"]),
                    at: z.string(),
                    error: z.string().nullable(),
                  })
                  .nullable(),
              }),
            )
            .max(LIMITS.GUARDIANS_PER_STUDENT_MAX),
        }),
      )
      .max(LIMITS.REPORT_REVIEWS_MAX),
  }),
});

export type StudentPublications = z.infer<
  typeof studentPublicationsResponseSchema
>["data"];
export type ReportDelivery = NonNullable<ClassReport["delivery"]>;

export type ReportPhoto = StudentReport["photos"][number];
