import { z } from "zod";
import { TeacherRole } from "#lib/constants/academic.ts";
import { LIMITS } from "#lib/constants/limits.ts";

const ref = z.object({ id: z.uuid(), name: z.string().min(1).max(LIMITS.CLASS_NAME_MAX) });
const paging = z.object({ page: z.number().int().min(1), size: z.number().int().min(1).max(LIMITS.DIRECTORY_PAGE_SIZE_MAX), total: z.number().int().min(0), total_pages: z.number().int().min(1) });

export const directoryStudentSchema = z.object({
  id: z.uuid(),
  full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX),
  nick_name: z.string().min(1).max(LIMITS.STUDENT_NICK_NAME_MAX),
  nis: z.string().max(LIMITS.NIS_MAX).nullable(),
  grade: ref.nullable(),
  class: ref.nullable(),
  unit: ref.nullable(),
});

export const directoryTeacherSchema = z.object({
  person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX),
  name: z.string().min(1).max(LIMITS.MEMBER_NAME_MAX),
  email: z.string().email().max(LIMITS.EMAIL_MAX),
  units: z.array(ref),
  assignments: z.array(z.object({ class_name: z.string().min(1).max(LIMITS.CLASS_NAME_MAX), role: z.enum(TeacherRole), subject: z.string().max(LIMITS.SUBJECT_NAME_MAX).nullable() })),
  supported_students: z.number().int().min(0),
  waiting: z.number().int().min(0),
  in_progress: z.number().int().min(0),
  overdue: z.number().int().min(0),
  completed: z.number().int().min(0),
});

export const directoryStudentListSchema = z.object({ items: z.array(directoryStudentSchema), paging });
export const directoryTeacherListSchema = z.object({ items: z.array(directoryTeacherSchema), paging });
export const directoryStudentResponseSchema = z.object({ data: directoryStudentListSchema });
export const directoryTeacherResponseSchema = z.object({ data: directoryTeacherListSchema });

export type DirectoryStudent = z.infer<typeof directoryStudentSchema>;
export type DirectoryTeacher = z.infer<typeof directoryTeacherSchema>;
export type DirectoryTeacherAssignment = DirectoryTeacher["assignments"][number];
export type DirectoryStudentList = z.infer<typeof directoryStudentListSchema>;
export type DirectoryTeacherList = z.infer<typeof directoryTeacherListSchema>;
