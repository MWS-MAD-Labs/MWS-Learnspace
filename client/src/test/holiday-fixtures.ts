import type { Holiday } from "#lib/validation/holiday.ts";

export const HOLIDAY_ID = "0c7e0000-0000-4000-8000-000000000001";
export const OTHER_HOLIDAY_ID = "0c7e0000-0000-4000-8000-000000000002";

export const holidayItem = (overrides: Partial<Holiday> = {}): Holiday => ({
  id: HOLIDAY_ID,
  name: "Idul Fitri",
  start_date: "2026-11-02",
  end_date: "2026-11-04",
  ...overrides,
});
