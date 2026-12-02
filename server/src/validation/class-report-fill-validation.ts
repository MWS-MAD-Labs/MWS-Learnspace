import { z } from "zod";
import { MonthlyFillField, PeriodFillField } from "../constants/class-report-fill";
import { ClassReportErrorMessage } from "../constants/class-report";
import { LIMITS } from "../constants/limits";

const studentId = () => z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID);
const subjectId = () => z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID);
const text = () => z.string().trim().min(1).max(LIMITS.REPORT_TEXT_MAX);

// The texts to put in, each for one part of one student; a part that already has words is left as it is.
export class ClassReportFillValidation {
  static readonly MONTHLY = z
    .object({ entries: z.array(z.object({ student_id: studentId(), subject_id: subjectId().optional(), field: z.enum(MonthlyFillField), text: text() }).strict()).min(1).max(LIMITS.REPORT_FILL_ENTRIES_MAX) })
    .strict()
    .refine((body) => body.entries.every((entry) => (entry.field === MonthlyFillField.HIGHLIGHT) === (entry.subject_id !== undefined)), { message: ClassReportErrorMessage.FILL_SUBJECT_MISMATCH });

  static readonly PERIOD = z
    .object({ entries: z.array(z.object({ student_id: studentId(), subject_id: subjectId(), field: z.enum(PeriodFillField), text: text() }).strict()).min(1).max(LIMITS.REPORT_FILL_ENTRIES_MAX) })
    .strict();
}

export type MonthlyFillRequest = z.infer<typeof ClassReportFillValidation.MONTHLY>;
export type PeriodFillRequest = z.infer<typeof ClassReportFillValidation.PERIOD>;
