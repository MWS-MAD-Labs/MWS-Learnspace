import { z } from "zod";
import { Gender, TeacherRole } from "#lib/constants/academic.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-mtss.md (the student list and the teachers of a class). Read, not written.
const person = z.object({ person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), name: z.string().max(LIMITS.MEMBER_NAME_MAX) });
const paging = z.object({ page: z.number().int().min(1), size: z.number().int().min(1).max(100), total: z.number().int().min(0), total_pages: z.number().int().min(1) });
const named = (max: number) => z.object({ id: z.uuid(), name: z.string().max(max) });

export const rosterStudentSchema = z.object({
  id: z.uuid(),
  nis: z.string().max(LIMITS.NIS_MAX).nullable(),
  full_name: z.string().max(LIMITS.STUDENT_NAME_MAX),
  class: named(LIMITS.CLASS_NAME_MAX).nullable(),
  grade: named(LIMITS.GRADE_NAME_MAX).nullable(),
  gender: z.enum(Gender),
  is_active: z.boolean(),
  se_teachers: z.array(person.extend({ is_you: z.boolean() })).max(LIMITS.ROSTER_LIST_MAX),
  open_since: z.string().nullable(),
});

export const rosterResponseSchema = z.object({ data: z.object({ items: z.array(rosterStudentSchema), paging }) });

export const classTeacherSchema = person.extend({ role: z.enum(TeacherRole), subject: z.string().max(LIMITS.SUBJECT_NAME_MAX).nullable() });

export const classTeachersResponseSchema = z.object({ data: z.array(classTeacherSchema).max(LIMITS.ROSTER_LIST_MAX) });

export type RosterStudent = z.infer<typeof rosterStudentSchema>;
export type RosterList = z.infer<typeof rosterResponseSchema>["data"];
export type ClassTeacher = z.infer<typeof classTeacherSchema>;
