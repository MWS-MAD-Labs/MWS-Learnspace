import { z } from "zod";
import { ClassReportErrorMessage, REPORT_MONTH_PATTERN } from "../constants/class-report";
import { PcMentorErrorMessage, PcMentorPeriod } from "../constants/pc-mentor";

const studentId = () => z.uuid(PcMentorErrorMessage.INVALID_STUDENT_ID);
const subjectId = () => z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID);
const month = () => z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH);
const semesterId = () => z.uuid(PcMentorErrorMessage.INVALID_SEMESTER_ID);

export class PcMentorValidation {
  static readonly MONTHLY_PARAMS = z.object({ student_id: studentId(), month: month() }).strict();
  static readonly MONTHLY_SUBJECT_PARAMS = z.object({ student_id: studentId(), month: month(), subject_id: subjectId() }).strict();
  static readonly PERIOD_PARAMS = z.object({ student_id: studentId(), period: z.enum(PcMentorPeriod), semester_id: semesterId() }).strict();
  static readonly PERIOD_PHOTO_PARAMS = z.object({ student_id: studentId(), period: z.enum(PcMentorPeriod), semester_id: semesterId(), subject_id: subjectId(), photo_id: z.uuid() }).strict();
  static readonly PERIOD_ACTIVITY_PARAMS = z.object({ student_id: studentId(), period: z.enum(PcMentorPeriod), semester_id: semesterId(), subject_id: subjectId() }).strict();
}
