import { describe, expect, it } from "vitest";
import { RecapText } from "#lib/constants/copy.ts";
import { RecapChoice, RecapTab, choiceForTab, periodTitle, recapOptions, relativePeriodLabel, semesterChoices, tabOf, tabsFor } from "#lib/utils/recap-period.ts";
import { validAcademicYear, validSemester } from "./academic-fixtures.ts";

// Monday 2 November 2026.
const TODAY = "2026-11-02";

describe("relativePeriodLabel", () => {
  it("calls a day Today, Yesterday, or by its weekday and date", () => {
    expect(relativePeriodLabel(RecapChoice.DAY, TODAY, TODAY)).toBe(RecapText.TODAY);
    expect(relativePeriodLabel(RecapChoice.DAY, "2026-11-01", TODAY)).toBe(RecapText.YESTERDAY);
    expect(relativePeriodLabel(RecapChoice.DAY, "2026-10-28", TODAY)).toBe("Wed 28 Oct");
  });

  it("calls a week This Week, Last Week, or by its Monday", () => {
    expect(relativePeriodLabel(RecapChoice.WEEK, "2026-11-04", TODAY)).toBe(RecapText.THIS_WEEK);
    expect(relativePeriodLabel(RecapChoice.WEEK, "2026-10-28", TODAY)).toBe(RecapText.LAST_WEEK);
    expect(relativePeriodLabel(RecapChoice.WEEK, "2026-10-14", TODAY)).toBe(`${RecapText.WEEK_OF} 12 Oct`);
  });

  it("calls a month This Month, or by its name and year", () => {
    expect(relativePeriodLabel(RecapChoice.MONTH, "2026-11-20", TODAY)).toBe(RecapText.THIS_MONTH);
    expect(relativePeriodLabel(RecapChoice.MONTH, "2026-09-15", TODAY)).toBe("September 2026");
    expect(relativePeriodLabel(RecapChoice.MONTH, "2025-11-02", TODAY)).toBe("November 2025");
  });

  it("never prints a pair of ISO dates", () => {
    for (const choice of [RecapChoice.DAY, RecapChoice.WEEK, RecapChoice.MONTH] as const) {
      expect(relativePeriodLabel(choice, "2026-10-14", TODAY)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    }
  });
});

describe("periodTitle", () => {
  it("gives the exact dates, for a tooltip", () => {
    expect(periodTitle({ from: TODAY, to: TODAY })).toBe("Monday, 2 November 2026");
    expect(periodTitle({ from: "2026-10-26", to: "2026-10-30" })).toBe("Monday, 26 October 2026 to Friday, 30 October 2026");
  });
});

describe("tabs", () => {
  const year = validAcademicYear();
  const options = recapOptions(year);

  it("puts a whole semester and its halves under one Semester tab", () => {
    expect(["semester-1", "mid-1", "after-mid-1", "semester-2"].map(tabOf)).toEqual(Array(4).fill(RecapTab.SEMESTER));
    expect([RecapChoice.DAY, RecapChoice.WEEK, RecapChoice.MONTH, RecapChoice.CUSTOM, RecapChoice.YEAR].map(tabOf)).toEqual([
      RecapTab.DAY,
      RecapTab.WEEK,
      RecapTab.MONTH,
      RecapTab.CUSTOM,
      RecapTab.YEAR,
    ]);
  });

  it("offers one tab per kind of choice, in order", () => {
    expect(tabsFor(options).map((tab) => tab.label)).toEqual(["Day", "Week", "Month", RecapText.SEMESTER, "Custom Range"]);
  });

  it("offers the academic year instead of a semester when the year has none", () => {
    expect(tabsFor(recapOptions(validAcademicYear({ semesters: [] }))).map((tab) => tab.label)).toEqual(["Day", "Week", "Month", RecapText.ACADEMIC_YEAR, "Custom Range"]);
  });

  it("lists every semester choice for the Semester tab, halves included", () => {
    expect(semesterChoices(options).map((option) => option.label)).toEqual([
      "Semester 1",
      "Mid Semester 1",
      "After Mid Semester 1",
      "Semester 2",
      "Mid Semester 2",
      "After Mid Semester 2",
    ]);
  });

  it("starts the Semester tab on the semester that holds today, else the first", () => {
    const [first, second] = year.semesters;
    expect(choiceForTab(RecapTab.SEMESTER, options, second!.start_date)).toBe("semester-2");
    expect(choiceForTab(RecapTab.SEMESTER, options, first!.start_date)).toBe("semester-1");
    expect(choiceForTab(RecapTab.SEMESTER, options, "2025-01-01")).toBe("semester-1");
  });

  it("starts the other tabs on themselves, and tolerates a year without semesters", () => {
    expect(choiceForTab(RecapTab.MONTH, options, TODAY)).toBe(RecapChoice.MONTH);
    expect(choiceForTab(RecapTab.SEMESTER, recapOptions(validAcademicYear({ semesters: [] })), TODAY)).toBe(RecapTab.SEMESTER);
    expect(choiceForTab(RecapTab.SEMESTER, recapOptions(validAcademicYear({ semesters: [validSemester({ half_end_date: null })] })), TODAY)).toBe("semester-1");
  });
});
