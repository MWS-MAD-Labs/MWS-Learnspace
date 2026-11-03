import { describe, expect, it } from "vitest";
import { AttendanceText, RecapText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import {
  RecapChoice,
  anchoredRange,
  canShiftAnchor,
  clampRange,
  recapOptions,
  resolveRecapPeriod,
  shiftAnchor,
} from "#lib/utils/recap-period.ts";
import { validAcademicYear, validSemester } from "./academic-fixtures.ts";

const bounds = { yearStart: "2026-07-01", today: "2026-11-02" };
const options = recapOptions(validAcademicYear());
const resolve = (overrides: Partial<Parameters<typeof resolveRecapPeriod>[0]> = {}) =>
  resolveRecapPeriod({ choice: RecapChoice.WEEK, anchor: "2026-10-28", customFrom: "", customTo: "", options, bounds, ...overrides });

describe("recapOptions", () => {
  it("offers week, month, each semester with its halves, and a custom range", () => {
    expect(options.map((option) => option.label)).toEqual([
      "Day",
      "Week",
      "Month",
      "Semester 1",
      "Mid Semester 1",
      "After Mid Semester 1",
      "Semester 2",
      "Mid Semester 2",
      "After Mid Semester 2",
      "Custom Range",
    ]);
  });

  it("splits a semester at its mid semester date, the second half starting the day after", () => {
    const range = (label: string) => options.find((option) => option.label === label)?.range;
    expect(range("Semester 1")).toEqual({ from: "2026-07-01", to: "2026-12-30" });
    expect(range("Mid Semester 1")).toEqual({ from: "2026-07-01", to: "2026-09-30" });
    expect(range("After Mid Semester 1")).toEqual({ from: "2026-10-01", to: "2026-12-30" });
  });

  it("leaves out the halves of a semester Central sent no mid semester date for", () => {
    const labels = recapOptions(validAcademicYear({ semesters: [validSemester({ half_end_date: null })] })).map((option) => option.label);
    expect(labels).toEqual(["Day", "Week", "Month", "Semester 1", "Custom Range"]);
  });

  it("offers the whole academic year when it has no semesters", () => {
    const year = recapOptions(validAcademicYear({ semesters: [] }));
    expect(year.map((option) => option.label)).toEqual(["Day", "Week", "Month", RecapText.ACADEMIC_YEAR, "Custom Range"]);
    expect(year[3]!.range).toEqual({ from: "2026-07-01", to: "2027-06-30" });
  });
});

describe("clampRange", () => {
  it("keeps a range inside the year and out of the future", () => {
    expect(clampRange({ from: "2026-06-20", to: "2026-12-30" }, bounds)).toEqual({ from: "2026-07-01", to: "2026-10-01" });
  });

  it("leaves a range inside the bounds alone", () => {
    expect(clampRange({ from: "2026-10-01", to: "2026-10-31" }, bounds)).toEqual({ from: "2026-10-01", to: "2026-10-31" });
  });

  it("is nothing for a period that has not begun or ended before the year", () => {
    expect(clampRange({ from: "2026-12-01", to: "2026-12-31" }, bounds)).toBeNull();
    expect(clampRange({ from: "2026-05-01", to: "2026-06-30" }, bounds)).toBeNull();
  });
});

describe("day, week and month arrows", () => {
  it("move a week or a month at a time", () => {
    expect(shiftAnchor(RecapChoice.DAY, "2026-11-02", -1)).toBe("2026-10-30");
    expect(shiftAnchor(RecapChoice.WEEK, "2026-10-28", -1)).toBe("2026-10-19");
    expect(shiftAnchor(RecapChoice.WEEK, "2026-10-28", 1)).toBe("2026-11-02");
    expect(shiftAnchor(RecapChoice.MONTH, "2026-10-28", -1)).toBe("2026-09-01");
    expect(anchoredRange(RecapChoice.MONTH, "2026-09-01")).toEqual({ from: "2026-09-01", to: "2026-09-30" });
  });

  it("stop at the first period of the year and at the current one", () => {
    expect(canShiftAnchor(RecapChoice.DAY, "2026-07-01", -1, bounds)).toBe(false);
    expect(canShiftAnchor(RecapChoice.DAY, "2026-11-02", 1, bounds)).toBe(false);
    expect(canShiftAnchor(RecapChoice.WEEK, "2026-07-01", -1, bounds)).toBe(false);
    expect(canShiftAnchor(RecapChoice.WEEK, "2026-07-08", -1, bounds)).toBe(true);
    expect(canShiftAnchor(RecapChoice.WEEK, "2026-11-02", 1, bounds)).toBe(false);
    expect(canShiftAnchor(RecapChoice.WEEK, "2026-10-28", 1, bounds)).toBe(true);
    expect(canShiftAnchor(RecapChoice.MONTH, "2026-11-02", 1, bounds)).toBe(false);
    expect(canShiftAnchor(RecapChoice.MONTH, "2026-07-15", -1, bounds)).toBe(false);
    expect(canShiftAnchor(RecapChoice.MONTH, "2026-08-15", -1, bounds)).toBe(true);
  });
});

describe("resolveRecapPeriod", () => {
  it("turns a day into one school date", () => {
    expect(resolve({ choice: RecapChoice.DAY, anchor: "2026-10-30" })).toEqual({ range: { from: "2026-10-30", to: "2026-10-30" } });
  });
  it("turns a week into its school days up to today", () => {
    expect(resolve()).toEqual({ range: { from: "2026-10-26", to: "2026-10-30" } });
    expect(resolve({ anchor: "2026-11-02" })).toEqual({ range: { from: "2026-11-02", to: "2026-11-02" } });
  });

  it("finds a semester by its choice and clamps it to today", () => {
    expect(resolve({ choice: "semester-1" })).toMatchObject({ range: { from: "2026-07-01", to: "2026-10-01" } });
    expect(resolve({ choice: "mid-1" })).toEqual({ range: { from: "2026-07-01", to: "2026-09-30" } });
  });

  it("flags a period longer than the allowed range instead of cutting it silently", () => {
    expect(resolve({ choice: "semester-1" })).toEqual({ range: { from: "2026-07-01", to: "2026-10-01" }, truncated: true });
    expect(resolve({ choice: "mid-1" })).not.toHaveProperty("truncated");
    expect(resolve()).not.toHaveProperty("truncated");
  });

  it("says a period has not started when nothing of it has happened yet", () => {
    expect(resolve({ choice: "semester-2" })).toEqual({ problem: RecapText.NOT_STARTED });
    expect(resolve({ choice: "unknown" })).toEqual({ problem: RecapText.NOT_STARTED });
  });

  describe("a custom range", () => {
    const custom = (customFrom: string, customTo: string) => resolve({ choice: RecapChoice.CUSTOM, customFrom, customTo });

    it("waits for both dates", () => {
      expect(custom("", "")).toEqual({ problem: RecapText.PICK_RANGE });
      expect(custom("2026-10-01", "")).toEqual({ problem: RecapText.PICK_RANGE });
    });

    it.each([
      ["an end before the start", "2026-10-10", "2026-10-01", RecapText.RANGE_ORDER],
      ["a start before the year", "2026-06-30", "2026-10-01", AttendanceText.BEFORE_YEAR],
      ["an end in the future", "2026-10-01", "2026-11-03", AttendanceText.FUTURE_DATE],
    ])("refuses %s", (_, from, to, problem) => {
      expect(custom(from, to)).toEqual({ problem });
    });

    it("allows three calendar months and refuses one day more", () => {
      const wide = { yearStart: "2020-01-01", today: "2026-11-02" };
      const longest = (customTo: string) => resolve({ choice: RecapChoice.CUSTOM, customFrom: "2026-01-31", customTo, bounds: wide });

      expect(LIMITS.RECAP_MONTHS_MAX).toBe(3);
      expect(longest("2026-04-30")).toEqual({ range: { from: "2026-01-31", to: "2026-04-30" } });
      expect(longest("2026-05-01")).toEqual({ problem: RecapText.RANGE_TOO_LONG });
    });

    it("accepts a range inside the year", () => {
      expect(custom("2026-10-01", "2026-10-31")).toEqual({ range: { from: "2026-10-01", to: "2026-10-31" } });
    });
  });
});

describe("arrows and holidays", () => {
  // The week of 26 to 30 October is a holiday.
  const holiday = (date: string) => date >= "2026-10-26" && date <= "2026-10-30";

  it("move a day over a holiday", () => {
    expect(shiftAnchor(RecapChoice.DAY, "2026-11-02", -1, holiday)).toBe("2026-10-23");
    expect(shiftAnchor(RecapChoice.DAY, "2026-10-23", 1, holiday)).toBe("2026-11-02");
  });

  it("stop going back when the days before the holiday are before the year", () => {
    const wholeYearStart = (date: string) => date >= "2026-07-01" && date <= "2026-10-30";

    expect(canShiftAnchor(RecapChoice.DAY, "2026-11-02", -1, bounds, wholeYearStart)).toBe(false);
    expect(canShiftAnchor(RecapChoice.DAY, "2026-11-02", -1, bounds, holiday)).toBe(true);
  });

  it("leave weeks and months alone, since the server drops holiday days from them", () => {
    expect(shiftAnchor(RecapChoice.WEEK, "2026-11-02", -1, holiday)).toBe("2026-10-26");
  });
});
