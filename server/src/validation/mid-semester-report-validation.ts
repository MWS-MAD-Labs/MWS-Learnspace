import { z } from "zod";
import { ClassReportErrorMessage, MidSemesterErrorMessage } from "../constants/class-report";
import { AcademicErrorMessage } from "../constants/academic";
import { LIMITS } from "../constants/limits";

const classId = () => z.uuid(AcademicErrorMessage.INVALID_CLASS_ID);
const semesterId = () => z.uuid(MidSemesterErrorMessage.INVALID_SEMESTER_ID);
const text = () => z.string().trim().max(LIMITS.REPORT_TEXT_MAX);

export class MidSemesterReportValidation {
  static readonly PARAMS = z.object({ id: classId(), semester_id: semesterId() }).strict();
  static readonly ACTIVITY_PARAMS = z.object({ id: classId(), semester_id: semesterId(), subject_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID) }).strict();
  static readonly STUDENT_PARAMS = z.object({ id: classId(), semester_id: semesterId(), student_id: z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID) }).strict();
  static readonly STUDENT_ACTIVITY_PARAMS = z.object({ id: classId(), semester_id: semesterId(), student_id: z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID), subject_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID) }).strict();
  static readonly PHOTO_PARAMS = z.object({ id: classId(), semester_id: semesterId(), student_id: z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID), subject_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID), photo_id: z.uuid(ClassReportErrorMessage.INVALID_PHOTO_ID) }).strict();

  // The learning focus of an activity, the same for the whole class.
  static readonly SAVE_FOCUS = z.object({ expected_version: z.number().int().min(1), learning_focus: text() }).strict();

  // What the teacher says of one student in an activity; the version is 0 the first time.
  static readonly SAVE_STUDENT = z
    .object({ expected_version: z.number().int().min(0), accomplishments: text(), areas_of_growth: text(), classroom_support: text(), parental_support: text(), closing: z.string().trim().max(LIMITS.REPORT_CLOSING_MAX) })
    .strict();
}

export class MidHealthValidation {
  // What the homeroom teacher says of the health of one student; the version is 0 the first time.
  static readonly SAVE = z.object({ expected_version: z.number().int().min(0), health_info: text(), dietary_habits: text() }).strict();
}

export type SaveMidHealthRequest = z.infer<typeof MidHealthValidation.SAVE>;
export type SaveMidFocusRequest = z.infer<typeof MidSemesterReportValidation.SAVE_FOCUS>;
export type SaveMidStudentRequest = z.infer<typeof MidSemesterReportValidation.SAVE_STUDENT>;
