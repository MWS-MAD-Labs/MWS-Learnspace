import { z } from "zod";
import { AcademicErrorMessage } from "../constants/academic";
import { ClassReportCommand, ClassReportErrorMessage, REPORT_MONTH_PATTERN } from "../constants/class-report";
import { ClassReportKind, ReportScale } from "../generated/prisma/client";
import { endsWithSignOff, IepNarrativeErrorMessage, isClassReviewKind, REVIEW_KINDS, ReviewKind } from "../constants/iep-narrative";
import { ClassNarrativeErrorMessage, HomeroomSummarySection, NarrativePart, NarrativeRevisionStatus, OBJECTIVE_LEVELS } from "../constants/class-narrative";
import { LIMITS } from "../constants/limits";

// A level of the scale of the unit; the service checks it against the number of levels the unit has.
const level = z.number().int().min(1).max(LIMITS.SCALE_LEVELS_MAX);
const words = z.string().trim().min(1).max(LIMITS.REPORT_TEXT_MAX);

const group = z
  .object({
    level,
    is_rest: z.boolean(),
    student_ids: z.array(z.uuid(ClassNarrativeErrorMessage.INVALID_STUDENT_ID)).max(LIMITS.NARRATIVE_STUDENTS_MAX),
    texts: z.partialRecord(z.enum(NarrativePart), words),
  })
  .strict()
  .refine((value) => !value.is_rest || value.student_ids.length === 0, { message: ClassNarrativeErrorMessage.REST_HAS_STUDENTS, path: ["student_ids"] })
  .refine((value) => value.is_rest || value.student_ids.length > 0, { message: ClassNarrativeErrorMessage.GROUP_WITHOUT_STUDENTS, path: ["student_ids"] })
  .refine((value) => (value.texts[NarrativePart.CLOSING]?.length ?? 0) <= LIMITS.REPORT_CLOSING_MAX, { message: ClassNarrativeErrorMessage.CLOSING_TOO_LONG, path: ["texts"] });

// Every summary level of the scale exists from the start, so an unassigned Selected Students level is a valid draft. Assignment and complete text are required at Done.
const summaryGroup = z
  .object({
    level,
    is_rest: z.boolean(),
    student_ids: z.array(z.uuid(ClassNarrativeErrorMessage.INVALID_STUDENT_ID)).max(LIMITS.NARRATIVE_STUDENTS_MAX),
    texts: z.partialRecord(z.enum(NarrativePart), words),
  })
  .strict()
  .refine((value) => !value.is_rest || value.student_ids.length === 0, { message: ClassNarrativeErrorMessage.REST_HAS_STUDENTS, path: ["student_ids"] })
  .refine((value) => (value.texts[NarrativePart.CLOSING]?.length ?? 0) <= LIMITS.REPORT_CLOSING_MAX, { message: ClassNarrativeErrorMessage.CLOSING_TOO_LONG, path: ["texts"] });

// The level of each student at one objective, by student: 0 when the objective does not assess the student.
const objectiveLevels = z.record(z.uuid(ClassNarrativeErrorMessage.INVALID_STUDENT_ID), z.number().int().refine((value) => (OBJECTIVE_LEVELS as readonly number[]).includes(value)));

const part = z.enum(NarrativePart);
const unique = <T>(values: T[]) => new Set(values).size === values.length;

