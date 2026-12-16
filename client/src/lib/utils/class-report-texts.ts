import { NARRATIVE_TOKEN_GROUPS, NarrativeToken, narrativeValues, unknownTokens, type NarrativeValues } from "#lib/utils/iep-narrative-tokens.ts";
import { monthLabel } from "#lib/utils/class-report.ts";
import type { StudentReport } from "#lib/validation/class-report.ts";

// The words of the IEP texts that are about the SE side of the IEP mean nothing in a class report.
const NOT_FOR_CLASS = new Set<NarrativeToken>([NarrativeToken.SE_TEACHER, NarrativeToken.SE_HEAD]);

// The groups of words a text of a level may use: those of the IEP texts that a class report has.
export const CLASS_TOKEN_GROUPS = NARRATIVE_TOKEN_GROUPS.map((group) => ({ ...group, tokens: group.tokens.filter((item) => !NOT_FOR_CLASS.has(item.token)) })).filter((group) => group.tokens.length > 0);

const CLASS_TOKENS = new Set<string>(CLASS_TOKEN_GROUPS.flatMap((group) => group.tokens.map((item) => item.token)));

// The words between braces of a class text that nothing fills.
export const classUnknownTokens = (text: string, subjects: readonly string[]): string[] => unknownTokens(text, CLASS_TOKENS, subjects);

// What the words of a student are, for the month of the report.
export const classTextValues = (student: Pick<StudentReport, "student" | "class_label" | "student_words" | "month">): NarrativeValues =>
  narrativeValues({ student: student.student, class_label: student.class_label, se_teachers: [], student_words: student.student_words }, monthLabel(student.month));

// The words of the student of a Mid Semester report, for the tokens of a text.
export const midTextValues = (student: { student: StudentReport["student"]; class_label: string | null; student_words: StudentReport["student_words"]; semester: { name: string } }): NarrativeValues =>
  narrativeValues({ student: student.student, class_label: student.class_label, se_teachers: [], student_words: student.student_words }, student.semester.name);
