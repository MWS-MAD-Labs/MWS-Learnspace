import type { SchoolHoliday } from "../generated/prisma/client";
import { formatIsoDate } from "../utils/date";

export type HolidayResponse = { id: string; name: string; start_date: string; end_date: string };

// A holiday as plain dates, for counting school days.
export type HolidayRange = Pick<HolidayResponse, "start_date" | "end_date">;

export const toHolidayResponse = (holiday: SchoolHoliday): HolidayResponse => ({
  id: holiday.id,
  name: holiday.name,
  start_date: formatIsoDate(holiday.start_date),
  end_date: formatIsoDate(holiday.end_date),
});