export class ClassNarrativeValidation {
  // What one subject writes: the learning focus of the class and the words for each group of students, level by level.
  static readonly SAVE_SUBJECT = z
    .object({
      expected_version: z.number().int().min(0),
      religion_code: z.string().trim().min(1).max(LIMITS.RELIGION_CODE_MAX).optional(),
      title: z.string().trim().min(1).max(LIMITS.LEARNING_OBJECTIVE_TITLE_MAX).optional(),
      focus: z.string().trim().max(LIMITS.REPORT_FOCUS_MAX),
      // The objectives of a monthly report, each with its id once it has one.
      objectives: z
        .array(z.object({ id: z.uuid(ClassReportErrorMessage.INVALID_OBJECTIVE_ID).optional(), text: z.string().trim().min(1).max(LIMITS.REPORT_OBJECTIVE_MAX), levels: objectiveLevels.default({}) }).strict())
        .max(LIMITS.REPORT_OBJECTIVES_MAX)
        .default([]),
      groups: z.array(group).max(LIMITS.NARRATIVE_GROUPS_MAX).default([]),
    })
    .strict()
    .refine((value) => unique(value.groups.map((entry) => entry.level)), { message: ClassNarrativeErrorMessage.LEVEL_REPEATED, path: ["groups"] })
    .refine((value) => value.groups.filter((entry) => entry.is_rest).length <= 1, { message: ClassNarrativeErrorMessage.REST_REPEATED, path: ["groups"] })
    .refine((value) => unique(value.groups.flatMap((entry) => entry.student_ids)), { message: ClassNarrativeErrorMessage.STUDENT_REPEATED, path: ["groups"] });

  static readonly ADD_LEARNING_OBJECTIVE = z
    .object({
      mode: z.enum(["CUSTOM", "SUBJECT"]),
      title: z.string().trim().max(LIMITS.LEARNING_OBJECTIVE_TITLE_MAX).optional(),
      subject_id: z.uuid(ClassNarrativeErrorMessage.INVALID_SUBJECT_ID).optional(),
    })
    .strict()
    .refine((value) => value.mode !== "CUSTOM" || (value.title?.length ?? 0) > 0, { message: ClassNarrativeErrorMessage.LEARNING_OBJECTIVE_TITLE_REQUIRED, path: ["title"] })
    .refine((value) => value.mode !== "SUBJECT" || value.subject_id !== undefined, { message: ClassNarrativeErrorMessage.LEARNING_OBJECTIVE_SOURCE_REQUIRED, path: ["subject_id"] });

  static readonly NOT_APPLICABLE = z
    .object({ expected_version: z.number().int().min(0) })
    .strict();

  // The homeroom summary of a monthly narrative: the general learning focus and the words for each group of students, level by level.
  static readonly SAVE_SUMMARY = z
    .object({ expected_version: z.number().int().min(0), focus_general: z.string().trim().max(LIMITS.REPORT_FOCUS_GENERAL_MAX).optional(), groups: z.array(summaryGroup).min(LIMITS.SCALE_LEVELS_MIN, ClassNarrativeErrorMessage.SUMMARY_LEVELS_REQUIRED).max(LIMITS.NARRATIVE_GROUPS_MAX).optional() })
    .strict()
    .refine((value) => value.focus_general !== undefined || value.groups !== undefined)
    .refine((value) => !value.groups || unique(value.groups.map((entry) => entry.level)), { message: ClassNarrativeErrorMessage.LEVEL_REPEATED, path: ["groups"] })
    .refine((value) => !value.groups || value.groups.filter((entry) => entry.is_rest).length <= 1, { message: ClassNarrativeErrorMessage.REST_REPEATED, path: ["groups"] })
    .refine((value) => !value.groups || unique(value.groups.flatMap((entry) => entry.student_ids)), { message: ClassNarrativeErrorMessage.STUDENT_REPEATED, path: ["groups"] });

