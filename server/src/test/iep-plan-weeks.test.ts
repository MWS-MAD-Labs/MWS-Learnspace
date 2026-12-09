import { describe, expect, it } from "bun:test";
import { planWeeksFrom } from "../service/iep-plan-weeks";
import { parseIsoDate } from "../utils/date";

const week = (month: string, start: string, end: string) => ({ month, week_number: 1, start, end });
const CALENDAR = [
  week("2026-11", "2026-11-01", "2026-11-08"),
  week("2026-11", "2026-11-09", "2026-11-15"),
  week("2026-11", "2026-11-16", "2026-11-22"),
  week("2026-11", "2026-11-23", "2026-11-30"),
  week("2026-12", "2026-12-01", "2026-12-06"),
  week("2026-12", "2026-12-07", "2026-12-13"),
];
const dates = (start: string, end: string, weeks: number) => ({ period_start: parseIsoDate(start), period_end: parseIsoDate(end), weeks });

describe("the weeks of a plan", () => {
  it("counts a plan of a month from its first day, the last week being the last of the month", () => {
    const units = planWeeksFrom(dates("2026-11-01", "2026-11-30", 4), CALENDAR);
    expect(units.map((unit) => unit.start)).toEqual(["2026-11-01", "2026-11-09", "2026-11-16", "2026-11-23"]);
    expect(units.map((unit) => unit.last)).toEqual([false, false, false, true]);
  });

  it("takes the weeks of the school for a plan of a year, with the last week of each month marked", () => {
    const units = planWeeksFrom(dates("2026-11-01", "2027-06-30", 30), CALENDAR);
    expect(units.map((unit) => unit.start)).toEqual(CALENDAR.map((item) => item.start));
    expect(units.filter((unit) => unit.last).map((unit) => unit.start)).toEqual(["2026-11-23", "2026-12-07"]);
  });
});
