import { ClassAttendanceState, ClassColumn, GENDER_LABEL, StudentColumn, TEACHER_ROLE_LABEL, TeacherRole } from "#lib/constants/academic.ts";
import { ClassTableText, ClassText, DutyHint } from "#lib/constants/copy.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { Permission } from "#lib/constants/permissions.ts";
import type { SchoolClass, Student, SupportedStudent, TeachingAssignment } from "#lib/validation/academic.ts";
import type { AttendanceOverview } from "#lib/validation/attendance.ts";

type ClassSummary = TeachingAssignment["class"];

// One card per class, with every role and subject the teacher has there.
// duties are plain words for sorting and searching; items carry what each one means, for the list a count opens.
export type DutyItem = { label: string; hint: string };
export type ClassDuties = { class: ClassSummary; duties: string[]; items: DutyItem[] };

export type UnitGroup = { unit: string | null; classes: SchoolClass[] };

export type ClassTableRow = {
  id: string;
  name: string;
  academicYearId: string | null;
  academicYear: string | null;
  grade: string;
  additionalGrades: string[];
  unit: string | null;
  // How many active students the class has and who its homeroom teachers are. Not known for a class read from an assignment.
  studentCount: number | null;
  homeroom: string[];
  duties: string[];
  dutyItems: DutyItem[];
  // The attendance of today, when it is known for this class.
  today?: ClassToday;
};

export type ClassToday = { present: number; state: ClassAttendanceState };

export const CLASS_ATTENDANCE_LABEL: Record<ClassAttendanceState, string> = {
  [ClassAttendanceState.COMPLETE]: "Complete",
  [ClassAttendanceState.IN_PROGRESS]: "In Progress",
  [ClassAttendanceState.NOT_STARTED]: "Not Started",
};

export const CLASS_ATTENDANCE_TONE: Record<ClassAttendanceState, BadgeTone> = {
  [ClassAttendanceState.COMPLETE]: BadgeTone.SUCCESS,
  [ClassAttendanceState.IN_PROGRESS]: BadgeTone.WARNING,
  [ClassAttendanceState.NOT_STARTED]: BadgeTone.NEUTRAL,
};

// Today for each class with students: how many came (present or late) and whether everyone, some, or nobody is recorded yet.
export function todayByClass(overview: AttendanceOverview): Map<string, ClassToday> {
  const found = new Map<string, ClassToday>();
  for (const row of overview.classes) {
    if (row.student_count === 0) continue;
    const { totals } = row;
    const recorded = totals.PRESENT + totals.LATE + totals.SICK + totals.EXCUSED_ABSENCE + totals.UNEXCUSED_ABSENCE;
    const state = recorded === 0 ? ClassAttendanceState.NOT_STARTED : totals.NOT_RECORDED > 0 ? ClassAttendanceState.IN_PROGRESS : ClassAttendanceState.COMPLETE;
    found.set(row.class.id, { present: totals.PRESENT + totals.LATE, state });
  }
  return found;
}

// "2026/2027 · 24 classes · 412 students", for the end of the filters.
export function classesMeta(year: string | null, rows: readonly ClassTableRow[]): string {
  const students = rows.reduce((sum, row) => sum + (row.studentCount ?? 0), 0);
  return [
    year,
    `${rows.length} ${rows.length === 1 ? ClassTableText.CLASS_ONE : ClassTableText.CLASS_MANY}`,
    `${students} ${students === 1 ? ClassTableText.STUDENT_ONE : ClassTableText.STUDENT_MANY}`,
  ].filter((part): part is string => part !== null).join(" · ");
}

// Subject teachers are shown by subject; other roles by their label, plus a subject if any.
function dutiesOf(assignment: TeachingAssignment): string[] {
  const role = assignment.role === TeacherRole.SUBJECT_TEACHER ? [] : [TEACHER_ROLE_LABEL[assignment.role]];
  const subject = assignment.subject ? [assignment.subject.name] : [];
  const duties = [...role, ...subject];
  return duties.length > 0 ? duties : [TEACHER_ROLE_LABEL[assignment.role]];
}

const ROLE_HINT: Record<TeacherRole, DutyHint> = {
  [TeacherRole.HOMEROOM]: DutyHint.HOMEROOM,
  [TeacherRole.SUPPORTING_HOMEROOM]: DutyHint.SUPPORTING_HOMEROOM,
  [TeacherRole.SUBJECT_TEACHER]: DutyHint.SUBJECT,
};

// The same duties as dutiesOf, each with a line saying what it means.
export function dutyItemsOf(assignment: TeachingAssignment): DutyItem[] {
  const role = assignment.role === TeacherRole.SUBJECT_TEACHER ? [] : [{ label: TEACHER_ROLE_LABEL[assignment.role], hint: ROLE_HINT[assignment.role] }];
  const subject = assignment.subject ? [{ label: assignment.subject.name, hint: DutyHint.SUBJECT }] : [];
  const items = [...role, ...subject];
  return items.length > 0 ? items : [{ label: TEACHER_ROLE_LABEL[assignment.role], hint: ROLE_HINT[assignment.role] }];
}

// Keeps the server's order (class name) and merges duties of the same class.
export function groupAssignmentsByClass(assignments: TeachingAssignment[]): ClassDuties[] {
  const byClass = new Map<string, ClassDuties>();
  for (const assignment of assignments) {
    const entry = byClass.get(assignment.class.id) ?? { class: assignment.class, duties: [], items: [] };
    for (const duty of dutiesOf(assignment)) if (!entry.duties.includes(duty)) entry.duties.push(duty);
    for (const item of dutyItemsOf(assignment)) if (!entry.items.some((known) => known.label === item.label)) entry.items.push(item);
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
  studentCount: null,
  homeroom: [],
  duties: entry.duties,
  dutyItems: entry.items,
});

export const toClassTableRow = (klass: SchoolClass, academicYear: string | null): ClassTableRow => ({
  id: klass.id,
  name: klass.name,
  academicYearId: klass.academic_year_id,
  academicYear,
  grade: klass.grade.name,
  additionalGrades: klass.additional_grades.map((grade) => grade.name),
  unit: klass.unit?.name ?? null,
  studentCount: klass.student_count,
  homeroom: klass.homeroom.map((teacher) => teacher.name),
  duties: [],
  dutyItems: [],
});

export const classSearchTexts = (row: ClassTableRow) => [
  row.name,
  row.academicYear ?? "",
  row.grade,
  row.unit ?? "",
  ...row.additionalGrades,
  ...row.homeroom,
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
    case ClassColumn.STUDENTS:
      return row.studentCount === null ? "" : String(row.studentCount).padStart(6, "0");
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
  Permission.MTSS_MANAGE,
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
