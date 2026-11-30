import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { GuardianRelationship } from "../generated/prisma/client";
import { centralId } from "./central-academic-validation";

// One item of Central's /students/guardians list. The email is checked on its own so that one bad address
// skips a guardian, not the whole sync; a long name is cut to what Learnspace keeps.
export const centralGuardianSchema = z.object({
  id: centralId(),
  student_id: centralId(),
  full_name: z
    .string()
    .trim()
    .min(1)
    .transform((name) => name.slice(0, LIMITS.MEMBER_NAME_MAX)),
  email: z.string().trim(),
  type: z.enum(GuardianRelationship),
  is_primary: z.boolean(),
  // Left out by a Central that does not give it (an older one, or a token without the students scope).
  phone: z
    .string()
    .trim()
    .nullish()
    .transform((value) => (value ? value.slice(0, LIMITS.STUDENT_PHONE_MAX) : null)),
});

export type CentralGuardian = z.infer<typeof centralGuardianSchema>;

const usableEmail = z.email().max(LIMITS.EMAIL_MAX);

// The address a guardian types to sign in, lowercase, or null when Central's is not an address.
export function guardianEmail(value: string): string | null {
  const parsed = usableEmail.safeParse(value.toLowerCase());
  return parsed.success ? parsed.data : null;
}
