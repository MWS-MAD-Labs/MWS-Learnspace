import { z } from "zod";
import { GuardianPortalMessage } from "../constants/guardian-auth";
import { LIMITS } from "../constants/limits";
import { PortalDay } from "../generated/prisma/client";
import { toMinutes } from "./school-hour-validation";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const time = () => z.string().regex(TIME_PATTERN, GuardianPortalMessage.INVALID_TIME);

const body = z
  .object({
    is_open: z.boolean(),
    open_time: time(),
    close_time: time(),
    days: z.array(z.enum(PortalDay, { error: GuardianPortalMessage.INVALID_DAY })).min(1, GuardianPortalMessage.DAYS_REQUIRED).max(Object.values(PortalDay).length),
    report_days: z.number().int().min(LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MIN).max(LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MAX).nullable(),
    session_hours: z.number().int().min(LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MIN).max(LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MAX),
  })
  .strict()
  .refine((entry) => toMinutes(entry.open_time) < toMinutes(entry.close_time), { error: GuardianPortalMessage.TIME_ORDER, path: ["close_time"] })
  .refine((entry) => new Set(entry.days).size === entry.days.length, GuardianPortalMessage.DUPLICATE_DAY);

export class GuardianPortalValidation {
  static readonly BODY = body;
}

export type GuardianPortalBody = z.infer<typeof GuardianPortalValidation.BODY>;
