import type { Prisma } from "../generated/prisma/client";
import type { ClassSyncSummary } from "../model/academic-sync-model";
import { rekeyAssignments, subjectChanged, type SubjectMatches } from "./class-sync-subjects";
import type { CentralClass } from "../validation/central-class-validation";
import { assignmentKey, subjectIdentity, type ClassCatalog, type IncomingAssignment, type IncomingGrade } from "./class-sync-catalog";

export const EXISTING_GRADE_INCLUDE = { unit: { select: { central_id: true } } } as const;

export const EXISTING_CLASS_INCLUDE = {
  grade: { select: { central_id: true } },
  academic_year: { select: { central_id: true } },
  additional_grades: { select: { grade: { select: { central_id: true } } } },
} as const;

export const EXISTING_ASSIGNMENT_INCLUDE = {
  class: { select: { central_id: true } },
  subject: { select: { name_key: true } },
} as const;

type ExistingUnit = { central_id: string; name: string };
type ExistingGrade = Prisma.GradeGetPayload<{ include: typeof EXISTING_GRADE_INCLUDE }>;
type ExistingClass = Prisma.ClassGetPayload<{ include: typeof EXISTING_CLASS_INCLUDE }>;
export type ExistingAssignment = Prisma.TeachingAssignmentGetPayload<{ include: typeof EXISTING_ASSIGNMENT_INCLUDE }>;

// What the database holds for the rows a sync touches.
export type ExistingClassState = {
  units: ExistingUnit[];
  grades: ExistingGrade[];
  classes: ExistingClass[];
  activeClassesElsewhere: number;
  subjectMatches: SubjectMatches;
  assignments: ExistingAssignment[];
};

export const existingAssignmentKey = (row: ExistingAssignment) =>
  assignmentKey({
    classCentralId: row.class.central_id,
    role: row.role,
    subjectIdentity: subjectIdentity(row.subject_id),
    memberType: row.member_type,
    memberCentralId: row.member_central_id,
  });

export const sameMember = (local: ExistingAssignment, incoming: IncomingAssignment) =>
  local.member_person_id === incoming.memberPersonId &&
  local.member_email === incoming.memberEmail &&
  local.member_name === incoming.memberName &&
  local.member_job_position === incoming.memberJobPosition;

const sameGrade = (local: ExistingGrade, incoming: IncomingGrade) =>
  local.name === incoming.name && (!incoming.hasUnit || (local.unit?.central_id ?? null) === incoming.unitCentralId);

const sameIds = (left: string[], right: string[]) =>
  left.length === right.length && [...left].sort().join() === [...right].sort().join();

const sameClass = (local: ExistingClass, incoming: CentralClass) =>
  local.is_active &&
  local.name === incoming.class_name &&
  local.grade.central_id === incoming.grade_id &&
  local.academic_year.central_id === incoming.academic_year_id &&
  sameIds(
    local.additional_grades.map((entry) => entry.grade.central_id),
    incoming.additional_grade_ids,
  );

// Counts what a class sync would change, without touching the database.
export function planClassSync(existing: ExistingClassState, catalog: ClassCatalog): ClassSyncSummary {
  const summary: ClassSyncSummary = {
    units_created: 0,
    units_updated: 0,
    grades_created: 0,
    grades_updated: 0,
    classes_created: 0,
    classes_updated: 0,
    classes_deactivated: existing.activeClassesElsewhere,
    subjects_created: 0,
    subjects_updated: 0,
    assignments_created: 0,
    assignments_updated: 0,
    assignments_deleted: 0,
  };

  const units = new Map(existing.units.map((unit) => [unit.central_id, unit]));
  for (const [id, name] of catalog.units) {
    const local = units.get(id);
    if (!local) summary.units_created += 1;
    else if (local.name !== name) summary.units_updated += 1;
  }

  const grades = new Map(existing.grades.map((grade) => [grade.central_id, grade]));
  for (const [id, grade] of catalog.grades) {
    const local = grades.get(id);
    if (!local) summary.grades_created += 1;
    else if (!sameGrade(local, grade)) summary.grades_updated += 1;
  }

  const classes = new Map(existing.classes.map((item) => [item.central_id, item]));
  for (const item of catalog.classes) {
    const local = classes.get(item.class_id);
    if (!local) summary.classes_created += 1;
    else if (!sameClass(local, item)) summary.classes_updated += 1;
  }

  for (const [token, item] of catalog.subjects) {
    const match = existing.subjectMatches.get(token) ?? null;
    if (!match) summary.subjects_created += 1;
    else if (subjectChanged(match, item)) summary.subjects_updated += 1;
  }

  const incomingByKey = rekeyAssignments(catalog, existing.subjectMatches, (assignment, identity) => assignmentKey({ ...assignment, subjectIdentity: identity }));
  const existingKeys = new Set<string>();
  for (const row of existing.assignments) {
    const key = existingAssignmentKey(row);
    existingKeys.add(key);
    const incoming = incomingByKey.get(key);
    if (!incoming) summary.assignments_deleted += 1;
    else if (!sameMember(row, incoming)) summary.assignments_updated += 1;
  }
  summary.assignments_created = [...incomingByKey.keys()].filter((key) => !existingKeys.has(key)).length;

  return summary;
}
