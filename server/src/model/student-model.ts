import type { Gender, Prisma } from "../generated/prisma/client";

export const ROSTER_INCLUDE = {
  grade: { select: { id: true, name: true } },
  supports: { select: { member_name: true } },
} as const;

export const SUPPORTED_STUDENT_INCLUDE = {
  grade: { select: { id: true, name: true } },
  class: { select: { id: true, name: true, is_active: true } },
} as const;

type RosterRow = Prisma.StudentGetPayload<{ include: typeof ROSTER_INCLUDE }>;
type SupportedRow = Prisma.StudentGetPayload<{ include: typeof SUPPORTED_STUDENT_INCLUDE }>;

type NamedRef = { id: string; name: string };

type StudentBase = {
  id: string;
  nis: string | null;
  full_name: string;
  nick_name: string;
  email: string;
  gender: Gender;
  grade: NamedRef | null;
};

export type StudentResponse = StudentBase & { support_teachers: { name: string }[] };

export type SupportedStudentResponse = StudentBase & { class: NamedRef | null };

const toBase = (student: RosterRow | SupportedRow): StudentBase => ({
  id: student.id,
  nis: student.nis,
  full_name: student.full_name,
  nick_name: student.nick_name,
  email: student.email,
  gender: student.gender,
  grade: student.grade,
});

export function toStudentResponse(student: RosterRow): StudentResponse {
  const names = [...new Set(student.supports.map((support) => support.member_name))].sort((a, b) => a.localeCompare(b));
  return { ...toBase(student), support_teachers: names.map((name) => ({ name })) };
}

// A class that is no longer active is shown as no class.
export function toSupportedStudentResponse(student: SupportedRow): SupportedStudentResponse {
  const klass = student.class?.is_active ? { id: student.class.id, name: student.class.name } : null;
  return { ...toBase(student), class: klass };
}
