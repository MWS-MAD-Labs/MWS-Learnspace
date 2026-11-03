import { ClassColumn, GENDER_LABEL, StudentColumn, TEACHER_ROLE_LABEL, TeacherRole } from "#lib/constants/academic.ts";
import { ClassText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import type { SchoolClass, Student, SupportedStudent, TeachingAssignment } from "#lib/validation/academic.ts";

type ClassSummary = TeachingAssignment["class"];

// One card per class, with every role and subject the teacher has there.
export type ClassDuties = { class: ClassSummary; duties: string[] };

export type UnitGroup = { unit: string | null; classes: SchoolClass[] };

export type ClassTableRow = {
  id: string;
  name: string;
  academicYearId: string | null;
  academicYear: string | null;
  grade: string;
  additionalGrades: string[];
  unit: string | null;
  duties: string[];
};

// Subject teachers are shown by subject; other roles by their label, plus a subject if any.
function dutiesOf(assignment: TeachingAssignment): string[] {
  const role = assignment.role === TeacherRole.SUBJECT_TEACHER ? [] : [TEACHER_ROLE_LABEL[assignment.role]];
  const subject = assignment.subject ? [assignment.subject.name] : [];
  const duties = [...role, ...subject];
  return duties.length > 0 ? duties : [TEACHER_ROLE_LABEL[assignment.role]];
}

// Keeps the server's order (class name) and merges duties of the same class.
export function groupAssignmentsByClass(assignments: TeachingAssignment[]): ClassDuties[] {
  const byClass = new Map<string, ClassDuties>();
  for (const assignment of assignments) {
    const entry = byClass.get(assignment.class.id) ?? { class: assignment.class, duties: [] };
    for (const duty of dutiesOf(assignment)) if (!entry.duties.includes(duty)) entry.duties.push(duty);
    byClass.set(assignment.class.id, entry);
  }
  return [...byClass.values()];
}

// The server sorts by unit name with unit-less classes last, so groups keep that order.
export function groupClassesByUnit(classes: SchoolClass[]): UnitGroup[] {
  const byUnit = new Map<string, UnitGroup>();
  for (const klass of classes) {
    const key = klass.unit?.id ?? "";
    const group = byUnit.get(key) ?? { unit: klass.unit?.name ?? null, classes: [] };
    group.classes.push(klass);
    byUnit.set(key, group);
  }
  return [...byUnit.values()];
}

export const toAssignedClassRow = (entry: ClassDuties): ClassTableRow => ({
  id: entry.class.id,
  name: entry.class.name,
  academicYearId: null,
  academicYear: null,
  grade: entry.class.grade.name,
  additionalGrades: [],
  unit: entry.class.unit?.name ?? null,
  duties: entry.duties,
});

export const toClassTableRow = (klass: SchoolClass, academicYear: string | null): ClassTableRow => ({
  id: klass.id,
  name: klass.name,
  academicYearId: klass.academic_year_id,
  academicYear,
  grade: klass.grade.name,
  additionalGrades: klass.additional_grades.map((grade) => grade.name),
  unit: klass.unit?.name ?? null,
  duties: [],
});

export const classSearchTexts = (row: ClassTableRow) => [
  row.name,
  row.academicYear ?? "",
  row.grade,
  row.unit ?? "",
  ...row.additionalGrades,
  ...row.duties,
];

export function classSortValue(row: ClassTableRow, key: string): string {
  switch (key) {
    case ClassColumn.NAME:
      return row.name;
    case ClassColumn.GRADE:
      return row.grade;
    case ClassColumn.UNIT:
      return row.unit ?? "";
    default:
      return "";
  }
}

// "Elementary · Grade 1", or just the grade for a class without a unit.
export const classMeta = (klass: Pick<ClassSummary, "unit" | "grade">) =>
  [klass.unit?.name, klass.grade.name].filter(Boolean).join(ClassText.META_SEPARATOR);

// Anyone who may open the students or the attendance of every class sees every class.
const ALL_CLASSES_PERMISSIONS: readonly Permission[] = [
  Permission.STUDENTS_READ_ALL,
  Permission.ATTENDANCE_READ,
  Permission.ATTENDANCE_MANAGE,
];

export const canSeeAllClasses = (permissions: readonly string[]) =>
  ALL_CLASSES_PERMISSIONS.some((permission) => permissions.includes(permission));

// One row of a student table, shared by the class page and My students.
export type StudentTableRow = {
  id: string;
  full_name: string;
  nick_name: string;
  nis: string | null;
  grade: string | null;
  gender: string;
  email: string;
  support_teachers: string[];
  class_id: string | null;
  class_name: string | null;
};

const baseRow = (student: Student | SupportedStudent) => ({
  id: student.id,
  full_name: student.full_name,
  nick_name: student.nick_name,
  nis: student.nis,
  grade: student.grade?.name ?? null,
  gender: GENDER_LABEL[student.gender],
  email: student.email,
});

export const toClassStudentRow = (student: Student): StudentTableRow => ({
  ...baseRow(student),
  support_teachers: student.support_teachers.map((teacher) => teacher.name),
  class_id: null,
  class_name: null,
});

export const toSupportedStudentRow = (student: SupportedStudent): StudentTableRow => ({
  ...baseRow(student),
  support_teachers: [],
  class_id: student.class?.id ?? null,
  class_name: student.class?.name ?? null,
});

export const studentSearchTexts = (row: StudentTableRow) => [row.full_name, row.nick_name, row.nis ?? ""];

export function studentSortValue(row: StudentTableRow, key: string): string {
  switch (key) {
    case StudentColumn.STUDENT:
      return row.full_name;
    case StudentColumn.NIS:
      return row.nis ?? "";
    case StudentColumn.GRADE:
      return row.grade ?? "";
    case StudentColumn.CLASS:
      return row.class_name ?? "";
    default:
      return "";
  }
}
