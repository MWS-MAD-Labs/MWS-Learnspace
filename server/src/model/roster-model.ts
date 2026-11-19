import type { Gender, TeacherRole } from "../generated/prisma/client";

export type RosterPaging = { page: number; size: number; total: number; total_pages: number };

export const rosterPagingOf = (page: number, size: number, total: number): RosterPaging => ({
  page,
  size,
  total,
  total_pages: Math.max(1, Math.ceil(total / size)),
});

type NamedRef = { id: string; name: string };

export type RosterStudentRow = {
  id: string;
  nis: string | null;
  full_name: string;
  class: NamedRef | null;
  grade: NamedRef | null;
  gender: Gender;
  // The status Central gives the student.
  is_active: boolean;
  // is_you marks the person who asked, so a screen can say "You" for them.
  se_teachers: { person_id: string; name: string; is_you: boolean }[];
  // When the oldest open MTSS case of the student was opened. Null without one, and always null for someone who may not read MTSS.
  open_since: string | null;
};

export type ClassTeacherResponse = { person_id: string; name: string; role: TeacherRole; subject: string | null };
