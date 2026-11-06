import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { Gender, SpecialNeedType } from "../generated/prisma/client";
import { centralId } from "./central-academic-validation";

// Central's student status; only active students are requested.
export enum CentralStudentStatus {
  ACTIVE = "ACTIVE",
}

// One item of Central's /students list. NISN and the rest are dropped.
export const centralStudentSchema = z.object({
  id: centralId(),
  person_id: centralId(),
  nis: z.string().trim().min(1).max(LIMITS.NIS_MAX).nullable(),
  full_name: z.string().trim().min(1).max(LIMITS.STUDENT_NAME_MAX),
  nick_name: z.string().trim().min(1).max(LIMITS.STUDENT_NICK_NAME_MAX),
  email: z
    .email()
    .max(LIMITS.EMAIL_MAX)
    .transform((email) => email.toLowerCase()),
  gender: z.enum(Gender),
  status: z.enum(CentralStudentStatus),
  current_grade_id: centralId(),
  current_class_id: centralId().nullable(),
  // When the current enrollment began. Absent from a Central that does not send it yet, which is not an error.
  enrollment_start_date: z.iso.datetime({ offset: true }).nullish(),
});

// Educational context only. Central keeps reports, dates and per-need descriptions private.
export const centralSpecialEducationSchema = z.object({
  id: centralId(),
  person_id: centralId(),
  nis: z.string().trim().min(1).max(LIMITS.NIS_MAX).nullable(),
  full_name: z.string().trim().min(1).max(LIMITS.STUDENT_NAME_MAX),
  nick_name: z.string().trim().min(1).max(LIMITS.STUDENT_NICK_NAME_MAX),
  email: z.email().max(LIMITS.EMAIL_MAX).transform((email) => email.toLowerCase()),
  current_grade_id: centralId(),
  current_grade: z.string().trim().min(1).max(LIMITS.GRADE_NAME_MAX),
  current_class_id: centralId(),
  current_class: z.string().trim().min(1).max(LIMITS.CLASS_NAME_MAX),
  need_types: z
    .array(z.enum(SpecialNeedType))
    .min(1)
    .max(Object.keys(SpecialNeedType).length)
    .refine((types) => new Set(types).size === types.length),
  learning_support_summary: z
    .string()
    .trim()
    .min(1)
    .max(LIMITS.LEARNING_SUPPORT_SUMMARY_MAX)
    .nullable(),
  accommodations: z
    .string()
    .trim()
    .min(1)
    .max(LIMITS.CLASSROOM_ACCOMMODATIONS_MAX)
    .nullable(),
  updated_at: z.iso.datetime(),
}).strict();

export type CentralSpecialEducation = z.infer<typeof centralSpecialEducationSchema>;

export type CentralStudent = z.infer<typeof centralStudentSchema>;
