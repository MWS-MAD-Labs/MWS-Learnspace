import { z } from "zod";
import { ClassReportDeliveryAction, ClassReportErrorMessage, REPORT_MONTH_PATTERN, ReportLevel, ReportScale } from "../constants/class-report";
import { AcademicErrorMessage } from "../constants/academic";
import { LIMITS } from "../constants/limits";

export class ClassReportValidation {
  static readonly GRADE_PARAMS = z.object({ id: z.uuid(ClassReportErrorMessage.INVALID_GRADE_ID) }).strict();

  static readonly UNIT_PARAMS = z.object({ id: z.uuid(ClassReportErrorMessage.INVALID_UNIT_ID) }).strict();

  // The subjects of a grade with the scale of each, all at once; each listed once.
  static readonly SET_SUBJECTS = z
    .object({
      subjects: z
        .array(z.object({ subject_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID), scale: z.enum(ReportScale, { error: ClassReportErrorMessage.INVALID_SCALE }) }).strict(), { error: ClassReportErrorMessage.SUBJECTS_REQUIRED })
        .max(LIMITS.REPORT_SUBJECTS_MAX)
        .refine((rows) => new Set(rows.map((row) => row.subject_id)).size === rows.length, ClassReportErrorMessage.SUBJECT_REPEATED),
    })
    .strict();

  // The scale of subjects for every grade of a unit that has them: at least one, each listed once.
  static readonly SET_UNIT_SCALES = z
    .object({
      subjects: z
        .array(z.object({ subject_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID), scale: z.enum(ReportScale, { error: ClassReportErrorMessage.INVALID_SCALE }) }).strict(), { error: ClassReportErrorMessage.SUBJECTS_REQUIRED })
        .min(1, ClassReportErrorMessage.SUBJECTS_REQUIRED)
        .max(LIMITS.REPORT_SUBJECTS_MAX)
        .refine((rows) => new Set(rows.map((row) => row.subject_id)).size === rows.length, ClassReportErrorMessage.SUBJECT_REPEATED),
    })
    .strict();

  // The subject that stays; the one in the address is merged into it.
  static readonly MERGE_SUBJECT = z.object({ into_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID) }).strict();

  static readonly MERGE_PARAMS = z.object({ id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID) }).strict();

  static readonly SECTION_PARAMS = z.object({ id: z.uuid(ClassReportErrorMessage.INVALID_SECTION_ID) }).strict();

  // A part of the Monthly report of a grade: its name, scale, whether it is written per religion, and the subjects of the grade it covers (none: the homeroom teachers write it).
  static readonly SAVE_SECTION = z
    .object({
      name: z.string(ClassReportErrorMessage.SECTION_NAME_REQUIRED).trim().min(1, ClassReportErrorMessage.SECTION_NAME_REQUIRED).max(LIMITS.REPORT_SECTION_NAME_MAX),
      scale: z.enum(ReportScale, { error: ClassReportErrorMessage.INVALID_SCALE }),
      by_religion: z.boolean(),
      subject_ids: z
        .array(z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID))
        .max(LIMITS.REPORT_SUBJECTS_MAX)
        .refine((ids) => new Set(ids).size === ids.length, ClassReportErrorMessage.SUBJECT_REPEATED),
    })
    .strict();

  // Every section of a grade, in the order they are read.
  static readonly ORDER_SECTIONS = z
    .object({
      ids: z
        .array(z.uuid(ClassReportErrorMessage.INVALID_SECTION_ID))
        .max(LIMITS.REPORT_SECTIONS_MAX)
        .refine((ids) => new Set(ids).size === ids.length, ClassReportErrorMessage.SECTION_ORDER_MISMATCH),
    })
    .strict();

  // Whether a subject is written per religion of the students.
  static readonly SUBJECT_BY_RELIGION = z.object({ by_religion: z.boolean() }).strict();

  static readonly MONTH_PARAMS = z.object({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID), month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH) }).strict();

  // The month the tracker of every class looks at; its semester gives the Mid Semester and Semester reports.
  static readonly TRACKER_QUERY = z.object({ month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH) }).strict();

  // The month the progress is looked at, the latest one with a report when it is left out.
  static readonly PROGRESS_QUERY = z.object({ month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH).optional() }).strict();

  static readonly CLASS_PARAMS = z.object({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID) }).strict();

  // The form of a photo holds the file and nothing else.
  static readonly PHOTO_FORM = z.object({}).strict();

  static readonly PHOTO_PARAMS = z
    .object({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID), month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH), student_id: z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID), photo_id: z.uuid(ClassReportErrorMessage.INVALID_PHOTO_ID) })
    .strict();

  static readonly DELIVERY = z.object({ action: z.enum(ClassReportDeliveryAction, { error: ClassReportErrorMessage.INVALID_DELIVERY_ACTION }), expected_version: z.number().int().min(1) }).strict();

  static readonly SUBJECT_PARAMS = z
    .object({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID), month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH), subject_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID) })
    .strict();

  static readonly STUDENT_PARAMS = z
    .object({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID), month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH), student_id: z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID) })
    .strict();

  static readonly STUDENT_SUBJECT_PARAMS = z
    .object({
      id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID),
      month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH),
      student_id: z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID),
      subject_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID),
    })
    .strict();

  // What the homeroom teacher says of a student. The version is 0 until something is written.
  static readonly SAVE_STUDENT = z
    .object({
      expected_version: z.number().int().min(0),
      highlights: z.string().trim().max(LIMITS.REPORT_TEXT_MAX).default(""),
      areas_of_growth: z.string().trim().max(LIMITS.REPORT_TEXT_MAX),
      goals_next_month: z.string().trim().max(LIMITS.REPORT_TEXT_MAX),
      classroom_support: z.string().trim().max(LIMITS.REPORT_TEXT_MAX),
      parental_support: z.string().trim().max(LIMITS.REPORT_TEXT_MAX),
      closing: z.string().trim().max(LIMITS.REPORT_CLOSING_MAX),
    })
    .strict();

  // What the teacher of a subject says of a student: the highlight and the level at each objective of the month.
  static readonly SAVE_STUDENT_SUBJECT = z
    .object({
      expected_version: z.number().int().min(0),
      highlight: z.string().trim().max(LIMITS.REPORT_TEXT_MAX),
      levels: z
        .record(z.uuid(ClassReportErrorMessage.INVALID_OBJECTIVE_ID), z.number({ error: ClassReportErrorMessage.INVALID_LEVEL }).int().min(ReportLevel.FIRST, ClassReportErrorMessage.INVALID_LEVEL).max(ReportLevel.THIRD, ClassReportErrorMessage.INVALID_LEVEL))
        .refine((levels) => Object.keys(levels).length <= LIMITS.REPORT_OBJECTIVES_MAX),
    })
    .strict();

  // What a subject said of the month for the class: its learning focus and the objectives, each with its id once it has one.
  static readonly SAVE_SUBJECT = z
    .object({
      expected_version: z.number().int().min(1),
      focus: z.string().trim().max(LIMITS.REPORT_FOCUS_MAX),
      objectives: z
        .array(z.object({ id: z.uuid(ClassReportErrorMessage.INVALID_OBJECTIVE_ID).optional(), text: z.string().trim().min(1).max(LIMITS.REPORT_OBJECTIVE_MAX) }).strict())
        .max(LIMITS.REPORT_OBJECTIVES_MAX),
    })
    .strict();
}

export type MergeSubjectRequest = z.infer<typeof ClassReportValidation.MERGE_SUBJECT>;
export type SubjectByReligionRequest = z.infer<typeof ClassReportValidation.SUBJECT_BY_RELIGION>;
export type SetGradeSubjectsRequest = z.infer<typeof ClassReportValidation.SET_SUBJECTS>;
export type SetUnitScalesRequest = z.infer<typeof ClassReportValidation.SET_UNIT_SCALES>;
export type SaveStudentReportRequest = z.infer<typeof ClassReportValidation.SAVE_STUDENT>;
export type SaveStudentSubjectRequest = z.infer<typeof ClassReportValidation.SAVE_STUDENT_SUBJECT>;
export type DeliveryRequest = z.infer<typeof ClassReportValidation.DELIVERY>;
export type SaveReportSubjectRequest = z.infer<typeof ClassReportValidation.SAVE_SUBJECT>;
export type ClassReportTrackerQuery = z.infer<typeof ClassReportValidation.TRACKER_QUERY>;
export type SaveReportSectionRequest = z.infer<typeof ClassReportValidation.SAVE_SECTION>;
export type OrderReportSectionsRequest = z.infer<typeof ClassReportValidation.ORDER_SECTIONS>;