  // The address of a narrative: the class, and the month of a monthly report or the semester of a Mid Semester or a Semester one; a subject or a student when it names one.
  static params(kind: ClassReportKind) {
    const key = kind === ClassReportKind.MONTHLY ? z.object({ month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH) }) : z.object({ semester_id: z.uuid(ClassNarrativeErrorMessage.INVALID_SEMESTER_ID) });
    return key
      .extend({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID), subject_id: z.uuid(ClassNarrativeErrorMessage.INVALID_SUBJECT_ID).optional(), student_id: z.uuid(ClassNarrativeErrorMessage.INVALID_STUDENT_ID).optional(), review_id: z.uuid().optional(), item_index: z.coerce.number().int().min(0).max(19).optional(), event_id: z.uuid(ClassNarrativeErrorMessage.INVALID_EVENT_ID).optional() })
      .strict()
      .transform((value) => ({ id: value.id, key: "month" in value ? value.month : (value as { semester_id: string }).semester_id, subject_id: value.subject_id, student_id: value.student_id, event_id: value.event_id }));
  }

  static readonly CLASS_PARAMS = z.object({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID) }).strict();
  // The grade a call is for, and for the Done and Reopen of a religion subject the religion.
  static readonly SCOPE_QUERY = z.object({ grade_id: z.uuid().optional(), religion_code: z.string().trim().min(1).max(LIMITS.RELIGION_CODE_MAX).optional() }).strict();
  static readonly GRADE_QUERY = z.object({ grade_id: z.uuid().optional() }).strict();
  static readonly SUMMARY_QUERY = this.GRADE_QUERY.extend({ section: z.enum(HomeroomSummarySection).optional() });

  static readonly SUBJECT_PARAMS = z.object({ subject_id: z.uuid(ClassNarrativeErrorMessage.INVALID_SUBJECT_ID) }).strict();


  // The editor sends it back with the reason, or approves it with no words.
  static readonly DECIDE = z
    .object({ command: z.enum(ClassReportCommand), comment: z.string().trim().max(LIMITS.REPORT_COMMENT_MAX).default(""), expected_version: z.number().int().min(1), target: z.object({ scope: z.enum(["GENERAL", "SUMMARY", "SUMMARY_PART", "SUBJECT", "SUBJECT_PART", "EVENT", "PHOTO"]), subject_id: z.uuid().optional(), event_id: z.uuid().optional(), student_id: z.uuid().optional(), level: z.number().int().min(1).max(LIMITS.SCALE_LEVELS_MAX).optional(), part: z.enum(NarrativePart).optional(), selected_text: z.string().trim().max(800).optional(), source_text: z.string().max(600).optional() }).optional(), targets: z.array(z.object({ scope: z.enum(["GENERAL", "SUMMARY", "SUMMARY_PART", "SUBJECT", "SUBJECT_PART", "EVENT", "PHOTO"]), subject_id: z.uuid().optional(), event_id: z.uuid().optional(), student_id: z.uuid().optional(), level: z.number().int().min(1).max(LIMITS.SCALE_LEVELS_MAX).optional(), part: z.enum(NarrativePart).optional(), selected_text: z.string().trim().max(800).optional(), source_text: z.string().max(600).optional() })).max(20).optional(), revision_items: z.array(z.object({ target: z.object({ scope: z.enum(["GENERAL", "SUMMARY", "SUMMARY_PART", "SUBJECT", "SUBJECT_PART", "EVENT", "PHOTO"]), subject_id: z.uuid().optional(), event_id: z.uuid().optional(), student_id: z.uuid().optional(), level: z.number().int().min(1).max(LIMITS.SCALE_LEVELS_MAX).optional(), part: z.enum(NarrativePart).optional(), selected_text: z.string().trim().max(800).optional(), source_text: z.string().max(600).optional() }), comment: z.string().trim().min(1).max(LIMITS.REPORT_COMMENT_MAX), reply_to: z.object({ review_id: z.uuid(), item_index: z.number().int().min(0).max(19) }).strict().optional() })).max(20).optional() })
    .strict()
    .refine((value) => value.command !== ClassReportCommand.REQUEST_REVISION || value.comment.length > 0, { message: ClassReportErrorMessage.COMMENT_REQUIRED, path: ["comment"] });

  // Several narratives approved together: each by its class, kind and month or semester, at the version the reviewer read.
  static readonly APPROVE_MANY = z
    .object({
      items: z
        .array(
          z
            .object({ class_id: z.uuid(), kind: z.enum(ClassReportKind), key: z.string().trim().min(1).max(64), expected_version: z.number().int().min(1) })
            .strict()
            .refine((item) => (item.kind === ClassReportKind.MONTHLY ? REPORT_MONTH_PATTERN.test(item.key) : z.uuid().safeParse(item.key).success), { message: ClassNarrativeErrorMessage.INVALID_SEMESTER_ID, path: ["key"] }),
        )
        .min(1)
        .max(LIMITS.NARRATIVE_BATCH_MAX),
    })
    .strict();

  // An approved narrative back to its writers: why, and the version it was read at.
  static readonly RETURN = z
    .object({ reason: z.string().trim().min(1, ClassNarrativeErrorMessage.RETURN_REASON_REQUIRED).max(LIMITS.NARRATIVE_RETURN_REASON_MAX), expected_version: z.number().int().min(1) })
    .strict();

  // Why a part is written for one student: the part then keeps its words when the narrative is approved again.
  // One part of one student, written on its own with the reason; the highlight names the subject.
  static readonly EDIT = z
    .object({ field: part, subject_id: z.uuid(ClassNarrativeErrorMessage.INVALID_SUBJECT_ID).optional(), text: words, reason: z.string().trim().min(1, ClassNarrativeErrorMessage.REASON_REQUIRED).max(LIMITS.NARRATIVE_CUSTOM_REASON_MAX) })
    .strict()
    .refine((value) => value.field !== NarrativePart.CLOSING || value.text.length <= LIMITS.REPORT_CLOSING_MAX, { message: ClassNarrativeErrorMessage.CLOSING_TOO_LONG, path: ["text"] });

  // Back to the words of the narrative for one part of one student.
  static readonly RESET = z.object({ field: part, subject_id: z.uuid(ClassNarrativeErrorMessage.INVALID_SUBJECT_ID).optional() }).strict();

  // The phases a unit uses, one after the other: each holds its reviewers, and a user is in only one phase, once. A class report chain may start from a month
  // (`effective_from`, the first month of the semester for Mid Semester and Semester) and is used until a later one; null or none is from the start.
  // No phases for a later start takes that version away.
  static readonly SET_PHASES = z
    .object({
      kind: z.enum(REVIEW_KINDS, { error: IepNarrativeErrorMessage.INVALID_KIND }).default(ReviewKind.CLASS_REPORT),
      effective_from: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, ClassNarrativeErrorMessage.INVALID_EFFECTIVE_FROM).nullable().default(null),
      phases: z
        .array(z.object({ reviewer_ids: z.array(z.uuid(ClassNarrativeErrorMessage.INVALID_REVIEWER_ID)).min(1, ClassNarrativeErrorMessage.PHASE_EMPTY).max(LIMITS.REVIEWERS_PER_PHASE_MAX) }).strict())
        .max(LIMITS.REVIEW_PHASES_MAX),
    })
    .strict()
    .refine((value) => value.phases.length > 0 || value.effective_from !== null, { message: ClassNarrativeErrorMessage.PHASES_REQUIRED, path: ["phases"] })
    .refine((value) => !endsWithSignOff(value.kind) || value.phases.length !== 1, { message: ClassNarrativeErrorMessage.SIGN_OFF_REQUIRED, path: ["phases"] })
    .refine((value) => endsWithSignOff(value.kind) || value.phases.length <= 1, { message: ClassNarrativeErrorMessage.ONE_PHASE, path: ["phases"] })
    .refine((value) => value.effective_from === null || isClassReviewKind(value.kind), { message: ClassNarrativeErrorMessage.EFFECTIVE_FROM_IEP, path: ["effective_from"] })
    .refine((value) => {
      const ids = value.phases.flatMap((phase) => phase.reviewer_ids);
      return new Set(ids).size === ids.length;
    }, { message: ClassNarrativeErrorMessage.REVIEWER_REPEATED, path: ["phases"] });

  // Who can be picked as a reviewer depends on the kind of document.
  static readonly CANDIDATES_QUERY = z.object({ kind: z.enum(REVIEW_KINDS, { error: IepNarrativeErrorMessage.INVALID_KIND }).default(ReviewKind.CLASS_REPORT) }).strict();

  static readonly UNIT_PARAMS = z.object({ id: z.uuid() }).strict();

  // An event of a Mid Semester or Semester narrative: its name, and the one text for every student, which may wait until Done.
  static readonly SAVE_EVENT = z
    .object({ expected_version: z.number().int().min(0), title: z.string().trim().min(1).max(LIMITS.EVENT_TITLE_MAX), text: z.string().trim().max(LIMITS.EVENT_TEXT_MAX).default("") })
    .strict();

  static readonly EVENT_PARAMS = z.object({ event_id: z.uuid(ClassNarrativeErrorMessage.INVALID_EVENT_ID) }).passthrough();

  // The names of the levels of a unit for one kind of report, lowest first.
  static readonly SET_SCALE = z
    .object({
      kind: z.enum(ClassReportKind, { error: ClassReportErrorMessage.INVALID_KIND }),
      levels: z.array(z.string().trim().min(1).max(LIMITS.SCALE_LEVEL_NAME_MAX)).min(LIMITS.SCALE_LEVELS_MIN).max(LIMITS.SCALE_LEVELS_MAX),
    })
    .strict()
    .refine((value) => unique(value.levels.map((name) => name.toLowerCase())), { message: ClassNarrativeErrorMessage.SCALE_NAMES_REPEATED, path: ["levels"] });

  static readonly SET_SUBJECT_SCALE = z
    .object({
      scale: z.enum(ReportScale, { error: ClassReportErrorMessage.INVALID_SCALE }),
      levels: z.array(z.string().trim().min(1).max(LIMITS.SCALE_LEVEL_NAME_MAX)).min(LIMITS.SCALE_LEVELS_MIN).max(LIMITS.SCALE_LEVELS_MAX),
    })
    .strict()
    .refine((value) => unique(value.levels.map((name) => name.toLowerCase())), { message: ClassNarrativeErrorMessage.SCALE_NAMES_REPEATED, path: ["levels"] });

  // The route also contains the normal narrative address (class id and month/semester).
  static readonly REVISION_ITEM_PARAMS = z.object({ review_id: z.uuid(), item_index: z.coerce.number().int().min(0).max(19) }).passthrough();
  static readonly REVISION_ITEM = z
    .object({ status: z.enum([NarrativeRevisionStatus.RESOLVED, NarrativeRevisionStatus.UNCLEAR]), note: z.string().trim().max(LIMITS.REPORT_COMMENT_MAX).default("") })
    .strict()
    .refine((value) => value.status !== NarrativeRevisionStatus.UNCLEAR || value.note.length > 0, { message: ClassNarrativeErrorMessage.QUESTION_REQUIRED, path: ["note"] });

  static readonly CUSTOM_REASON = z.string().trim().min(1, ClassNarrativeErrorMessage.REASON_REQUIRED).max(LIMITS.NARRATIVE_CUSTOM_REASON_MAX);
}

