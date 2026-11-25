import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  formatSchoolDateTime,
  fullDateLabel,
  isIsoDate,
  isWeekday,
  isSchoolDay,
  lastSchoolDay,
  maxDate,
  minDate,
  monthRange,
  shiftMonth,
  shiftSchoolDay,
  shortDayLabel,
  todayIn,
  weekRange,
} from "#lib/utils/school-date.ts";

describe("school dates", () => {
  it("reads today in the school's time zone", () => {
    // 18:00 UTC on 30 Oct is already 31 Oct in Jakarta.
    expect(todayIn("Asia/Jakarta", new Date("2026-10-30T18:00:00Z"))).toBe("2026-10-31");
    expect(todayIn("Asia/Jakarta", new Date("2026-10-30T16:00:00Z"))).toBe("2026-10-30");
  });

  it("knows weekdays", () => {
    expect(isWeekday("2026-10-30")).toBe(true);
    expect(isWeekday("2026-10-31")).toBe(false);
    expect(isWeekday("2026-11-01")).toBe(false);
  });

  it("goes back to Friday from a weekend", () => {
    expect(lastSchoolDay("2026-11-01")).toBe("2026-10-30");
    expect(lastSchoolDay("2026-11-02")).toBe("2026-11-02");
  });

  it("skips weekends when stepping", () => {
    expect(shiftSchoolDay("2026-10-30", 1)).toBe("2026-11-02");
    expect(shiftSchoolDay("2026-11-02", -1)).toBe("2026-10-30");
  });

  it("checks the date format", () => {
    expect(isIsoDate("2026-10-30")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("30-10-2026")).toBe(false);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("ranges", () => {
  it("gives Monday to Friday of the week holding a date, whichever day it is", () => {
    for (const day of ["2026-10-26", "2026-10-28", "2026-10-30", "2026-10-31", "2026-11-01"]) {
      expect(weekRange(day)).toEqual({ from: "2026-10-26", to: "2026-10-30" });
    }
    expect(weekRange("2026-11-02")).toEqual({ from: "2026-11-02", to: "2026-11-06" });
  });

  it("gives the first to the last day of a month, leap years included", () => {
    expect(monthRange("2026-10-15")).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(monthRange("2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(monthRange("2026-12-31")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("moves by whole months across a year end", () => {
    expect(shiftMonth("2026-12-15", 1)).toBe("2027-01-01");
    expect(shiftMonth("2026-01-31", -1)).toBe("2025-12-01");
  });

  it("compares and counts dates", () => {
    expect(maxDate("2026-07-01", "2026-08-01")).toBe("2026-08-01");
    expect(minDate("2026-07-01", "2026-08-01")).toBe("2026-07-01");
    expect(daysBetween("2026-10-26", "2026-10-30")).toBe(4);
  });

  it("labels a day for a column header", () => {
    expect(shortDayLabel("2026-10-26")).toBe("Mon 26");
    expect(shortDayLabel("2026-11-06")).toBe("Fri 6");
  });

  it("writes a moment in the school's time zone", () => {
    expect(formatSchoolDateTime("2026-10-30T01:05:00.000Z", "Asia/Jakarta")).toBe("30 Oct 2026, 08:05");
  });
});

describe("holidays", () => {
  const holiday = (date: string) => date >= "2026-11-02" && date <= "2026-11-04";

  it("skips holidays as well as weekends when shifting a day", () => {
    expect(shiftSchoolDay("2026-10-30", 1, holiday)).toBe("2026-11-05");
    expect(shiftSchoolDay("2026-11-05", -1, holiday)).toBe("2026-10-30");
  });

  it("walks past a holiday that touches a weekend", () => {
    const longWeekend = (date: string) => date >= "2026-10-30" && date <= "2026-11-02";
    expect(shiftSchoolDay("2026-10-29", 1, longWeekend)).toBe("2026-11-03");
  });

  it("gives the school day before a date that is a holiday or a weekend", () => {
    expect(lastSchoolDay("2026-11-03", holiday)).toBe("2026-10-30");
    expect(lastSchoolDay("2026-11-01", holiday)).toBe("2026-10-30");
    expect(lastSchoolDay("2026-11-05", holiday)).toBe("2026-11-05");
  });

  it("still works without a holiday check", () => {
    expect(shiftSchoolDay("2026-10-30", 1)).toBe("2026-11-02");
    expect(lastSchoolDay("2026-11-01")).toBe("2026-10-30");
  });

  it("tells a school day from a holiday and a weekend", () => {
    expect(isSchoolDay("2026-11-05", holiday)).toBe(true);
    expect(isSchoolDay("2026-11-03", holiday)).toBe(false);
    expect(isSchoolDay("2026-11-01", holiday)).toBe(false);
  });
});

describe("a list of holidays that covers everything", () => {
  it("gives up after a while instead of searching forever", () => {
    const always = () => true;

    expect(() => shiftSchoolDay("2026-11-02", -1, always)).not.toThrow();
    expect(shiftSchoolDay("2026-11-02", -1, always) < "2026-11-02").toBe(true);
  });
});

describe("fullDateLabel", () => {
  it("says a date with its year", () => {
    expect(fullDateLabel("2026-11-25")).toBe("25 Nov 2026");
    expect(fullDateLabel("2027-01-05")).toBe("5 Jan 2027");
  });
});
