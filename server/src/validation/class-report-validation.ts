import { z } from "zod";
import { ClassReportErrorMessage, REPORT_MONTH_PATTERN, ReportScale } from "../constants/class-report";
import { AcademicErrorMessage } from "../constants/academic";
import { LIMITS } from "../constants/limits";

export class ClassReportValidation {
  static readonly GRADE_PARAMS = z.object({ id: z.uuid(ClassReportErrorMessage.INVALID_GRADE_ID) }).strict();

  // The subjects of a grade with the scale of each, all at once; each listed once.
  static readonly SET_SUBJECTS = z
    .object({
      subjects: z
        .array(z.object({ subject_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID), scale: z.enum(ReportScale, { error: ClassReportErrorMessage.INVALID_SCALE }) }).strict(), { error: ClassReportErrorMessage.SUBJECTS_REQUIRED })
        .max(LIMITS.REPORT_SUBJECTS_MAX)
        .refine((rows) => new Set(rows.map((row) => row.subject_id)).size === rows.length, ClassReportErrorMessage.SUBJECT_REPEATED),
    })
    .strict();

  static readonly MONTH_PARAMS = z.object({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID), month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH) }).strict();

  static readonly SUBJECT_PARAMS = z
    .object({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID), month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH), subject_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID) })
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

export type SetGradeSubjectsRequest = z.infer<typeof ClassReportValidation.SET_SUBJECTS>;
export type SaveReportSubjectRequest = z.infer<typeof ClassReportValidation.SAVE_SUBJECT>;
