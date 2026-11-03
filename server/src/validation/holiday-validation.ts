import { z } from "zod";
import { HolidayErrorMessage } from "../constants/holiday";
import { LIMITS } from "../constants/limits";
import { daysBetween } from "../utils/date";
import { isoDate } from "./date-validation";

// The active academic year and the school days are checked in the service, since they need the database.
const holidayBody = z
  .object({
    name: z.string().trim().min(1).max(LIMITS.HOLIDAY_NAME_MAX),
    start_date: isoDate(),
    end_date: isoDate(),
  })
  .strict()
  .refine((holiday) => holiday.start_date <= holiday.end_date, { error: HolidayErrorMessage.RANGE_ORDER, path: [] })
  .refine((holiday) => daysBetween(holiday.start_date, holiday.end_date) + 1 <= LIMITS.HOLIDAY_DAYS_MAX, HolidayErrorMessage.TOO_LONG);

export class HolidayValidation {
  static readonly PARAMS = z.object({ id: z.uuid(HolidayErrorMessage.INVALID_ID) }).strict();
  static readonly BODY = holidayBody;
}

export type HolidayBody = z.infer<typeof HolidayValidation.BODY>;
