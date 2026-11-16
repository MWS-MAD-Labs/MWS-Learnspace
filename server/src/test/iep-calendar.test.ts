import { describe, expect, it } from "bun:test";
import { closingOf, daysInWeek, IepClosing, summaryWindowsOf, weekOfDay, weeksOfMonth, weeksOfSemester } from "../utils/iep-calendar";

const FIRST = { start: "2026-07-13", end: "2026-12-18", half_end: "2026-09-30" };
const SECOND = { start: "2027-01-04", end: "2027-06-25", half_end: null };
const SEMESTERS = [FIRST, SECOND];
const WIDE = { start: "2026-01-01", end: "2027-12-31" };

describe("the four weeks of a month", () => {
  it("runs the first week from the first day to the Sunday after the first Monday, and the last to the end of the month", () => {
    expect(weeksOfMonth("2026-11", WIDE)).toEqual([
      { month: "2026-11", week_number: 1, start: "2026-11-01", end: "2026-11-08" },
      { month: "2026-11", week_number: 2, start: "2026-11-09", end: "2026-11-15" },
      { month: "2026-11", week_number: 3, start: "2026-11-16", end: "2026-11-22" },
      { month: "2026-11", week_number: 4, start: "2026-11-23", end: "2026-11-30" },
    ]);
  });

  it("is always four weeks, the last holding what is left of the month", () => {
    for (const month of ["2026-12", "2027-02", "2027-03", "2027-05"]) expect(weeksOfMonth(month, WIDE).map((week) => week.week_number)).toEqual([1, 2, 3, 4]);
    expect(weeksOfMonth("2027-03", WIDE).at(-1)).toMatchObject({ start: "2027-03-22", end: "2027-03-31" });
    expect(daysInWeek(weeksOfMonth("2027-03", WIDE).at(-1)!)).toBe(10);
  });

  it("takes the days before the first Monday into the first week", () => {
    expect(weeksOfMonth("2026-12", WIDE)[0]).toMatchObject({ start: "2026-12-01", end: "2026-12-13" });
  });

  it("is cut to the first and the last day of the semester", () => {
    expect(weeksOfMonth("2026-07", FIRST)[0]).toMatchObject({ start: "2026-07-13" });
    expect(weeksOfMonth("2026-12", FIRST).at(-1)).toMatchObject({ end: "2026-12-18" });
    expect(weeksOfMonth("2026-06", FIRST)).toEqual([]);
  });
});

describe("the weeks of a semester", () => {
  it("covers every day of the semester once, with no gap and no overlap", () => {
    const weeks = weeksOfSemester(FIRST);
    expect(weeks[0]!.start).toBe(FIRST.start);
    expect(weeks.at(-1)!.end).toBe(FIRST.end);
    for (let index = 1; index < weeks.length; index += 1) expect(new Date(`${weeks[index]!.start}T00:00:00Z`).getTime() - new Date(`${weeks[index - 1]!.end}T00:00:00Z`).getTime()).toBe(86_400_000);
    expect(weekOfDay(weeks, "2026-11-12")).toMatchObject({ month: "2026-11", week_number: 2 });
  });
});

describe("the week that closes a period", () => {
  const weeks = [...weeksOfSemester(FIRST), ...weeksOfSemester(SECOND)];
  const closing = (day: string) => closingOf(weekOfDay(weeks, day)!, weeks, SEMESTERS);

  it("is the fourth week of a month for the month", () => {
    expect(closing("2026-11-25")).toEqual([IepClosing.MONTH]);
    expect(closing("2026-11-12")).toEqual([]);
  });

  it("is the week of the middle of the semester for its first half, and the week of its end for the semester", () => {
    expect(closing("2026-09-30")).toEqual([IepClosing.MONTH, IepClosing.MID_SEMESTER]);
    expect(closing("2026-12-18")).toEqual([IepClosing.MONTH, IepClosing.SEMESTER]);
    expect(closing("2027-06-25")).toEqual([IepClosing.MONTH, IepClosing.SEMESTER]);
  });

  it("counts the middle on the first and on the last day of the week", () => {
    const week = { month: "2026-09", start: "2026-09-23", end: "2026-09-30" };
    expect(closingOf(week, [week], [{ ...FIRST, half_end: "2026-09-23" }])).toContain(IepClosing.MID_SEMESTER);
    expect(closingOf(week, [week], [{ ...FIRST, half_end: "2026-09-30" }])).toContain(IepClosing.MID_SEMESTER);
    expect(closingOf(week, [week], [{ ...FIRST, half_end: "2026-10-01" }])).not.toContain(IepClosing.MID_SEMESTER);
  });
});

describe("the summaries a day counts toward", () => {
  const weeks = [...weeksOfSemester(FIRST), ...weeksOfSemester(SECOND)];

  it("gives its month, the first half of the semester while the day is in it, and the semester", () => {
    expect(summaryWindowsOf("2026-09-10", weeks, SEMESTERS)).toEqual([
      { type: "MONTHLY", start: "2026-09-01", end: "2026-09-30" },
      { type: "MID_SEMESTER", start: "2026-07-13", end: "2026-09-30" },
      { type: "SEMESTER", start: "2026-07-13", end: "2026-12-18" },
    ]);
    expect(summaryWindowsOf("2026-11-12", weeks, SEMESTERS).map((window) => window.type)).toEqual(["MONTHLY", "SEMESTER"]);
  });

  it("starts the first month where the semester starts, and gives nothing outside a semester", () => {
    expect(summaryWindowsOf("2026-07-20", weeks, SEMESTERS)[0]).toEqual({ type: "MONTHLY", start: "2026-07-13", end: "2026-07-31" });
    expect(summaryWindowsOf("2026-12-25", weeks, SEMESTERS)).toEqual([]);
  });
});
