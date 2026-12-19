import type { ReportPillar, TeacherRole, WorkforceMemberType } from "../generated/prisma/client";
import type { CentralAssignment, CentralClass } from "../validation/central-class-validation";
import { unique } from "../validation/central-academic-validation";
import { AcademicSyncValidationError } from "./central-sync-fetch";

// hasUnit is false for a grade seen only as an additional grade, whose unit Central does not send.
export type IncomingGrade = { name: string; hasUnit: boolean; unitCentralId: string | null };

export type IncomingAssignment = {
  classCentralId: string;
  role: TeacherRole;
  // The subject as Central sends it: its id, or its name key from a Central that sends no id. Null for no subject.
  subjectToken: string | null;
  memberType: WorkforceMemberType;
  memberCentralId: string;
  memberPersonId: string;
  memberEmail: string;
  memberName: string;
  memberJobPosition: string | null;
};

// `pillar` is undefined when Central does not send it (an older Central), and null when Central has not placed the subject.
export type IncomingSubject = { centralId: string | null; name: string; pillar?: ReportPillar | null; homeroomHeld?: boolean; isReligionSubject?: boolean; religionCoverageMode?: "ALL" | "SELECTED"; religionCodes?: string[] };

// Everything one class sync writes, keyed by Central id or natural key.
export type ClassCatalog = {
  units: Map<string, string>;
  grades: Map<string, IncomingGrade>;
  classes: CentralClass[];
  subjects: Map<string, IncomingSubject>;
  assignments: Map<string, IncomingAssignment>;
};

const collapseSpaces = (value: string) => value.replace(/\s+/g, " ").trim();

export const subjectKey = (name: string) => collapseSpaces(name).toLowerCase();

export const subjectToken = (item: { subject: string | null; subject_id: string | null }): string | null =>
  item.subject_id ? `c:${item.subject_id}` : item.subject === null ? null : `n:${subjectKey(item.subject)}`;

// Which subject an assignment is for, by the row it lands on, so renaming a subject does not make its assignments new ones.
export const subjectIdentity = (subjectId: string | null) => (subjectId === null ? null : `s:${subjectId}`);

// Who the member is (person, email, name) is not part of the key, so those changes update the row.
export const assignmentKey = (assignment: Omit<IncomingAssignment, "memberPersonId" | "memberEmail" | "memberName" | "memberJobPosition" | "subjectToken"> & { subjectIdentity: string | null }) =>
  JSON.stringify([
    assignment.classCentralId,
    assignment.role,
    assignment.subjectIdentity,
    assignment.memberType,
    assignment.memberCentralId,
  ]);

function addUnit(units: Map<string, string>, id: string, name: string) {
  const current = units.get(id);
  if (current !== undefined && current !== name) throw new AcademicSyncValidationError(`Unit ${id} has two names`);
  units.set(id, name);
}

// unitCentralId undefined means the unit is unknown (additional grade).
function addGrade(grades: Map<string, IncomingGrade>, id: string, name: string, unitCentralId?: string | null) {
  const current = grades.get(id);
  if (current && current.name !== name) throw new AcademicSyncValidationError(`Grade ${id} has two names`);
  if (unitCentralId === undefined) {
    if (!current) grades.set(id, { name, hasUnit: false, unitCentralId: null });
    return;
  }
  if (current?.hasUnit && current.unitCentralId !== unitCentralId) {
    throw new AcademicSyncValidationError(`Grade ${id} belongs to two units`);
  }
  grades.set(id, { name, hasUnit: true, unitCentralId });
}

export function buildClassCatalog(classes: CentralClass[], assignments: CentralAssignment[]): ClassCatalog {
  if (!unique(classes.map((item) => item.class_id))) throw new AcademicSyncValidationError("Duplicate class id");

  const catalog: ClassCatalog = { units: new Map(), grades: new Map(), classes, subjects: new Map(), assignments: new Map() };

  for (const item of classes) {
    if (item.unit_id !== null && item.unit_name !== null) addUnit(catalog.units, item.unit_id, item.unit_name);
    addGrade(catalog.grades, item.grade_id, item.grade_name, item.unit_id);
    item.additional_grade_ids.forEach((id, index) => addGrade(catalog.grades, id, item.additional_grade_names[index]!));
  }

  const classIds = new Set(classes.map((item) => item.class_id));
  const seen = new Set<string>();
  for (const item of assignments) {
    if (!classIds.has(item.class_id)) {
      throw new AcademicSyncValidationError(`Assignment refers to unknown class ${item.class_id}`);
    }
    // Central refuses two active assignments with the same class, role, subject and
    // member, so a repeat means a row moved between pages and another may be missing.
    const raw = JSON.stringify([item.class_id, item.role, item.subject_id ?? item.subject, item.workforce_member.type, item.workforce_member.id]);
    if (seen.has(raw)) throw new AcademicSyncValidationError("Central class-teacher-assignments changed during sync");
    seen.add(raw);

    const token = subjectToken(item);
    const subjectName = item.subject_name ?? item.subject;
    if (token !== null && !catalog.subjects.has(token)) {
      if (subjectName === null) throw new AcademicSyncValidationError(`Subject ${item.subject_id} has no name`);
      catalog.subjects.set(token, { centralId: item.subject_id, name: collapseSpaces(subjectName), pillar: item.subject_pillar, homeroomHeld: item.subject_homeroom_held, isReligionSubject: item.subject_is_religion, religionCoverageMode: item.subject_religion_coverage_mode, religionCodes: item.subject_religion_codes });
    }

    const incoming: IncomingAssignment = {
      classCentralId: item.class_id,
      role: item.role,
      subjectToken: token,
      memberType: item.workforce_member.type,
      memberCentralId: item.workforce_member.id,
      memberPersonId: item.workforce_member.person_id,
      memberEmail: item.workforce_member.email,
      memberName: item.workforce_member.full_name,
      memberJobPosition: item.workforce_member.job_position,
    };
    // Keyed by the subject as sent for now; rekeyed by the row it lands on once the subjects are matched.
    catalog.assignments.set(assignmentKey({ ...incoming, subjectIdentity: token }), incoming);
  }

  return catalog;
}
