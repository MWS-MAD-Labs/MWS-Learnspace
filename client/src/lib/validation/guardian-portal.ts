import { z } from "zod";
import { GuardianAccessMode, PortalPeriodState } from "#lib/constants/guardian-portal.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-guardian-auth.md.
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const guardianPortalSchema = z.object({
  is_open: z.boolean(),
  access_mode: z.enum(GuardianAccessMode),
  report_days: z.number().int().min(LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MIN).max(LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MAX).nullable(),
  session_hours: z.number().int().min(LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MIN).max(LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MAX),
  updated_at: z.string(),
  updated_by: z.string().max(LIMITS.EMAIL_MAX).nullable(),
});
export const guardianPortalResponseSchema = z.object({ data: guardianPortalSchema });

export const portalPeriodSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(LIMITS.GUARDIAN_PERIOD_NAME_MAX),
  opens_on: date,
  closes_on: date,
  fill_deadline: date,
  covers_from: date.nullable(),
  covers_to: date.nullable(),
  state: z.enum(PortalPeriodState),
});
export const portalPeriodResponseSchema = z.object({ data: portalPeriodSchema });
export const portalPeriodsResponseSchema = z.object({ data: z.array(portalPeriodSchema).max(LIMITS.GUARDIAN_PERIODS_MAX) });
export const portalPeriodRemovedResponseSchema = z.object({ data: z.object({ id: z.uuid() }) });

export type GuardianPortal = z.infer<typeof guardianPortalSchema>;
export type PortalPeriod = z.infer<typeof portalPeriodSchema>;
export type GuardianPortalBody = Pick<GuardianPortal, "is_open" | "access_mode" | "report_days" | "session_hours">;
export type PortalPeriodBody = Omit<PortalPeriod, "id" | "state">;