export type SaveNarrativeSubjectRequest = z.infer<typeof ClassNarrativeValidation.SAVE_SUBJECT>;
export type AddLearningObjectiveRequest = z.infer<typeof ClassNarrativeValidation.ADD_LEARNING_OBJECTIVE>;
export type NotApplicableLearningObjectiveRequest = z.infer<typeof ClassNarrativeValidation.NOT_APPLICABLE>;
export type SaveNarrativeSummaryRequest = z.infer<typeof ClassNarrativeValidation.SAVE_SUMMARY>;
export type DecideNarrativeRequest = z.infer<typeof ClassNarrativeValidation.DECIDE>;
export type ApproveNarrativesRequest = z.infer<typeof ClassNarrativeValidation.APPROVE_MANY>;
export type ReturnNarrativeRequest = z.infer<typeof ClassNarrativeValidation.RETURN>;
export type EditNarrativePartRequest = z.infer<typeof ClassNarrativeValidation.EDIT>;
export type ResetNarrativePartRequest = z.infer<typeof ClassNarrativeValidation.RESET>;
export type SetReviewPhasesRequest = z.infer<typeof ClassNarrativeValidation.SET_PHASES>;
export type SaveNarrativeEventRequest = z.infer<typeof ClassNarrativeValidation.SAVE_EVENT>;
export type SetReportScaleRequest = z.infer<typeof ClassNarrativeValidation.SET_SCALE>;
export type SetSubjectScaleRequest = z.infer<typeof ClassNarrativeValidation.SET_SUBJECT_SCALE>;
