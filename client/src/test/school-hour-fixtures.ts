import { Weekday, WEEKDAYS } from "#lib/constants/school-hour.ts";
import type { SchoolHour } from "#lib/validation/school-hour.ts";

export const HOUR_ID = "5c0d0000-0000-4000-8000-000000000001";
export const OTHER_HOUR_ID = "5c0d0000-0000-4000-8000-000000000002";
export const PRIMARY_UNIT = { id: "b2c40000-0000-4000-8000-000000000001", name: "Elementary" };
export const KINDERGARTEN_UNIT = { id: "b2c40000-0000-4000-8000-000000000002", name: "Kindergarten" };

export const schoolHourItem = (overrides: Partial<SchoolHour> = {}): SchoolHour => ({
  id: HOUR_ID,
  name: "Regular",
  unit: PRIMARY_UNIT,
  start_time: "07:00",
  end_time: "15:00",
  days: [...WEEKDAYS],
  start_date: null,
  end_date: null,
  ...overrides,
});

export const FRIDAY_ONLY = [Weekday.FRIDAY];
