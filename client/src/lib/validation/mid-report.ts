import { z } from "zod";
import { ClassReportDecision, ClassReportStatus, MidProgress, PeriodKind, ReportPillar, ReportSubjectSource, Vaccine } from "#lib/constants/class-report.ts";
import { Gender } from "#lib/constants/academic.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { reportDeliverySchema } from "./class-report.ts";
import { studentWordsSchema } from "./iep-report.ts";

// Shapes from docs/server/api-mid-semester-reports.md.
const subject = z.object({ id: z.uuid(), name: z.string().max(LIMITS.SUBJECT_NAME_MAX) });
const writer = z.object({ person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), name: z.string().max(LIMITS.MEMBER_NAME_MAX) });
const pillar = z.enum(ReportPillar).nullable();
const text = z.string().max(LIMITS.REPORT_TEXT_MAX);

export const midActivitySchema = z.object({ subject, homeroom_held: z.boolean().default(false), can_write: z.boolean().default(false), learning_focus: text, version: z.number().int().min(1), source: z.enum(ReportSubjectSource), writers: z.array(writer).max(LIMITS.ROSTER_LIST_MAX) });

export const midReportResponseSchema = z.object({
  data: z.object({
    id: z.uuid(),
    class: z.object({ id: z.uuid(), name: z.string().max(LIMITS.CLASS_NAME_MAX) }),
    semester: z.object({ id: z.uuid(), name: z.string().max(LIMITS.SEMESTER_NAME_MAX), position: z.number().int(), start_date: z.string(), mid_date: z.string() }),
    status: z.enum(ClassReportStatus),
    version: z.number().int(),
    pillars: z.array(z.object({ pillar, activities: z.array(midActivitySchema).max(LIMITS.REPORT_SUBJECTS_MAX) })).max(LIMITS.REPORT_PILLARS_MAX),
    can_send: z.boolean(),
    can_submit: z.boolean(),
    can_review: z.boolean(),
    not_ready_students: z.number().int().min(0),
    reviews: z.array(z.object({ decision: z.enum(ClassReportDecision), comment: z.string().max(LIMITS.REPORT_COMMENT_MAX), actor_name: z.string().max(LIMITS.MEMBER_NAME_MAX), created_at: z.string() })).max(LIMITS.REPORT_REVIEWS_MAX),
    delivery: reportDeliverySchema.nullable(),
    can_resend: z.boolean(),
  }),
});

export const midStudentActivitySchema = z.object({
  subject,
  homeroom_held: z.boolean().default(false),
  learning_focus: text,
  accomplishments: text,
  areas_of_growth: text,
  classroom_support: text,
  parental_support: text,
  closing: text,
  version: z.number().int().min(0),
  can_write: z.boolean(),
  photos: z.array(z.object({ id: z.uuid(), name: z.string().max(255) })).max(LIMITS.MID_GALLERY_PHOTOS_MAX),
});

const midHealthHistoryRow = z.object({ semester_id: z.uuid(), semester_name: z.string(), position: z.number().int(), kind: z.enum(PeriodKind), height_cm: z.number().nullable(), weight_kg: z.number().nullable(), bmi: z.number().nullable(), current: z.boolean() });

export const midHealthSchema = z.object({
  height_cm: z.number().nullable(),
  weight_kg: z.number().nullable(),
  bmi: z.number().nullable(),
  measures_known: z.boolean(),
  attendance: z.object({ with_permission: z.number().int().min(0), without_permission: z.number().int().min(0), sick: z.number().int().min(0) }),
  vaccines: z.array(z.object({ vaccine_type: z.enum(Vaccine), received: z.boolean() })).max(LIMITS.VACCINES_MAX),
  health_info: text,
  dietary_habits: text,
  // The record the report keeps, and the measures of every report of the school year beside it.
  version: z.number().int().min(0).default(0),
  taken_at: z.string().nullable().default(null),
  can_write: z.boolean().default(false),
  history: z.array(midHealthHistoryRow).max(LIMITS.HEALTH_HISTORY_MAX).default([]),
});
export type MidHealthHistoryRow = z.infer<typeof midHealthHistoryRow>;

export const midMtssSchema = z.object({
  foundational: z.array(z.object({ area: z.string(), band: z.string(), tier: z.string(), focus_skill: z.string(), progress_check: z.string() })).max(LIMITS.MTSS_AREAS_MAX),
  plan: z.array(z.object({ area: z.string(), tier: z.string(), strategies: z.string(), short_term_goal: z.string() })).max(LIMITS.MTSS_AREAS_MAX),
  next_check_in: z.string().nullable(),
});

