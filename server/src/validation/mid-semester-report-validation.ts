import { z } from "zod";
import { ClassReportErrorMessage, MidSemesterErrorMessage, VACCINES } from "../constants/class-report";
import { AcademicErrorMessage } from "../constants/academic";
import { ClassNarrativeErrorMessage } from "../constants/class-narrative";
import { LIMITS } from "../constants/limits";

const classId = () => z.uuid(AcademicErrorMessage.INVALID_CLASS_ID);
const semesterId = () => z.uuid(MidSemesterErrorMessage.INVALID_SEMESTER_ID);
const text = () => z.string().trim().max(LIMITS.REPORT_TEXT_MAX);

export class MidSemesterReportValidation {
  static readonly PARAMS = z.object({ id: classId(), semester_id: semesterId() }).strict();
  static readonly ACTIVITY_PARAMS = z.object({ id: classId(), semester_id: semesterId(), subject_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID) }).strict();
  // The photo of a student that is not in a gallery: the formal one of the cover, or the signature one of the Life @ Millennia WS page.
  static readonly SLOT_PARAMS = z.object({ id: classId(), semester_id: semesterId(), student_id: z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID), slot: z.enum(["formal", "signature"]) }).strict();
  static readonly STUDENT_PARAMS = z.object({ id: classId(), semester_id: semesterId(), student_id: z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID) }).strict();
  // `inline=1` has the PDF shown in the page of the preview; without it the PDF is a file to keep.
  static readonly PDF_QUERY = z.object({ inline: z.literal("1").optional(), family: z.literal("1").optional() }).strict();
  static readonly STUDENT_ACTIVITY_PARAMS = z.object({ id: classId(), semester_id: semesterId(), student_id: z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID), subject_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID) }).strict();
  static readonly STUDENT_EVENT_PARAMS = z.object({ id: classId(), semester_id: semesterId(), student_id: z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID), event_id: z.uuid(ClassNarrativeErrorMessage.INVALID_EVENT_ID) }).strict();
  static readonly EVENT_PHOTO_PARAMS = z.object({ id: classId(), semester_id: semesterId(), student_id: z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID), event_id: z.uuid(ClassNarrativeErrorMessage.INVALID_EVENT_ID), photo_id: z.uuid(ClassReportErrorMessage.INVALID_PHOTO_ID) }).strict();
  static readonly PHOTO_PARAMS = z.object({ id: classId(), semester_id: semesterId(), student_id: z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID), subject_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID), photo_id: z.uuid(ClassReportErrorMessage.INVALID_PHOTO_ID) }).strict();

  // The learning focus of an activity, the same for the whole class.
  static readonly SAVE_FOCUS = z.object({ expected_version: z.number().int().min(1), learning_focus: text() }).strict();

  // What the teacher says of one student in an activity; the version is 0 the first time.
  static readonly SAVE_STUDENT = z
    .object({ expected_version: z.number().int().min(0), accomplishments: text(), areas_of_growth: text(), classroom_support: text(), parental_support: text(), closing: z.string().trim().max(LIMITS.REPORT_CLOSING_MAX) })
    .strict();
}

export type SaveMidFocusRequest = z.infer<typeof MidSemesterReportValidation.SAVE_FOCUS>;
export type SaveMidStudentRequest = z.infer<typeof MidSemesterReportValidation.SAVE_STUDENT>;

// The health the report keeps, as the homeroom teacher changes it: a measure left empty is not taken.
const measure = (max: number) => z.number().positive().max(max).nullable();
export const SAVE_MID_HEALTH = z
  .object({
    expected_version: z.number().int().min(0),
    height_cm: measure(LIMITS.HEALTH_HEIGHT_CM_MAX),
    weight_kg: measure(LIMITS.HEALTH_WEIGHT_KG_MAX),
    vaccines: z.array(z.object({ vaccine_type: z.enum(VACCINES), received: z.boolean() }).strict()).max(VACCINES.length),
    health_info: text(),
    dietary_habits: text(),
  })
  .strict();
export type SaveMidHealthRequest = z.infer<typeof SAVE_MID_HEALTH>;
