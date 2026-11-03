import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { Gender } from "../generated/prisma/client";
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

export type CentralStudent = z.infer<typeof centralStudentSchema>;
