import { z } from "zod";
import { PortalDay } from "#lib/constants/guardian-portal.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { TIME_PATTERN } from "./school-hour.ts";

// Shape from docs/server/api-guardian-auth.md.
export const guardianPortalSchema = z.object({
  is_open: z.boolean(),
  open_time: z.string().regex(TIME_PATTERN),
  close_time: z.string().regex(TIME_PATTERN),
  days: z.array(z.enum(PortalDay)).min(1).max(Object.values(PortalDay).length),
  report_days: z.number().int().min(LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MIN).max(LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MAX).nullable(),
  session_hours: z.number().int().min(LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MIN).max(LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MAX),
  updated_at: z.string(),
  updated_by: z.string().max(LIMITS.EMAIL_MAX).nullable(),
});

export const guardianPortalResponseSchema = z.object({ data: guardianPortalSchema });

export type GuardianPortal = z.infer<typeof guardianPortalSchema>;

export type GuardianPortalBody = Omit<GuardianPortal, "updated_at" | "updated_by">;
