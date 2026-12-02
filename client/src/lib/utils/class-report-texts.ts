import { NARRATIVE_TOKEN_GROUPS, NarrativeToken, narrativeValues, type NarrativeValues } from "#lib/utils/iep-narrative-tokens.ts";
import { monthLabel } from "#lib/utils/class-report.ts";
import type { ClassReportLevelText, StudentReport } from "#lib/validation/class-report.ts";
import { ReportTextField } from "#lib/constants/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// The words of the IEP texts that are about the SE side of the IEP mean nothing in a class report.
const NOT_FOR_CLASS = new Set<NarrativeToken>([NarrativeToken.SE_TEACHER, NarrativeToken.SE_HEAD]);

// The groups of words a text of a level may use: those of the IEP texts that a class report has.
export const CLASS_TOKEN_GROUPS = NARRATIVE_TOKEN_GROUPS.map((group) => ({ ...group, tokens: group.tokens.filter((item) => !NOT_FOR_CLASS.has(item.token)) })).filter((group) => group.tokens.length > 0);

// What the words of a student are, for the month of the report.
export const classTextValues = (student: Pick<StudentReport, "student" | "class_label" | "student_words" | "month">): NarrativeValues =>
  narrativeValues({ student: student.student, class_label: student.class_label, se_teachers: [], student_words: student.student_words }, monthLabel(student.month));

// The text kept for a part at a level: the one for the subject in the grade of the student, then the one for the subject in every grade, then the one for every subject; none when none is written.
export function resolveText(items: readonly ClassReportLevelText[], field: ReportTextField, level: number, subjectId: string | null, gradeId: string | null = null): ClassReportLevelText | undefined {
  const same = items.filter((item) => item.field === field && item.level === level);
  const forSubject = subjectId ? same.filter((item) => item.subject_id === subjectId) : [];
  return (gradeId ? forSubject.find((item) => item.grade_id === gradeId) : undefined) ?? forSubject.find((item) => item.grade_id === null) ?? same.find((item) => item.subject_id === null);
}

// The words of the student of a Mid Semester report, for the tokens of a text.
export const midTextValues = (student: { student: StudentReport["student"]; class_label: string | null; student_words: StudentReport["student_words"]; semester: { name: string } }): NarrativeValues =>
  narrativeValues({ student: student.student, class_label: student.class_label, se_teachers: [], student_words: student.student_words }, student.semester.name);

// The most a box of a part of a report holds, which a text put into it must not pass.
export const textMaxOf = (field: ReportTextField): number =>
  field === ReportTextField.CLOSING ? LIMITS.REPORT_CLOSING_MAX : field === ReportTextField.FOCUS ? LIMITS.REPORT_FOCUS_MAX : LIMITS.REPORT_TEXT_MAX;
