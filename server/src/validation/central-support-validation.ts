import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { SupportRole, WorkforceMemberType } from "../generated/prisma/client";
import { centralId } from "./central-academic-validation";

// One item of Central's /student-support-assignments list.
export const centralSupportSchema = z.object({
  student_id: centralId(),
  role: z.enum(SupportRole),
  workforce_member: z.object({
    type: z.enum(WorkforceMemberType),
    id: centralId(),
    person_id: centralId(),
    email: z
      .email()
      .max(LIMITS.EMAIL_MAX)
      .transform((email) => email.toLowerCase()),
    full_name: z.string().trim().min(1).max(LIMITS.MEMBER_NAME_MAX),
  }),
});

export type CentralSupport = z.infer<typeof centralSupportSchema>;
