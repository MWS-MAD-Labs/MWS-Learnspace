import { z } from "zod";
import { AuthErrorMessage, SsoRestoreFlag } from "../constants/auth";
import { LIMITS } from "../constants/limits";
import { env } from "../lib/env";

const PERMISSION_KEY_PATTERN = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;

// Relative paths and absolute URLs on the app origin only, so the
// redirect can never send someone to another site.
export function resolveReturnTo(value: string): string | null {
  if (value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")) {
    return `${env.APP_BASE_URL}${value}`;
  }
  try {
    const url = new URL(value);
    return url.origin === new URL(env.APP_BASE_URL).origin ? url.toString() : null;
  } catch {
    return null;
  }
}

export class AuthValidation {
  static readonly SSO_QUERY = z
    .object({
      returnTo: z
        .string()
        .max(LIMITS.RETURN_TO_MAX, AuthErrorMessage.RETURN_TO_TOO_LONG)
        .refine((value) => resolveReturnTo(value) !== null, AuthErrorMessage.INVALID_RETURN_TO)
        .optional(),
      restored: z.enum(SsoRestoreFlag).optional(),
    })
    .strict();

  // Central response: extra fields are dropped, the ones used are checked.
  static readonly ENTITLEMENT = z.object({
    person_id: z.string().min(1),
    application_id: z.string().min(1),
    organization_id: z.string().min(1),
    role: z.string().trim().min(1).max(LIMITS.ROLE_MAX),
    permissions: z
      .array(z.string().max(LIMITS.PERMISSION_KEY_MAX).regex(PERMISSION_KEY_PATTERN))
      .max(LIMITS.PERMISSIONS_MAX)
      .refine((keys) => new Set(keys).size === keys.length, "Duplicate permission"),
    version: z.number().int().nonnegative(),
    is_active: z.boolean(),
  });
}

export type SsoQuery = z.infer<typeof AuthValidation.SSO_QUERY>;
export type EntitlementData = z.infer<typeof AuthValidation.ENTITLEMENT>;
