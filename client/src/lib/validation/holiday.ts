import { z } from "zod";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-holidays.md.
export const holidaySchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(LIMITS.HOLIDAY_NAME_MAX),
  start_date: z.string(),
  end_date: z.string(),
});

export const holidaysResponseSchema = z.object({ data: z.array(holidaySchema).max(LIMITS.HOLIDAYS_MAX) });
export const holidayResponseSchema = z.object({ data: holidaySchema });
export const holidayRemovedResponseSchema = z.object({ data: z.object({ id: z.uuid() }) });

export type Holiday = z.infer<typeof holidaySchema>;

export type HolidayBody = { name: string; start_date: string; end_date: string };
