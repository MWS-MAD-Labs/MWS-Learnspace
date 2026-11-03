import type { Gender, Student } from "../generated/prisma/client";
import type { StudentSyncSummary } from "../model/academic-sync-model";
import type { CentralStudent } from "../validation/central-student-validation";

type IdMap = Map<string, string>;

// What a synced student row should hold, with Central ids resolved to Learnspace ids.
export type StudentRow = {
  central_id: string;
  central_person_id: string;
  nis: string | null;
  full_name: string;
  nick_name: string;
  email: string;
  gender: Gender;
  class_id: string | null;
  grade_id: string | null;
};

export function toStudentRow(student: CentralStudent, classIds: IdMap, gradeIds: IdMap): StudentRow {
  return {
    central_id: student.id,
    central_person_id: student.person_id,
    nis: student.nis,
    full_name: student.full_name,
    nick_name: student.nick_name,
    email: student.email,
    gender: student.gender,
    class_id: student.current_class_id === null ? null : (classIds.get(student.current_class_id) ?? null),
    grade_id: gradeIds.get(student.current_grade_id) ?? null,
  };
}

const sameStudent = (local: Student, row: StudentRow) =>
  local.is_active &&
  local.central_person_id === row.central_person_id &&
  local.nis === row.nis &&
  local.full_name === row.full_name &&
  local.nick_name === row.nick_name &&
  local.email === row.email &&
  local.gender === row.gender &&
  local.class_id === row.class_id &&
  local.grade_id === row.grade_id;

// Counts what a student sync would change, without touching the database.
export function planStudentSync(existing: Student[], rows: StudentRow[], activeElsewhere: number): StudentSyncSummary {
  const summary: StudentSyncSummary = {
    students_created: 0,
    students_updated: 0,
    students_deactivated: activeElsewhere,
    students_without_class: rows.filter((row) => row.class_id === null).length,
  };
  const byCentralId = new Map(existing.map((student) => [student.central_id, student]));
  for (const row of rows) {
    const local = byCentralId.get(row.central_id);
    if (!local) summary.students_created += 1;
    else if (!sameStudent(local, row)) summary.students_updated += 1;
  }
  return summary;
}

export const hasStudentChanges = (summary: StudentSyncSummary) =>
  summary.students_created + summary.students_updated + summary.students_deactivated > 0;
