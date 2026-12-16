import { describe, expect, it } from "vitest";
import { monthlyMonth, periodMonthsOf, stepMonthly } from "#lib/utils/school-date.ts";

const year = {
  semesters: [
    { end_date: "2026-12-19", half_end_date: "2026-09-30" },
    { end_date: "2027-06-19", half_end_date: "2027-03-31" },
  ],
};

describe("the months with a monthly report", () => {
  it("gives the Mid Semester and Semester reports the months their periods end", () => {
    expect(periodMonthsOf(year)).toEqual(["2026-09", "2026-12", "2027-03", "2027-06"]);
    expect(periodMonthsOf({ semesters: [{ end_date: "2026-12-19", half_end_date: null }] })).toEqual(["2026-12"]);
    expect(periodMonthsOf(null)).toEqual([]);
  });

  it("opens the last monthly month in place of one of a period", () => {
    const periods = periodMonthsOf(year);
    expect(monthlyMonth("2026-12", periods)).toBe("2026-11");
    expect(monthlyMonth("2026-09", periods)).toBe("2026-08");
    expect(monthlyMonth("2026-11", periods)).toBe("2026-11");
  });

  it("steps over the months of a period", () => {
    const periods = periodMonthsOf(year);
    expect(stepMonthly("2026-08", 1, periods)).toBe("2026-10");
    expect(stepMonthly("2026-10", -1, periods)).toBe("2026-08");
    expect(stepMonthly("2026-11", 1, periods)).toBe("2027-01");
  });
});
