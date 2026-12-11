import { DirectoryColumnLabel, DirectoryText } from "#lib/constants/copy.ts";
import { TeacherRoleText } from "#lib/constants/copy.ts";
import { TeacherRole } from "#lib/constants/academic.ts";
import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
import type { DirectoryTeacherAssignment } from "#lib/validation/directory.ts";

export enum DirectoryStudentColumn { STUDENT = "student", NIS = "nis", GRADE = "grade", CLASS = "class", UNIT = "unit" }
export enum DirectoryTeacherColumn { TEACHER = "teacher", EMAIL = "email", ASSIGNMENTS = "assignments", UNITS = "units", SUPPORTED = "supported" }

export const DIRECTORY_STUDENT_COLUMNS: readonly TableColumn[] = [
  { key: DirectoryStudentColumn.STUDENT, label: DirectoryColumnLabel.STUDENT },
  { key: DirectoryStudentColumn.NIS, label: DirectoryColumnLabel.NIS },
  { key: DirectoryStudentColumn.GRADE, label: DirectoryColumnLabel.GRADE },
  { key: DirectoryStudentColumn.CLASS, label: DirectoryColumnLabel.CLASS },
  { key: DirectoryStudentColumn.UNIT, label: DirectoryColumnLabel.UNIT },
];

const numeric = (key: DirectoryTeacherColumn, label: DirectoryColumnLabel): TableColumn => ({ key, label, align: TableAlignment.RIGHT });
export const DIRECTORY_TEACHER_COLUMNS: readonly TableColumn[] = [
  { key: DirectoryTeacherColumn.TEACHER, label: DirectoryColumnLabel.TEACHER },
  { key: DirectoryTeacherColumn.EMAIL, label: DirectoryColumnLabel.EMAIL },
  numeric(DirectoryTeacherColumn.ASSIGNMENTS, DirectoryColumnLabel.ASSIGNMENTS),
  numeric(DirectoryTeacherColumn.UNITS, DirectoryColumnLabel.UNITS),
  numeric(DirectoryTeacherColumn.SUPPORTED, DirectoryColumnLabel.SUPPORTED_STUDENTS),
];

const ROLE_LABEL: Record<TeacherRole, TeacherRoleText> = {
  [TeacherRole.HOMEROOM]: TeacherRoleText.HOMEROOM,
  [TeacherRole.SUPPORTING_HOMEROOM]: TeacherRoleText.SUPPORTING_HOMEROOM,
  [TeacherRole.SUBJECT_TEACHER]: TeacherRoleText.SUBJECT_TEACHER,
};

export const assignmentItem = (assignment: DirectoryTeacherAssignment) => ({
  label: assignment.class_name,
  hint: assignment.subject ? `${ROLE_LABEL[assignment.role]} / ${assignment.subject}` : ROLE_LABEL[assignment.role],
});

// The units to filter by, from the classes: All Units first, then each unit by name.
export const directoryUnitOptions = (classes: readonly { unit: { id: string; name: string } | null }[]) => [
  { value: "", label: DirectoryText.ALL_UNITS },
  ...[...new Map(classes.flatMap((klass) => (klass.unit ? [[klass.unit.id, klass.unit.name] as const] : []))).entries()]
    .sort((left, right) => left[1].localeCompare(right[1], undefined, { numeric: true }))
    .map(([value, label]) => ({ value, label })),
];

// How many the filters find, at the end of the bar: "58 teachers".
export const directoryCount = (total: number, word: DirectoryText.STUDENT_COUNT | DirectoryText.TEACHER_COUNT) => `${total} ${word}`;
