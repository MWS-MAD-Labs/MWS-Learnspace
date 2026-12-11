import { GenderText, StudentColumnLabel, TeacherRoleText } from "./copy.ts";
import { TableAlignment, type TableColumn } from "./ui.ts";

// Same values as the TeacherRole enum on the server.
export enum TeacherRole {
  HOMEROOM = "HOMEROOM",
  SUPPORTING_HOMEROOM = "SUPPORTING_HOMEROOM",
  SUBJECT_TEACHER = "SUBJECT_TEACHER",
}

export const TEACHER_ROLE_LABEL: Record<TeacherRole, TeacherRoleText> = {
  [TeacherRole.HOMEROOM]: TeacherRoleText.HOMEROOM,
  [TeacherRole.SUPPORTING_HOMEROOM]: TeacherRoleText.SUPPORTING_HOMEROOM,
  [TeacherRole.SUBJECT_TEACHER]: TeacherRoleText.SUBJECT_TEACHER,
};

// Outcome of loading data for a page.
export enum LoadStatus {
  LOADING = "loading",
  OK = "ok",
  FORBIDDEN = "forbidden",
  NOT_FOUND = "not-found",
  UNAVAILABLE = "unavailable",
  REDIRECTING = "redirecting",
  // Saving only: someone else saved first, or the server refused the input.
  CONFLICT = "conflict",
  INVALID = "invalid",
}

// Same values as the Gender enum on the server.
export enum Gender {
  MALE = "MALE",
  FEMALE = "FEMALE",
}

export enum ClassFilterValue {
  ALL = "all",
}

export const GENDER_LABEL: Record<Gender, GenderText> = {
  [Gender.MALE]: GenderText.MALE,
  [Gender.FEMALE]: GenderText.FEMALE,
};

export enum StudentColumn {
  NUMBER = "number",
  STUDENT = "student",
  NICK_NAME = "nick_name",
  NIS = "nis",
  GRADE = "grade",
  GENDER = "gender",
  EMAIL = "email",
  SE_TEACHER = "se_teacher",
  CLASS = "class",
}

export enum ClassColumn {
  NAME = "name",
  ACADEMIC_YEAR = "academic_year",
  GRADE = "grade",
  ADDITIONAL_GRADES = "additional_grades",
  UNIT = "unit",
  ASSIGNMENT = "assignment",
  STUDENTS = "students",
  HOMEROOM = "homeroom",
  PRESENT_TODAY = "present_today",
  ATTENDANCE = "attendance",
}

// Where the attendance of a class stands today: every student recorded, some, or none yet.
export enum ClassAttendanceState {
  COMPLETE = "COMPLETE",
  IN_PROGRESS = "IN_PROGRESS",
  NOT_STARTED = "NOT_STARTED",
}

export const MY_CLASS_COLUMNS: readonly TableColumn[] = [
  { key: ClassColumn.NAME, label: "Class", sortable: true },
  { key: ClassColumn.GRADE, label: "Grade", sortable: true },
  { key: ClassColumn.UNIT, label: "Unit", sortable: true },
  { key: ClassColumn.ASSIGNMENT, label: "Assignment" },
];

export const ALL_CLASS_COLUMNS: readonly TableColumn[] = [
  { key: ClassColumn.NAME, label: "Class", sortable: true },
  { key: ClassColumn.GRADE, label: "Grade", sortable: true },
  { key: ClassColumn.ADDITIONAL_GRADES, label: "Additional Grades" },
  { key: ClassColumn.UNIT, label: "Unit", sortable: true },
  { key: ClassColumn.HOMEROOM, label: "Homeroom" },
  { key: ClassColumn.STUDENTS, label: "Students", sortable: true, align: TableAlignment.RIGHT },
];

// Shown after the others only on a school day of the active year, for those who read the attendance of every class.
export const TODAY_CLASS_COLUMNS: readonly TableColumn[] = [
  { key: ClassColumn.PRESENT_TODAY, label: "Present Today", align: TableAlignment.RIGHT },
  { key: ClassColumn.ATTENDANCE, label: "Attendance" },
];

const column = (key: StudentColumn, label: StudentColumnLabel, sortable = false): TableColumn => ({ key, label, sortable });

// Class page: who supports each student. My students page: which class each student is in.
export const CLASS_STUDENT_COLUMNS: readonly TableColumn[] = [
  column(StudentColumn.NUMBER, StudentColumnLabel.NUMBER),
  column(StudentColumn.STUDENT, StudentColumnLabel.STUDENT, true),
  column(StudentColumn.NICK_NAME, StudentColumnLabel.NICK_NAME),
  column(StudentColumn.NIS, StudentColumnLabel.NIS, true),
  column(StudentColumn.GRADE, StudentColumnLabel.GRADE, true),
  column(StudentColumn.GENDER, StudentColumnLabel.GENDER),
  column(StudentColumn.EMAIL, StudentColumnLabel.EMAIL),
  column(StudentColumn.SE_TEACHER, StudentColumnLabel.SE_TEACHER),
];

export const SUPPORTED_STUDENT_COLUMNS: readonly TableColumn[] = [
  column(StudentColumn.NUMBER, StudentColumnLabel.NUMBER),
  column(StudentColumn.STUDENT, StudentColumnLabel.STUDENT, true),
  column(StudentColumn.NICK_NAME, StudentColumnLabel.NICK_NAME),
  column(StudentColumn.NIS, StudentColumnLabel.NIS, true),
  column(StudentColumn.CLASS, StudentColumnLabel.CLASS, true),
  column(StudentColumn.GRADE, StudentColumnLabel.GRADE, true),
  column(StudentColumn.GENDER, StudentColumnLabel.GENDER),
  column(StudentColumn.EMAIL, StudentColumnLabel.EMAIL),
];
