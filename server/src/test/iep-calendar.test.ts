import { describe, expect, it } from "bun:test";
import { closingOf, firstWeekOf, IepClosing, monthOfWeek, mondaysBetween, weekNumberInMonth } from "../utils/iep-calendar";

const SEMESTERS = [
  { start: "2026-07-13", end: "2026-12-18", half_end: "2026-09-30" },
  { start: "2027-01-04", end: "2027-06-25", half_end: null },
];

describe("the weeks of a month", () => {
  it("puts a week in the month that holds its Thursday", () => {
    expect(monthOfWeek("2026-11-23")).toBe("2026-11");
    expect(monthOfWeek("2026-11-30")).toBe("2026-12");
    expect(monthOfWeek("2026-09-28")).toBe("2026-10");
  });

  it("starts a month on the week of its first Thursday", () => {
    expect(firstWeekOf("2026-11")).toBe("2026-11-02");
    expect(firstWeekOf("2026-12")).toBe("2026-11-30");
    expect(firstWeekOf("2026-10")).toBe("2026-09-28");
  });

  it("numbers the weeks of a month from one: November has four, December five", () => {
    expect(["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"].map(weekNumberInMonth)).toEqual([1, 2, 3, 4]);
    expect(["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"].map(weekNumberInMonth)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("the week that closes a period", () => {
  it("is the last week of a month for the month", () => {
    expect(closingOf("2026-11-23", SEMESTERS)).toEqual([IepClosing.MONTH]);
    expect(closingOf("2026-11-16", SEMESTERS)).toEqual([]);
    expect(closingOf("2026-12-28", SEMESTERS)).toEqual([IepClosing.MONTH]);
  });

  it("is the week of the middle of a semester for its first half, and the week of its end for the semester", () => {
    expect(closingOf("2026-09-28", SEMESTERS)).toEqual([IepClosing.MID_SEMESTER]);
    expect(closingOf("2026-12-14", SEMESTERS)).toEqual([IepClosing.SEMESTER]);
    expect(closingOf("2027-06-21", SEMESTERS)).toEqual([IepClosing.MONTH, IepClosing.SEMESTER]);
  });

  it("counts the middle on the first and on the last day of the week", () => {
    expect(closingOf("2026-09-28", [{ start: "2026-07-13", end: "2026-12-18", half_end: "2026-09-28" }])).toEqual([IepClosing.MID_SEMESTER]);
    expect(closingOf("2026-09-21", [{ start: "2026-07-13", end: "2026-12-18", half_end: "2026-09-27" }])).toEqual([IepClosing.MONTH, IepClosing.MID_SEMESTER]);
  });

  it("closes the month and the half together when the middle is in the last week of a month", () => {
    expect(closingOf("2026-10-26", [{ start: "2026-07-13", end: "2026-12-18", half_end: "2026-10-30" }])).toEqual([IepClosing.MONTH, IepClosing.MID_SEMESTER]);
  });
});

describe("the Mondays between two days", () => {
  it("starts with the Monday of the week of the first day", () => {
    expect(mondaysBetween("2026-07-15", "2026-07-30")).toEqual(["2026-07-13", "2026-07-20", "2026-07-27"]);
    expect(mondaysBetween("2026-07-13", "2026-07-13")).toEqual(["2026-07-13"]);
  });
});
