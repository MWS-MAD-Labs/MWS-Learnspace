import { describe, expect, it } from "vitest";
import { ClassReportStatus, ReportProgress, ReportScale } from "#lib/constants/class-report.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { draftObjectives, levelName, levelsBody, monthLabel, monthRailRows, objectivesBody, progressTone, readMonth, shiftMonth } from "#lib/utils/class-report.ts";
import { StageLevel } from "#lib/utils/iep-week-panel.ts";
import type { StudentReportSubject } from "#lib/validation/class-report.ts";

describe("class report months", () => {
  it("reads a month from the address, or takes this month when it is missing or wrong", () => {
    const now = new Date(2026, 10, 15);
    expect(readMonth("2026-09", now)).toBe("2026-09");
    expect(readMonth(null, now)).toBe("2026-11");
    expect(readMonth("2026-13", now)).toBe("2026-11");
    expect(readMonth("nov", now)).toBe("2026-11");
  });

  it("moves across the year and names the month", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(monthLabel("2026-11")).toBe("November 2026");
  });
});

describe("class report levels and objectives", () => {
  it("names the levels of each scale", () => {
    expect([1, 2, 3].map((level) => levelName(ReportScale.EXPLORING, level))).toEqual(["Exploring", "Emerging", "Thriving"]);
    expect([1, 2, 3].map((level) => levelName(ReportScale.BEGINNER, level))).toEqual(["Beginner", "Developing", "Achieved"]);
  });

  it("tones the progress", () => {
    expect([ReportProgress.EMPTY, ReportProgress.PARTIAL, ReportProgress.DONE].map(progressTone)).toEqual([BadgeTone.NEUTRAL, BadgeTone.WARNING, BadgeTone.SUCCESS]);
  });

  it("keeps the ids of the objectives that stay and drops the blank ones", () => {
    const drafts = [...draftObjectives([{ id: "a", text: "One" }]), { key: "new-0", id: "b", text: "Two" }, { key: "new-1", id: "c", text: "  " }];
    expect(objectivesBody(drafts)).toEqual([{ id: "a", text: "One" }, { id: "b", text: "Two" }]);
  });

  it("keeps a level only for an objective the subject has", () => {
    const subject = { objectives: [{ id: "a", text: "One" }, { id: "b", text: "Two" }] } as StudentReportSubject;
    expect(levelsBody(subject, { a: 3, gone: 1 })).toEqual({ a: 3 });
  });
});

describe("the card of months of a class report", () => {
  it("says where each month with a report stands, and that the others are open", () => {
    const statuses = new Map([["2026-09", ClassReportStatus.APPROVED], ["2026-10", ClassReportStatus.DIRECTOR_REVIEW], ["2026-08", ClassReportStatus.DRAFT]]);
    const rows = monthRailRows("2026-11", null, statuses, new Date(2026, 10, 15));
    const by = (month: string) => rows.find((row) => row.month === month)!;

    expect(rows).toHaveLength(12);
    expect([by("2026-09").word, by("2026-09").stages]).toEqual(["Approved", [StageLevel.FULL]]);
    expect(by("2026-10").stages).toEqual([StageLevel.HALF]);
    expect([by("2026-08").word, by("2026-08").stages]).toEqual(["Draft", [StageLevel.NONE]]);
    expect([by("2026-07").word, by("2026-07").stages]).toEqual(["Open", [StageLevel.NONE]]);
  });
});
