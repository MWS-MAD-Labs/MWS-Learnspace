import { z } from "zod";
import { AcademicErrorMessage } from "../constants/academic";
import { ClassReportCommand, ClassReportErrorMessage, REPORT_MONTH_PATTERN } from "../constants/class-report";
import { ClassReportKind } from "../generated/prisma/client";
import { ClassNarrativeErrorMessage, NARRATIVE_LEVELS, NarrativePart, OBJECTIVE_LEVELS } from "../constants/class-narrative";
import { LIMITS } from "../constants/limits";

const level = z.number().int().refine((value) => (NARRATIVE_LEVELS as readonly number[]).includes(value));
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

// The level of each student at one objective, by student: 0 when the objective does not assess the student.
const objectiveLevels = z.record(z.uuid(ClassNarrativeErrorMessage.INVALID_STUDENT_ID), z.number().int().refine((value) => (OBJECTIVE_LEVELS as readonly number[]).includes(value)));

const part = z.enum(NarrativePart);
const unique = <T>(values: T[]) => new Set(values).size === values.length;

export class ClassNarrativeValidation {
  // What one subject writes: the learning focus of the class and the words for each group of students, level by level.
  static readonly SAVE_SUBJECT = z
    .object({
      expected_version: z.number().int().min(0),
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

  // The homeroom summary of a monthly narrative: the words for each group of students, level by level.
  static readonly SAVE_SUMMARY = z
    .object({ expected_version: z.number().int().min(0), groups: z.array(group).max(LIMITS.NARRATIVE_GROUPS_MAX) })
    .strict()
    .refine((value) => unique(value.groups.map((entry) => entry.level)), { message: ClassNarrativeErrorMessage.LEVEL_REPEATED, path: ["groups"] })
    .refine((value) => value.groups.filter((entry) => entry.is_rest).length <= 1, { message: ClassNarrativeErrorMessage.REST_REPEATED, path: ["groups"] })
    .refine((value) => unique(value.groups.flatMap((entry) => entry.student_ids)), { message: ClassNarrativeErrorMessage.STUDENT_REPEATED, path: ["groups"] });

  // The address of a narrative: the class, and the month of a monthly report or the semester of a Mid Semester or a Semester one; a subject or a student when it names one.
  static params(kind: ClassReportKind) {
    const key = kind === ClassReportKind.MONTHLY ? z.object({ month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH) }) : z.object({ semester_id: z.uuid(ClassNarrativeErrorMessage.INVALID_SEMESTER_ID) });
    return key
      .extend({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID), subject_id: z.uuid(ClassNarrativeErrorMessage.INVALID_SUBJECT_ID).optional(), student_id: z.uuid(ClassNarrativeErrorMessage.INVALID_STUDENT_ID).optional() })
      .strict()
      .transform((value) => ({ id: value.id, key: "month" in value ? value.month : (value as { semester_id: string }).semester_id, subject_id: value.subject_id, student_id: value.student_id }));
  }

  static readonly CLASS_PARAMS = z.object({ id: z.uuid(AcademicErrorMessage.INVALID_CLASS_ID) }).strict();

  static readonly SUBJECT_PARAMS = z.object({ subject_id: z.uuid(ClassNarrativeErrorMessage.INVALID_SUBJECT_ID) }).strict();


  // The editor sends it back with the reason, or approves it with no words.
  static readonly DECIDE = z
    .object({ command: z.enum(ClassReportCommand), comment: z.string().trim().max(LIMITS.REPORT_COMMENT_MAX).default(""), expected_version: z.number().int().min(1) })
    .strict()
    .refine((value) => value.command !== ClassReportCommand.REQUEST_REVISION || value.comment.length > 0, { message: ClassReportErrorMessage.COMMENT_REQUIRED, path: ["comment"] });

  // Why a part is written for one student: the part then keeps its words when the narrative is approved again.
  // One part of one student, written on its own with the reason; the highlight names the subject.
  static readonly EDIT = z
    .object({ field: part, subject_id: z.uuid(ClassNarrativeErrorMessage.INVALID_SUBJECT_ID).optional(), text: words, reason: z.string().trim().min(1, ClassNarrativeErrorMessage.REASON_REQUIRED).max(LIMITS.NARRATIVE_CUSTOM_REASON_MAX) })
    .strict()
    .refine((value) => value.field !== NarrativePart.CLOSING || value.text.length <= LIMITS.REPORT_CLOSING_MAX, { message: ClassNarrativeErrorMessage.CLOSING_TOO_LONG, path: ["text"] });

  // Back to the words of the narrative for one part of one student.
  static readonly RESET = z.object({ field: part, subject_id: z.uuid(ClassNarrativeErrorMessage.INVALID_SUBJECT_ID).optional() }).strict();

  // The editor marks the parts written for students as looked at.
  static readonly REVIEW = z.object({ ids: z.array(z.uuid()).min(1).max(LIMITS.REPORT_FILL_ENTRIES_MAX) }).strict();

  // The editor sends parts written for students back, with why: they return to the words of the narrative.
  static readonly REVISE_EDITS = z.object({ ids: z.array(z.uuid()).min(1).max(LIMITS.REPORT_FILL_ENTRIES_MAX), comment: z.string().trim().min(1, ClassNarrativeErrorMessage.REASON_REQUIRED).max(LIMITS.REPORT_COMMENT_MAX) }).strict();

  static readonly CUSTOM_REASON = z.string().trim().min(1, ClassNarrativeErrorMessage.REASON_REQUIRED).max(LIMITS.NARRATIVE_CUSTOM_REASON_MAX);
}

export type SaveNarrativeSubjectRequest = z.infer<typeof ClassNarrativeValidation.SAVE_SUBJECT>;
export type SaveNarrativeSummaryRequest = z.infer<typeof ClassNarrativeValidation.SAVE_SUMMARY>;
export type DecideNarrativeRequest = z.infer<typeof ClassNarrativeValidation.DECIDE>;
export type EditNarrativePartRequest = z.infer<typeof ClassNarrativeValidation.EDIT>;
export type ResetNarrativePartRequest = z.infer<typeof ClassNarrativeValidation.RESET>;
export type ReviseCustomEditsRequest = z.infer<typeof ClassNarrativeValidation.REVISE_EDITS>;
export type ReviewCustomEditsRequest = z.infer<typeof ClassNarrativeValidation.REVIEW>;