const photoRef = z.object({ id: z.uuid(), name: z.string().max(255) });
// Excellence: an event of the narrative, with the words the report keeps for the student and the Gallery of the student in it.
export const midStudentEventSchema = z.object({ id: z.string().max(64), title: z.string().max(LIMITS.EVENT_TITLE_MAX), text: z.string(), photos: z.array(photoRef).max(LIMITS.MID_GALLERY_PHOTOS_MAX), can_write: z.boolean() });
export type MidStudentEvent = z.infer<typeof midStudentEventSchema>;

// The Mid Semester or Semester sheet of a student, as the school keeps it: what the PDF is drawn from, and what the family reads in the page. A copy kept
// before a part was added is read with that part empty.
export const midSheetSchema = z.object({
  student: z.object({ id: z.uuid(), full_name: z.string(), nick_name: z.string() }),
  class: z.object({ name: z.string(), label: z.string() }),
  semester: z.object({ id: z.uuid(), name: z.string(), position: z.number().int(), kind: z.enum(PeriodKind).optional() }),
  status: z.enum(ClassReportStatus),
  profile: z.object({
    birth_date: z.string().nullable(),
    father: z.string().nullable(),
    mother: z.string().nullable(),
    father_phone: z.string().nullable().default(null),
    mother_phone: z.string().nullable().default(null),
    address: z.string().nullable(),
  }),
  health: midHealthSchema,
  formal_photo: photoRef.nullable(),
  main_photo: photoRef.nullable(),
  mtss: midMtssSchema,
  pillars: z.array(z.object({ pillar, activities: z.array(midStudentActivitySchema).max(LIMITS.REPORT_SUBJECTS_MAX) })).max(LIMITS.REPORT_PILLARS_MAX),
  events: z.array(midStudentEventSchema).max(LIMITS.NARRATIVE_EVENTS_MAX).default([]),
});
export type MidSheet = z.infer<typeof midSheetSchema>;
export const midSheetResponseSchema = z.object({ data: midSheetSchema });

export const midStudentResponseSchema = z.object({
  data: z.object({
    student: z.object({ id: z.uuid(), full_name: z.string(), nick_name: z.string(), gender: z.enum(Gender) }),
    class_label: z.string().nullable(),
    grade_id: z.string().nullable().default(null),
    student_words: studentWordsSchema,
    semester: z.object({ id: z.uuid(), name: z.string(), position: z.number().int() }),
    status: z.enum(ClassReportStatus),
    can_write: z.boolean(),
    health: midHealthSchema,
    formal_photo: z.object({ id: z.uuid(), name: z.string().max(255) }).nullable(),
    main_photo: z.object({ id: z.uuid(), name: z.string().max(255) }).nullable(),
    can_write_main_photo: z.boolean(),
    mtss: midMtssSchema,
    pillars: z.array(z.object({ pillar, activities: z.array(midStudentActivitySchema).max(LIMITS.REPORT_SUBJECTS_MAX) })).max(LIMITS.REPORT_PILLARS_MAX),
    events: z.array(midStudentEventSchema).max(LIMITS.NARRATIVE_EVENTS_MAX).default([]),
  }),
});

export const midOverviewResponseSchema = z.object({
  data: z.object({
    can_add_photos: z.boolean().default(false),
    events: z.array(z.object({ id: z.uuid(), title: z.string().max(LIMITS.EVENT_TITLE_MAX) })).max(LIMITS.NARRATIVE_EVENTS_MAX).default([]),
    activities: z.array(z.object({ id: z.uuid(), name: z.string().max(LIMITS.SUBJECT_NAME_MAX), pillar })).max(LIMITS.REPORT_SUBJECTS_MAX),
    students: z.array(z.object({ id: z.uuid(), nis: z.string().nullable().default(null), full_name: z.string().max(LIMITS.STUDENT_NAME_MAX), nick_name: z.string(), activities: z.record(z.string(), z.enum(MidProgress)), photos: z.object({ formal: z.boolean(), signature: z.boolean(), gallery: z.record(z.string(), z.number().int().min(0)) }).default({ formal: false, signature: false, gallery: {} }) })).max(LIMITS.ROSTER_LIST_MAX),
  }),
});

export type MidReport = z.infer<typeof midReportResponseSchema>["data"];
export type MidActivity = z.infer<typeof midActivitySchema>;
export type MidStudentReport = z.infer<typeof midStudentResponseSchema>["data"];
export type MidHealth = z.infer<typeof midHealthSchema>;
export type MidStudentActivity = z.infer<typeof midStudentActivitySchema>;
export type MidOverview = z.infer<typeof midOverviewResponseSchema>["data"];
