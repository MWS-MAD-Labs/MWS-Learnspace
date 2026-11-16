import type { TeacherRole } from "../generated/prisma/client";

export type DirectoryPaging = { page: number; size: number; total: number; total_pages: number };

export type DirectoryStudentItem = {
  id: string;
  full_name: string;
  nick_name: string;
  nis: string | null;
  grade: { id: string; name: string } | null;
  class: { id: string; name: string } | null;
  unit: { id: string; name: string } | null;
};

export type DirectoryTeacherAssignment = {
  class_name: string;
  role: TeacherRole;
  subject: string | null;
};

export type DirectoryTeacherItem = {
  person_id: string;
  name: string;
  email: string;
  units: { id: string; name: string }[];
  assignments: DirectoryTeacherAssignment[];
  supported_students: number;
  waiting: number;
  in_progress: number;
  overdue: number;
  completed: number;
};

export type DirectoryStudentList = { items: DirectoryStudentItem[]; paging: DirectoryPaging };
export type DirectoryTeacherList = { items: DirectoryTeacherItem[]; paging: DirectoryPaging };
