import { z } from "zod";
import { ClassReportDecision, ClassReportDeliveryState, ClassReportStatus, ReportPillar, ReportProgress, ReportFillSkip, ReportScale, ReportTextField, ReportTextKind } from "#lib/constants/class-report.ts";
import { Gender } from "#lib/constants/academic.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { studentWordsSchema } from "./iep-report.ts";

// Shapes from docs/server/api-class-reports.md.
const objective = z.object({ id: z.uuid(), text: z.string().max(LIMITS.REPORT_OBJECTIVE_MAX) });
const photos = z.array(z.object({ id: z.uuid(), name: z.string().max(255), is_main: z.boolean() })).max(LIMITS.REPORT_PHOTOS_MAX);
const subject = z.object({ id: z.uuid(), name: z.string().max(LIMITS.SUBJECT_NAME_MAX) });
// The subject of a report, with the pillar of the philosophy of the school it is under (none while Central has not placed it).
const reportSubject = subject.extend({ pillar: z.enum(ReportPillar).nullable().default(null) });
const writer = z.object({ person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), name: z.string().max(LIMITS.MEMBER_NAME_MAX) });

export const reportSectionSchema = z.object({
  subject: reportSubject,
  homeroom_held: z.boolean().default(false),
  scale: z.enum(ReportScale),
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
    can_send: z.boolean(),
    can_submit: z.boolean(),
    can_review: z.boolean(),
    not_ready_students: z.number().int().min(0),
    delivery: reportDeliverySchema.nullable(),
    can_resend: z.boolean(),
    reviews: z.array(z.object({ decision: z.enum(ClassReportDecision), comment: z.string().max(LIMITS.REPORT_COMMENT_MAX), actor_name: z.string().max(LIMITS.MEMBER_NAME_MAX), created_at: z.string() })).max(LIMITS.REPORT_REVIEWS_MAX),
  }),
});

export const reportOverviewResponseSchema = z.object({
  data: z.object({
    month: z.string(),
    status: z.enum(ClassReportStatus),
    subjects: z.array(reportSubject).max(LIMITS.REPORT_SUBJECTS_MAX),
    students: z
      .array(z.object({ id: z.uuid(), full_name: z.string().max(LIMITS.STUDENT_NAME_MAX), nick_name: z.string(), homeroom: z.enum(ReportProgress), subjects: z.record(z.string(), z.enum(ReportProgress)) }))
      .max(LIMITS.ROSTER_LIST_MAX),
  }),
});

