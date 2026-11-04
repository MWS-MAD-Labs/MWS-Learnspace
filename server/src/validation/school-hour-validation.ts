import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { SchoolHourErrorMessage } from "../constants/school-hour";
import { Weekday } from "../generated/prisma/client";
import { daysBetween } from "../utils/date";
import { isoDate } from "./date-validation";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const time = () => z.string().regex(TIME_PATTERN, SchoolHourErrorMessage.INVALID_TIME);

// "07:30" as minutes since midnight, for comparing and storing.
export const toMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));

// The unit is checked in the service, since it needs the database.
const body = z
  .object({
    unit_id: z.uuid(SchoolHourErrorMessage.INVALID_UNIT_ID),
    name: z.string().trim().min(1).max(LIMITS.SCHOOL_HOUR_NAME_MAX),
    start_time: time(),
    end_time: time(),
    days: z.array(z.enum(Weekday, { error: SchoolHourErrorMessage.INVALID_DAY })).min(1, SchoolHourErrorMessage.DAYS_REQUIRED).max(5),
    start_date: isoDate().nullable().optional().transform((date) => date ?? null),
    end_date: isoDate().nullable().optional().transform((date) => date ?? null),
  })
  .strict()
  .refine((entry) => toMinutes(entry.start_time) < toMinutes(entry.end_time), { error: SchoolHourErrorMessage.TIME_ORDER, path: [] })
  .refine((entry) => new Set(entry.days).size === entry.days.length, SchoolHourErrorMessage.DUPLICATE_DAY)
  .refine((entry) => (entry.start_date === null) === (entry.end_date === null), SchoolHourErrorMessage.DATES_TOGETHER)
  .refine((entry) => entry.start_date === null || entry.end_date === null || entry.start_date <= entry.end_date, SchoolHourErrorMessage.DATE_ORDER)
  .refine(
    (entry) => entry.start_date === null || entry.end_date === null || daysBetween(entry.start_date, entry.end_date) + 1 <= LIMITS.SCHOOL_HOUR_DAYS_MAX,
    SchoolHourErrorMessage.TOO_LONG,
  );

export class SchoolHourValidation {
  static readonly PARAMS = z.object({ id: z.uuid(SchoolHourErrorMessage.INVALID_ID) }).strict();
  static readonly BODY = body;
}

export type SchoolHourBody = z.infer<typeof SchoolHourValidation.BODY>;
