import type { Prisma, TeacherRole } from "../generated/prisma/client";

export const CLASS_INCLUDE = {
  grade: { include: { unit: true } },
  additional_grades: { include: { grade: true } },
} as const;

export const ASSIGNMENT_INCLUDE = {
  class: { include: { grade: { include: { unit: true } } } },
  subject: true,
} as const;

type ClassRow = Prisma.ClassGetPayload<{ include: typeof CLASS_INCLUDE }>;
type AssignmentRow = Prisma.TeachingAssignmentGetPayload<{ include: typeof ASSIGNMENT_INCLUDE }>;

export type NamedRef = { id: string; name: string };

export type ClassResponse = {
  id: string;
  name: string;
  academic_year_id: string;
  unit: NamedRef | null;
  grade: NamedRef;
  additional_grades: NamedRef[];
};

// A class of the list with how many active students it has and its homeroom teachers.
export type ClassListItem = ClassResponse & { student_count: number; homeroom: { person_id: string; name: string }[] };

export type SubjectResponse = NamedRef;

export type TeachingAssignmentResponse = {
  role: TeacherRole;
  subject: NamedRef | null;
  class: { id: string; name: string; unit: NamedRef | null; grade: NamedRef };
};

const toRef = (row: { id: string; name: string }): NamedRef => ({ id: row.id, name: row.name });

export const byName = (left: { name: string }, right: { name: string }) => left.name.localeCompare(right.name);

export function toClassResponse(row: ClassRow): ClassResponse {
  return {
    id: row.id,
    name: row.name,
    academic_year_id: row.academic_year_id,
    unit: row.grade.unit ? toRef(row.grade.unit) : null,
    grade: toRef(row.grade),
    additional_grades: row.additional_grades.map((entry) => toRef(entry.grade)).sort(byName),
  };
}

export function toTeachingAssignmentResponse(row: AssignmentRow): TeachingAssignmentResponse {
  return {
    role: row.role,
    subject: row.subject ? toRef(row.subject) : null,
    class: {
      id: row.class.id,
      name: row.class.name,
      unit: row.class.grade.unit ? toRef(row.class.grade.unit) : null,
      grade: toRef(row.class.grade),
    },
  };
}
