import { z } from "zod";
import { Gender, TeacherRole } from "#lib/constants/academic.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-mtss.md (the roster). Read, not written.
const person = z.object({ person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), name: z.string().max(LIMITS.MEMBER_NAME_MAX) });
const paging = z.object({ page: z.number().int().min(1), size: z.number().int().min(1).max(100), total: z.number().int().min(0), total_pages: z.number().int().min(1) });
const named = (max: number) => z.object({ id: z.uuid(), name: z.string().max(max) });

export const mtssStudentSchema = z.object({
  id: z.uuid(),
  nis: z.string().max(LIMITS.NIS_MAX).nullable(),
  full_name: z.string().max(LIMITS.STUDENT_NAME_MAX),
  class: named(LIMITS.CLASS_NAME_MAX).nullable(),
  grade: named(LIMITS.GRADE_NAME_MAX).nullable(),
  gender: z.enum(Gender),
  is_active: z.boolean(),
  se_teachers: z.array(person.extend({ is_you: z.boolean() })).max(LIMITS.MTSS_LIST_MAX),
  open_since: z.string().nullable(),
});

export const mtssStudentListResponseSchema = z.object({ data: z.object({ items: z.array(mtssStudentSchema), paging }) });

export const mtssClassSchema = z.object({
  id: z.uuid(),
  name: z.string().max(LIMITS.CLASS_NAME_MAX),
  grade: named(LIMITS.GRADE_NAME_MAX),
  student_count: z.number().int().min(0),
  homeroom: z.array(person).max(LIMITS.MTSS_LIST_MAX),
});

export const mtssClassListResponseSchema = z.object({ data: z.object({ items: z.array(mtssClassSchema), paging }) });

export const mtssClassDetailSchema = z.object({
  id: z.uuid(),
  name: z.string().max(LIMITS.CLASS_NAME_MAX),
  grade: named(LIMITS.GRADE_NAME_MAX),
  teachers: z.array(person.extend({ role: z.enum(TeacherRole), subject: z.string().max(LIMITS.SUBJECT_NAME_MAX).nullable() })).max(LIMITS.MTSS_LIST_MAX),
});

export const mtssClassDetailResponseSchema = z.object({ data: mtssClassDetailSchema });

export type MtssStudent = z.infer<typeof mtssStudentSchema>;
export type MtssStudentList = z.infer<typeof mtssStudentListResponseSchema>["data"];
export type MtssClass = z.infer<typeof mtssClassSchema>;
export type MtssClassList = z.infer<typeof mtssClassListResponseSchema>["data"];
export type MtssClassDetail = z.infer<typeof mtssClassDetailSchema>;
