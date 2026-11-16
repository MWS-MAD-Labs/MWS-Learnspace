import { DirectoryColumnLabel } from "#lib/constants/copy.ts";
import { TeacherRoleText } from "#lib/constants/copy.ts";
import { TeacherRole } from "#lib/constants/academic.ts";
import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
import type { DirectoryTeacherAssignment } from "#lib/validation/directory.ts";

export enum DirectoryStudentColumn { STUDENT = "student", NIS = "nis", GRADE = "grade", CLASS = "class", UNIT = "unit" }
export enum DirectoryTeacherColumn { TEACHER = "teacher", EMAIL = "email", UNIT = "unit", ASSIGNMENTS = "assignments", SUPPORTED = "supported", WAITING = "waiting", IN_PROGRESS = "in-progress", OVERDUE = "overdue", COMPLETED = "completed" }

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
  { key: DirectoryTeacherColumn.UNIT, label: DirectoryColumnLabel.UNIT },
  { key: DirectoryTeacherColumn.ASSIGNMENTS, label: DirectoryColumnLabel.ASSIGNMENTS },
  numeric(DirectoryTeacherColumn.SUPPORTED, DirectoryColumnLabel.SUPPORTED_STUDENTS),
  numeric(DirectoryTeacherColumn.WAITING, DirectoryColumnLabel.WAITING),
  numeric(DirectoryTeacherColumn.IN_PROGRESS, DirectoryColumnLabel.IN_PROGRESS),
  numeric(DirectoryTeacherColumn.OVERDUE, DirectoryColumnLabel.OVERDUE),
  numeric(DirectoryTeacherColumn.COMPLETED, DirectoryColumnLabel.COMPLETED),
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
