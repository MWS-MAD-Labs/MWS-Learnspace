import { z } from "zod";
import { ClassReportErrorMessage } from "../constants/class-report";
import { LIMITS } from "../constants/limits";

export class ClassReportValidation {
  static readonly GRADE_PARAMS = z.object({ id: z.uuid(ClassReportErrorMessage.INVALID_GRADE_ID) }).strict();

  // The subjects of a grade, all at once; each listed once.
  static readonly SET_SUBJECTS = z
    .object({
      subject_ids: z
        .array(z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID), { error: ClassReportErrorMessage.SUBJECTS_REQUIRED })
        .max(LIMITS.REPORT_SUBJECTS_MAX)
        .refine((ids) => new Set(ids).size === ids.length, ClassReportErrorMessage.SUBJECT_REPEATED),
    })
    .strict();
}

export type SetGradeSubjectsRequest = z.infer<typeof ClassReportValidation.SET_SUBJECTS>;
