import { Gender, TeacherRole } from "#lib/constants/academic.ts";
import type { MtssClass, MtssClassDetail, MtssStudent } from "#lib/validation/mtss.ts";

export const CLASS_ID = "7c000000-0000-4000-8000-000000000001";
export const OTHER_CLASS_ID = "7c000000-0000-4000-8000-000000000002";
export const STUDENT_ID = "5d000000-0000-4000-8000-000000000001";

export const paging = (total: number, page = 1, size = 10) => ({ page, size, total, total_pages: Math.max(1, Math.ceil(total / size)) });

export const student = (over: Partial<MtssStudent> = {}): MtssStudent => ({
  id: STUDENT_ID,
  nis: "2401",
  full_name: "Ana Putri",
  class: { id: CLASS_ID, name: "Class 3A" },
  grade: { id: "6a000000-0000-4000-8000-000000000001", name: "Grade 3" },
  gender: Gender.FEMALE,
  is_active: true,
  se_teachers: [{ person_id: "p-se", name: "Sari Dewi", is_you: false }],
  open_since: null,
  ...over,
});

export const klass = (over: Partial<MtssClass> = {}): MtssClass => ({
  id: CLASS_ID,
  name: "Class 3A",
  grade: { id: "6a000000-0000-4000-8000-000000000001", name: "Grade 3" },
  student_count: 24,
  homeroom: [{ person_id: "p-home", name: "Budi Hartono" }],
  ...over,
});

export const classDetail = (over: Partial<MtssClassDetail> = {}): MtssClassDetail => ({
  id: CLASS_ID,
  name: "Class 3A",
  grade: { id: "6a000000-0000-4000-8000-000000000001", name: "Grade 3" },
  teachers: [
    { person_id: "p-home", name: "Budi Hartono", role: TeacherRole.HOMEROOM, subject: null },
    { person_id: "p-math", name: "Rina Wulan", role: TeacherRole.SUBJECT_TEACHER, subject: "Mathematics" },
  ],
  ...over,
});