export const studentReportResponseSchema = z.object({
  data: z.object({
    student: z.object({ id: z.uuid(), full_name: z.string(), nick_name: z.string(), gender: z.enum(Gender) }),
    // "Grade 1 Alpha" and the people around the student: the words a text of a level may name.
    class_label: z.string().nullable().default(null),
    grade_id: z.string().nullable().default(null),
    student_words: studentWordsSchema,
    month: z.string(),
    status: z.enum(ClassReportStatus),
    areas_of_growth: z.string().max(LIMITS.REPORT_TEXT_MAX),
    goals_next_month: z.string().max(LIMITS.REPORT_TEXT_MAX),
    classroom_support: z.string().max(LIMITS.REPORT_TEXT_MAX),
    parental_support: z.string().max(LIMITS.REPORT_TEXT_MAX),
    closing: z.string().max(LIMITS.REPORT_CLOSING_MAX),
    version: z.number().int().min(0),
    can_write: z.boolean(),
    photos,
    subjects: z.array(
      z.object({
        subject: reportSubject,
        homeroom_held: z.boolean().default(false),
        scale: z.enum(ReportScale),
        objectives: z.array(objective).max(LIMITS.REPORT_OBJECTIVES_MAX),
        highlight: z.string().max(LIMITS.REPORT_TEXT_MAX),
        levels: z.record(z.string(), z.number().int().min(1).max(3)),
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
export type ReportOverview = z.infer<typeof reportOverviewResponseSchema>["data"];
export type StudentReport = z.infer<typeof studentReportResponseSchema>["data"];
export type StudentReportSubject = StudentReport["subjects"][number];

export const gradeSetupResponseSchema = z.object({
  data: z.object({
    subjects: z.array(subject).max(LIMITS.SUBJECTS_MAX),
    grades: z
      .array(
        z.object({
          id: z.uuid(),
          name: z.string().max(LIMITS.GRADE_NAME_MAX),
          // Central lists the subjects of the grade: they are not chosen here, only their scale.
          from_central: z.boolean().default(false),
          unit: z.object({ id: z.uuid(), name: z.string() }).nullable(),
          subjects: z.array(subject.extend({ scale: z.enum(ReportScale) })).max(LIMITS.REPORT_SUBJECTS_MAX),
        }),
      )
      .max(LIMITS.GRADES_MAX),
  }),
});

export type GradeSetup = z.infer<typeof gradeSetupResponseSchema>["data"];
export type SetupGrade = GradeSetup["grades"][number];

// The words a teacher keeps for a level, one text each.
export const classReportTextSchema = z.object({
  kind: z.enum(ReportTextKind),
  field: z.enum(ReportTextField),
  level: z.number().int().min(0).max(3),
  subject_id: z.uuid().nullable(),
  grade_id: z.uuid().nullable().default(null),
  text: z.string().min(1).max(LIMITS.REPORT_LEVEL_TEXT_MAX),
  version: z.number().int().positive(),
});
export const classReportTextsResponseSchema = z.object({ data: z.object({ items: z.array(classReportTextSchema).max(LIMITS.REPORT_TEXTS_PER_TEACHER_MAX) }) });
export const classReportTextSubjectsResponseSchema = z.object({ data: z.object({ items: z.array(z.object({ id: z.uuid(), name: z.string().max(LIMITS.SUBJECT_NAME_MAX), grades: z.array(z.object({ id: z.uuid(), name: z.string().max(LIMITS.GRADE_NAME_MAX) })).max(LIMITS.REPORT_GRADES_PER_SUBJECT_MAX).default([]) })).max(LIMITS.SUBJECTS_MAX) }) });
export const classReportTextResponseSchema = z.object({ data: classReportTextSchema });
export type ClassReportLevelText = z.infer<typeof classReportTextSchema>;
// The form checks what the server checks, with the same limit.
export const classReportTextInput = z.string().trim().min(1).max(LIMITS.REPORT_LEVEL_TEXT_MAX);

export const classReportQueueResponseSchema = z.object({
  data: z.object({
    items: z.array(z.object({ class: z.object({ id: z.uuid(), name: z.string().max(LIMITS.CLASS_NAME_MAX), grade_name: z.string().max(LIMITS.GRADE_NAME_MAX) }), kind: z.enum(["MONTHLY", "MID_SEMESTER", "SEMESTER"]).default("MONTHLY"), semester_id: z.uuid().nullable().default(null), month: z.string(), status: z.enum(ClassReportStatus), updated_at: z.string() })).max(LIMITS.REPORT_QUEUE_PAGE_SIZE_MAX),
    paging: z.object({ page: z.number().int().min(1), size: z.number().int().min(1).max(LIMITS.REPORT_QUEUE_PAGE_SIZE_MAX), total: z.number().int().min(0), total_pages: z.number().int().min(0) }),
  }),
});

export type ClassReportQueueList = z.infer<typeof classReportQueueResponseSchema>["data"];

export const reportProgressResponseSchema = z.object({
  data: z.object({
    month: z.string().nullable(),
    months: z
      .array(
        z.object({
          month: z.string(),
          status: z.enum(ClassReportStatus),
          students: z.number().int().min(0),
          subjects: z
            .array(
              z.object({
                subject_id: z.uuid(),
                name: z.string().max(LIMITS.SUBJECT_NAME_MAX),
                scale: z.enum(ReportScale),
                marked_students: z.number().int().min(0),
                levels: z.tuple([z.number().int().min(0), z.number().int().min(0), z.number().int().min(0)]),
                average: z.number().min(1).max(3).nullable(),
              }),
            )
            .max(LIMITS.REPORT_SUBJECTS_MAX),
        }),
      )
      .max(LIMITS.REPORT_MONTHS_MAX),
    completion: z.object({ students: z.number().int(), students_done: z.number().int(), subjects: z.number().int(), subjects_done: z.number().int(), status: z.enum(ClassReportStatus) }).nullable(),
    attention: z.array(z.object({ student: z.object({ id: z.uuid(), full_name: z.string().max(LIMITS.STUDENT_NAME_MAX) }), subjects: z.array(z.string().max(LIMITS.SUBJECT_NAME_MAX)).max(LIMITS.REPORT_SUBJECTS_MAX) })).max(LIMITS.ROSTER_LIST_MAX),
  }),
});

export type ClassProgress = z.infer<typeof reportProgressResponseSchema>["data"];
export type ReportProgressMonth = ClassProgress["months"][number];
export type ReportProgressSubject = ReportProgressMonth["subjects"][number];

export const reportSheetResponseSchema = z.object({
  data: z.object({
    student: z.object({ id: z.uuid(), full_name: z.string().max(LIMITS.STUDENT_NAME_MAX), nick_name: z.string(), gender: z.enum(Gender) }),
    class: z.object({ id: z.uuid(), name: z.string().max(LIMITS.CLASS_NAME_MAX) }),
    // Missing from the copies kept before the profile was on the sheet.
    profile: z.object({ birth_date: z.string().nullable(), father: z.string().nullable(), mother: z.string().nullable(), father_phone: z.string().nullable(), mother_phone: z.string().nullable(), address: z.string().nullable() }).optional(),
    month: z.string(),
    status: z.enum(ClassReportStatus),
    subjects: z
      .array(
        z.object({
          subject,
          scale: z.enum(ReportScale),
          focus: z.string().max(LIMITS.REPORT_FOCUS_MAX),
          objectives: z.array(objective).max(LIMITS.REPORT_OBJECTIVES_MAX),
          highlight: z.string().max(LIMITS.REPORT_TEXT_MAX),
          levels: z.record(z.string(), z.number().int().min(1).max(3)),
        }),
      )
      .max(LIMITS.REPORT_SUBJECTS_MAX),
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
          published_by: z.object({ name: z.string().max(LIMITS.MEMBER_NAME_MAX) }),
          guardians: z
            .array(
              z.object({
                id: z.uuid(),
                full_name: z.string().max(LIMITS.MEMBER_NAME_MAX),
                relationship: z.string().max(LIMITS.MEMBER_NAME_MAX),
                acknowledged_at: z.string().nullable(),
                notice: z.object({ state: z.enum(["SENT", "FAILED", "SKIPPED"]), at: z.string(), error: z.string().nullable() }).nullable(),
              }),
            )
            .max(LIMITS.GUARDIANS_PER_STUDENT_MAX),
        }),
      )
      .max(LIMITS.REPORT_REVIEWS_MAX),
  }),
});

export type StudentPublications = z.infer<typeof studentPublicationsResponseSchema>["data"];
export type ReportDelivery = NonNullable<ClassReport["delivery"]>;

export type ReportPhoto = StudentReport["photos"][number];

export const reportFillResponseSchema = z.object({
  data: z.object({
    filled: z.number().int().min(0),
    skipped: z.array(z.object({ reason: z.enum(ReportFillSkip), count: z.number().int().min(0) })).max(Object.keys(ReportFillSkip).length),
  }),
});
export type ReportFillResult = z.infer<typeof reportFillResponseSchema>["data"];
