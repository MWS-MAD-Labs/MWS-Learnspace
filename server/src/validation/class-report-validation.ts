import { z } from "zod";
import { ClassReportKind, ClassReportQueue, ClassReportStage, ClassReportTextField, ClassReportCommand, ClassReportDeliveryAction, ClassReportErrorMessage, REPORT_MONTH_PATTERN, ReportLevel, ReportScale } from "../constants/class-report";
import { AcademicErrorMessage } from "../constants/academic";
import { LIMITS } from "../constants/limits";

// Query strings are text, so a whole number is read from digits only.
const wholeNumber = (message: string, min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);

export class ClassReportValidation {
  // The words of a level, one text each; the version is given when the text is changed and left out the first time.
  static readonly TEXT_PARAMS = z
    .object({
      kind: z.enum(ClassReportKind, { error: ClassReportErrorMessage.INVALID_TEXT_PART }),
      field: z.enum(ClassReportTextField, { error: ClassReportErrorMessage.INVALID_TEXT_PART }),
      level: z.coerce.number({ error: ClassReportErrorMessage.INVALID_LEVEL_TEXT }).int(ClassReportErrorMessage.INVALID_LEVEL_TEXT).min(0, ClassReportErrorMessage.INVALID_LEVEL_TEXT).max(3, ClassReportErrorMessage.INVALID_LEVEL_TEXT),
    })
    .strict();
  static readonly TEXT_QUERY = z.object({ kind: z.enum(ClassReportKind, { error: ClassReportErrorMessage.INVALID_TEXT_PART }).default("MONTHLY"), subject_id: z.uuid({ error: ClassReportErrorMessage.INVALID_SUBJECT_ID }).optional(), grade_id: z.uuid({ error: ClassReportErrorMessage.GRADE_NOT_FOUND }).optional() }).strict();
  static readonly TEXT_LIST_QUERY = z.object({ kind: z.enum(ClassReportKind, { error: ClassReportErrorMessage.INVALID_TEXT_PART }).default("MONTHLY") }).strict();

  static readonly SAVE_LEVEL_TEXT = z.object({ text: z.string().trim().min(1).max(LIMITS.REPORT_LEVEL_TEXT_MAX), expected_version: z.number().int().min(1).optional() }).strict();

  // The reports of the classes a reviewer works through; the stage is the first the person holds when it is left out.
  static readonly QUEUE_QUERY = z
    .object({
      queue: z.enum(ClassReportQueue, { error: ClassReportErrorMessage.INVALID_QUEUE }).default(ClassReportQueue.AWAITING),
      stage: z.enum(ClassReportStage, { error: ClassReportErrorMessage.INVALID_STAGE }).optional(),
      page: wholeNumber(ClassReportErrorMessage.INVALID_PAGE, 1, 1_000_000).default(1),
      size: wholeNumber(ClassReportErrorMessage.INVALID_PAGE_SIZE, 1, LIMITS.REPORT_QUEUE_PAGE_SIZE_MAX).default(LIMITS.REPORT_QUEUE_PAGE_SIZE_DEFAULT),
    })
    .strict();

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

  // The subject that stays; the one in the address is merged into it.
  static readonly MERGE_SUBJECT = z.object({ into_id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID) }).strict();

  static readonly MERGE_PARAMS = z.object({ id: z.uuid(ClassReportErrorMessage.INVALID_SUBJECT_ID) }).strict();

  static readonly MONTH_PARAMS = z.object({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID), month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH) }).strict();

  // The month the progress is looked at, the latest one with a report when it is left out.
  static readonly PROGRESS_QUERY = z.object({ month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH).optional() }).strict();

  static readonly CLASS_PARAMS = z.object({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID) }).strict();

  // The form of a photo holds the file and nothing else.
  static readonly PHOTO_FORM = z.object({}).strict();

  static readonly PHOTO_PARAMS = z
    .object({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID), month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH), student_id: z.uuid(ClassReportErrorMessage.INVALID_STUDENT_ID), photo_id: z.uuid(ClassReportErrorMessage.INVALID_PHOTO_ID) })
    .strict();

  static readonly SUBMIT = z.object({ expected_version: z.number().int().min(1) }).strict();

  // What a reviewer decides. Sending a report back needs the reason; an approval needs no words.
  static readonly DECIDE = z
    .object({
      command: z.enum(ClassReportCommand),
      comment: z.string().trim().max(LIMITS.REPORT_COMMENT_MAX).default(""),
      expected_version: z.number().int().min(1),
    })
    .strict()
    .refine((value) => value.command !== ClassReportCommand.REQUEST_REVISION || value.comment.length > 0, { message: ClassReportErrorMessage.COMMENT_REQUIRED, path: ["comment"] });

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

export type SaveLevelTextRequest = z.infer<typeof ClassReportValidation.SAVE_LEVEL_TEXT>;
export type ClassReportQueueQuery = z.infer<typeof ClassReportValidation.QUEUE_QUERY>;
export type MergeSubjectRequest = z.infer<typeof ClassReportValidation.MERGE_SUBJECT>;
export type SetGradeSubjectsRequest = z.infer<typeof ClassReportValidation.SET_SUBJECTS>;
export type SaveStudentReportRequest = z.infer<typeof ClassReportValidation.SAVE_STUDENT>;
export type SaveStudentSubjectRequest = z.infer<typeof ClassReportValidation.SAVE_STUDENT_SUBJECT>;
export type DeliveryRequest = z.infer<typeof ClassReportValidation.DELIVERY>;
export type SubmitClassReportRequest = z.infer<typeof ClassReportValidation.SUBMIT>;
export type DecideClassReportRequest = z.infer<typeof ClassReportValidation.DECIDE>;
export type SaveReportSubjectRequest = z.infer<typeof ClassReportValidation.SAVE_SUBJECT>;
