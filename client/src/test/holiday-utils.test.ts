import { describe, expect, it } from "vitest";
import { CommonHolidayName, HolidayText, RecapText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import {
  HolidayColumn,
  commonHolidays,
  emptyHolidayForm,
  hasHolidayErrors,
  holidayCell,
  holidayErrors,
  schoolDaysIn,
  sortHolidays,
  toHolidayBody,
  toHolidayForm,
} from "#lib/utils/holiday.ts";
import { OTHER_HOLIDAY_ID, holidayItem } from "./holiday-fixtures.ts";

const YEAR = { start_date: "2026-07-01", end_date: "2027-06-30" };
const form = (overrides = {}) => ({ ...emptyHolidayForm(), name: "Idul Fitri", start: "2026-11-02", end: "2026-11-04", ...overrides });

describe("schoolDaysIn", () => {
  it.each([
    ["one weekday", "2026-11-02", "2026-11-02", 1],
    ["a full week", "2026-11-02", "2026-11-06", 5],
    ["two weeks with their weekend", "2026-11-02", "2026-11-13", 10],
    ["Friday to Monday", "2026-11-06", "2026-11-09", 2],
    ["only a weekend", "2026-11-07", "2026-11-08", 0],
  ])("counts %s", (_, from, to, expected) => {
    expect(schoolDaysIn({ start_date: from, end_date: to })).toBe(expected);
  });
});

describe("holidayErrors", () => {
  it("has none for a good holiday", () => {
    expect(holidayErrors(form(), YEAR)).toEqual({});
    expect(hasHolidayErrors(holidayErrors(form(), YEAR))).toBe(false);
  });

  it("wants a name that is not only spaces", () => {
    expect(holidayErrors(form({ name: "   " }), YEAR).name).toBe(HolidayText.NAME_REQUIRED);
    expect(holidayErrors(form({ name: "" }), YEAR).name).toBe(HolidayText.NAME_REQUIRED);
  });

  it("accepts a name of the longest length and refuses one longer", () => {
    expect(holidayErrors(form({ name: "N".repeat(LIMITS.HOLIDAY_NAME_MAX) }), YEAR).name).toBeUndefined();
    expect(holidayErrors(form({ name: "N".repeat(LIMITS.HOLIDAY_NAME_MAX + 1) }), YEAR).name).toBe(HolidayText.NAME_REQUIRED);
  });

  it.each([
    ["no start", { start: "" }, HolidayText.PICK_DATES],
    ["no end", { end: "" }, HolidayText.PICK_DATES],
    ["an end before the start", { start: "2026-11-05", end: "2026-11-02" }, RecapText.RANGE_ORDER],
    ["only a weekend", { start: "2026-11-07", end: "2026-11-08" }, HolidayText.NO_SCHOOL_DAY],
    ["a start before the year", { start: "2026-06-30", end: "2026-07-02" }, HolidayText.OUTSIDE_YEAR],
    ["an end after the year", { start: "2027-06-29", end: "2027-07-01" }, HolidayText.OUTSIDE_YEAR],
  ])("explains %s", (_, change, message) => {
    expect(holidayErrors(form(change), YEAR).dates).toBe(message);
  });

  it("allows the longest holiday and refuses a day more", () => {
    expect(holidayErrors(form({ start: "2026-08-03", end: "2026-11-30" }), YEAR).dates).toBeUndefined();
    expect(holidayErrors(form({ start: "2026-08-03", end: "2026-12-01" }), YEAR).dates).toBe(HolidayText.TOO_LONG);
  });

  it("does not limit the end of a year that has none", () => {
    expect(holidayErrors(form({ start: "2030-01-05", end: "2030-01-07" }), { start_date: "2026-07-01", end_date: null }).dates).toBeUndefined();
  });
});

describe("form and body", () => {
  it("turns a holiday into a form and a form into a trimmed body", () => {
    const holiday = holidayItem({ name: "Lebaran" });

    expect(toHolidayForm(holiday)).toEqual({ id: holiday.id, name: "Lebaran", start: holiday.start_date, end: holiday.end_date });
    expect(toHolidayBody(form({ name: "  Lebaran  " }))).toEqual({ name: "Lebaran", start_date: "2026-11-02", end_date: "2026-11-04" });
  });
});

describe("list", () => {
  it("sorts by the first day, then by id", () => {
    const later = holidayItem({ start_date: "2026-12-24", end_date: "2026-12-25" });
    const first = holidayItem({ id: OTHER_HOLIDAY_ID, start_date: "2026-11-02" });

    expect(sortHolidays([later, first]).map((holiday) => holiday.start_date)).toEqual(["2026-11-02", "2026-12-24"]);
  });

  it.each([
    [HolidayColumn.NAME, "Idul Fitri"],
    [HolidayColumn.FROM, "Mon, 2 Nov 2026"],
    [HolidayColumn.TO, "Wed, 4 Nov 2026"],
    [HolidayColumn.DAYS, "3"],
  ])("shows one value for %s", (key, expected) => {
    expect(holidayCell(holidayItem(), key)).toBe(expected);
  });
});

describe("the words around the list and the form", () => {
  it("sums the holidays and school days off of the year, greys a holiday that is over, and names the school days of a range", async () => {
    const { holidaySummary, holidayDaysHint, isPastHoliday } = await import("#lib/utils/holiday.ts");
    expect(holidaySummary("2026/2027", [holidayItem(), holidayItem({ start_date: "2026-12-25", end_date: "2026-12-25" })])).toBe("2026/2027 · 2 holidays · 4 school days off");
    expect(isPastHoliday(holidayItem(), "2026-11-05")).toBe(true);
    expect(isPastHoliday(holidayItem(), "2026-11-04")).toBe(false);
    expect(holidayDaysHint({ start: "2027-03-30", end: "2027-04-02" })).toBe("4 school days, Tuesday to Friday");
    expect(holidayDaysHint({ start: "2026-11-02", end: "2026-11-02" })).toBe("1 school day, Monday");
    expect(holidayDaysHint({ start: "2026-11-07", end: "2026-11-08" })).toBe("");
    expect(holidayDaysHint({ start: "", end: "2026-11-08" })).toBe("");
  });
});

describe("commonHolidays", () => {
  it("offers fixed weekday holidays inside the academic year", () => {
    expect(commonHolidays(YEAR, []).map(({ name, date }) => [name, date])).toEqual([
      [CommonHolidayName.INDEPENDENCE_DAY, "2026-08-17"],
      [CommonHolidayName.CHRISTMAS_DAY, "2026-12-25"],
      [CommonHolidayName.NEW_YEAR, "2027-01-01"],
      [CommonHolidayName.PANCASILA_DAY, "2027-06-01"],
    ]);
  });

  it("leaves out weekends and dates already covered by another holiday", () => {
    const existing = [holidayItem({ start_date: "2026-12-24", end_date: "2026-12-26" })];

    expect(commonHolidays(YEAR, existing).map((holiday) => holiday.date)).toEqual([
      "2026-08-17",
      "2027-01-01",
      "2027-06-01",
    ]);
  });
});
