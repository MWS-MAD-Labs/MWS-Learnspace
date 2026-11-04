import { z } from "zod";
import { LIMITS } from "#lib/constants/limits.ts";
import { Weekday } from "#lib/constants/school-hour.ts";

// Shapes from docs/server/api-school-hours.md.
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const schoolHourSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(LIMITS.SCHOOL_HOUR_NAME_MAX),
  unit: z.object({ id: z.uuid(), name: z.string().min(1).max(LIMITS.UNIT_NAME_MAX) }),
  start_time: z.string().regex(TIME_PATTERN),
  end_time: z.string().regex(TIME_PATTERN),
  days: z.array(z.enum(Weekday)).min(1).max(5),
  start_date: z.string().nullable(),
  end_date: z.string().nullable(),
});

// A unit has a few schedules at most; the cap only guards against a runaway answer.
export const SCHOOL_HOURS_MAX = 500;

export const schoolHoursResponseSchema = z.object({ data: z.array(schoolHourSchema).max(SCHOOL_HOURS_MAX) });
export const schoolHourResponseSchema = z.object({ data: schoolHourSchema });
export const schoolHourRemovedResponseSchema = z.object({ data: z.object({ id: z.uuid() }) });

export type SchoolHour = z.infer<typeof schoolHourSchema>;

export type SchoolHourBody = {
  unit_id: string;
  name: string;
  start_time: string;
  end_time: string;
  days: Weekday[];
  start_date: string | null;
  end_date: string | null;
};
