import { Gender, TeacherRole } from "#lib/constants/academic.ts";
import type { ClassTeacher, RosterStudent } from "#lib/validation/roster.ts";

export const STUDENT_ID = "5d000000-0000-4000-8000-000000000001";

export const paging = (total: number, page = 1, size = 10) => ({ page, size, total, total_pages: Math.max(1, Math.ceil(total / size)) });

export const rosterStudent = (over: Partial<RosterStudent> = {}): RosterStudent => ({
  id: STUDENT_ID,
  nis: "2401",
  full_name: "Ana Putri",
  class: { id: "7c000000-0000-4000-8000-000000000001", name: "Class 3A" },
  grade: { id: "6a000000-0000-4000-8000-000000000001", name: "Grade 3" },
  gender: Gender.FEMALE,
  is_active: true,
  se_teachers: [{ person_id: "p-se", name: "Sari Dewi", is_you: false }],
  open_since: null,
  ...over,
});

export const classTeacher = (over: Partial<ClassTeacher> = {}): ClassTeacher => ({
  person_id: "p-home",
  name: "Budi Hartono",
  role: TeacherRole.HOMEROOM,
  subject: null,
  ...over,
});
