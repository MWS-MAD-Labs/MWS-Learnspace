import { z } from "zod";
import { GuardianAccessMode } from "../generated/prisma/client";
import { GuardianPortalMessage } from "../constants/guardian-auth";
import { LIMITS } from "../constants/limits";
import { daysBetween } from "../utils/date";
import { isoDate } from "./date-validation";

// The setting of the portal: whether it is on, whether it is open whenever it is on or only in its periods, how long a reader can go back, how long a sign in lasts.
const settings = z
  .object({
    is_open: z.boolean(),
    access_mode: z.enum(GuardianAccessMode),
    report_days: z.number().int().min(LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MIN).max(LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MAX).nullable(),
    session_hours: z.number().int().min(LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MIN).max(LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MAX),
  })
  .strict();

const period = z
  .object({
    name: z.string().trim().min(1, GuardianPortalMessage.NAME_REQUIRED).max(LIMITS.GUARDIAN_PERIOD_NAME_MAX),
    opens_on: isoDate(),
    closes_on: isoDate(),
    fill_deadline: isoDate(),
    covers_from: isoDate().nullable(),
    covers_to: isoDate().nullable(),
  })
  .strict()
  .refine((entry) => entry.opens_on <= entry.closes_on, { error: GuardianPortalMessage.DATE_ORDER, path: ["closes_on"] })
  .refine((entry) => daysBetween(entry.opens_on, entry.closes_on) + 1 <= LIMITS.GUARDIAN_PERIOD_DAYS_MAX, { error: GuardianPortalMessage.PERIOD_TOO_LONG, path: ["closes_on"] })
  .refine((entry) => entry.fill_deadline < entry.opens_on, { error: GuardianPortalMessage.DEADLINE_ORDER, path: ["fill_deadline"] })
  .refine((entry) => (entry.covers_from === null) === (entry.covers_to === null), { error: GuardianPortalMessage.COVERS_TOGETHER, path: ["covers_to"] })
  .refine((entry) => entry.covers_from === null || entry.covers_to === null || entry.covers_from <= entry.covers_to, { error: GuardianPortalMessage.COVERS_ORDER, path: ["covers_to"] })
  .refine((entry) => entry.covers_to === null || entry.covers_to <= entry.fill_deadline, { error: GuardianPortalMessage.COVERS_BEFORE_DEADLINE, path: ["covers_to"] });

export class GuardianPortalValidation {
  static readonly BODY = settings;
  static readonly PERIOD = period;
  static readonly PARAMS = z.object({ id: z.uuid(GuardianPortalMessage.INVALID_ID) }).strict();
}

export type GuardianPortalBody = z.infer<typeof GuardianPortalValidation.BODY>;
export type GuardianPeriodBody = z.infer<typeof GuardianPortalValidation.PERIOD>;
