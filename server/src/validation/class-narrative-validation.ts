import { z } from "zod";
import { ClassReportCommand, ClassReportErrorMessage } from "../constants/class-report";
import { ClassNarrativeErrorMessage, NARRATIVE_LEVELS, NarrativePart } from "../constants/class-narrative";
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

const unique = <T>(values: T[]) => new Set(values).size === values.length;

export class ClassNarrativeValidation {
  // What one subject writes: the learning focus of the class and the words for each group of students, level by level.
  static readonly SAVE_SUBJECT = z
    .object({
      expected_version: z.number().int().min(0),
      focus: z.string().trim().max(LIMITS.REPORT_FOCUS_MAX),
      groups: z.array(group).max(LIMITS.NARRATIVE_GROUPS_MAX),
    })
    .strict()
    .refine((value) => unique(value.groups.map((entry) => entry.level)), { message: ClassNarrativeErrorMessage.LEVEL_REPEATED, path: ["groups"] })
    .refine((value) => value.groups.filter((entry) => entry.is_rest).length <= 1, { message: ClassNarrativeErrorMessage.REST_REPEATED, path: ["groups"] })
    .refine((value) => unique(value.groups.flatMap((entry) => entry.student_ids)), { message: ClassNarrativeErrorMessage.STUDENT_REPEATED, path: ["groups"] });

  static readonly SUBJECT_PARAMS = z.object({ subject_id: z.uuid(ClassNarrativeErrorMessage.INVALID_SUBJECT_ID) }).strict();

  static readonly SUBMIT = z.object({ expected_version: z.number().int().min(1) }).strict();

  // The editor sends it back with the reason, or approves it with no words.
  static readonly DECIDE = z
    .object({ command: z.enum(ClassReportCommand), comment: z.string().trim().max(LIMITS.REPORT_COMMENT_MAX).default(""), expected_version: z.number().int().min(1) })
    .strict()
    .refine((value) => value.command !== ClassReportCommand.REQUEST_REVISION || value.comment.length > 0, { message: ClassReportErrorMessage.COMMENT_REQUIRED, path: ["comment"] });

  // Why a part is written for one student: the part then keeps its words when the narrative is approved again.
  static readonly CUSTOM_REASON = z.string().trim().min(1, ClassNarrativeErrorMessage.REASON_REQUIRED).max(LIMITS.NARRATIVE_CUSTOM_REASON_MAX);
}

export type SaveNarrativeSubjectRequest = z.infer<typeof ClassNarrativeValidation.SAVE_SUBJECT>;
export type SubmitNarrativeRequest = z.infer<typeof ClassNarrativeValidation.SUBMIT>;
export type DecideNarrativeRequest = z.infer<typeof ClassNarrativeValidation.DECIDE>;
