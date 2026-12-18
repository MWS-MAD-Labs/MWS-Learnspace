import type { Gender, Religion, SpecialNeedType, Student } from "../generated/prisma/client";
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
  // Left out when Central's Special Education roster could not be read, so the stored values stay.
  special_needs?: boolean;
  special_need_types?: SpecialNeedType[];
  learning_support_summary?: string | null;
  classroom_accommodations?: string | null;
  // Present only when Central sent them, so an older Central leaves the stored ones.
  birth_date?: Date | null;
  address?: string | null;
  phone?: string | null;
  iep_principal_name?: string | null;
  iep_se_head_name?: string | null;
  // Left out when Central's religion list could not be read (no scope, or an older Central), so the stored values stay.
  religion?: Religion | null;
  religion_other?: string | null;
};

export type SpecialEducationContext = {
  needTypes: SpecialNeedType[];
  learningSupportSummary: string | null;
  classroomAccommodations: string | null;
  profile?: { birthDate: Date; address: string | null; phone: string | null; principalName: string | null; seHeadName: string | null };
};

export type SpecialEducationMap = Map<string, SpecialEducationContext>;

// The religion of each student by Central id; a student Central does not list has none.
export type ReligionMap = Map<string, { religion: Religion; religionOther: string | null }>;

export function toStudentRow(student: CentralStudent, classIds: IdMap, gradeIds: IdMap, specialEducation?: SpecialEducationMap, religions?: ReligionMap): StudentRow {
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
    ...(specialEducation
      ? (() => {
          const context = specialEducation.get(student.id);
          return {
            special_needs: Boolean(context),
            special_need_types: context?.needTypes ?? [],
            learning_support_summary: context?.learningSupportSummary ?? null,
            classroom_accommodations: context?.classroomAccommodations ?? null,
            ...(context?.profile
              ? {
                  birth_date: context.profile.birthDate,
                  address: context.profile.address,
                  phone: context.profile.phone,
                  iep_principal_name: context.profile.principalName,
                  iep_se_head_name: context.profile.seHeadName,
                }
              : {}),
          };
        })()
      : {}),
    ...(religions ? { religion: religions.get(student.id)?.religion ?? null, religion_other: religions.get(student.id)?.religionOther ?? null } : {}),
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
  local.grade_id === row.grade_id &&
  (row.special_needs === undefined || (
    local.special_needs === row.special_needs &&
    JSON.stringify(local.special_need_types) === JSON.stringify(row.special_need_types) &&
    local.learning_support_summary === row.learning_support_summary &&
    local.classroom_accommodations === row.classroom_accommodations &&
    (row.birth_date === undefined ||
      (local.birth_date?.getTime() === row.birth_date?.getTime() &&
        local.address === row.address &&
        local.phone === row.phone &&
        local.iep_principal_name === row.iep_principal_name &&
        local.iep_se_head_name === row.iep_se_head_name))
  )) &&
  (row.religion === undefined || (local.religion === row.religion && local.religion_other === row.religion_other));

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
