import { describe, expect, it } from "vitest";
import { ClassReportStatus, ReportProgress, ReportRailStage } from "#lib/constants/class-report.ts";
import { NarrativeStatus } from "#lib/constants/class-narrative.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { draftObjectives, notReadyRows, subjectNeeds, levelName, levelsBody, monthLabel, monthRailRows, objectivesBody, progressTone, readMonth, shiftMonth, type MonthStand } from "#lib/utils/class-report.ts";
import { StageLevel } from "#lib/utils/iep-week-panel.ts";
import type { StudentReportSubject } from "#lib/validation/class-report.ts";

describe("class report months", () => {
  it("lists the months of the school year in the rail, and adds a month chosen outside it", () => {
    const year = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"];

    expect(monthRailRows("2026-12", new Map(), new Date(2026, 11, 4), year).map((row) => row.month)).toEqual(year);
    expect(monthRailRows("2026-05", new Map(), new Date(2026, 11, 4), year).map((row) => row.month)[0]).toBe("2026-05");
  });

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
    expect([1, 2, 3].map((level) => levelName(["Exploring", "Emerging", "Thriving"], level))).toEqual(["Exploring", "Emerging", "Thriving"]);
    expect([1, 2, 3].map((level) => levelName(["Beginner", "Developing", "Achieved"], level))).toEqual(["Beginner", "Developing", "Achieved"]);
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
    const stands = new Map<string, MonthStand>([
      ["2026-09", { stage: ReportRailStage.FULL, status: ClassReportStatus.APPROVED, narrative: NarrativeStatus.APPROVED }],
      ["2026-10", { stage: ReportRailStage.HALF, status: ClassReportStatus.DRAFT, narrative: NarrativeStatus.EDITOR_REVIEW }],
      ["2026-08", { stage: ReportRailStage.NONE, status: ClassReportStatus.DRAFT, narrative: null }],
    ]);
    const rows = monthRailRows("2026-11", stands, new Date(2026, 10, 15));
    const by = (month: string) => rows.find((row) => row.month === month)!;

    expect(rows).toHaveLength(12);
    expect([by("2026-09").word, by("2026-09").stages]).toEqual(["Approved", [StageLevel.FULL]]);
    expect([by("2026-10").word, by("2026-10").stages]).toEqual(["Editor Review", [StageLevel.HALF]]);
    expect([by("2026-08").word, by("2026-08").stages]).toEqual(["Draft", [StageLevel.NONE]]);
    expect([by("2026-07").word, by("2026-07").stages]).toEqual(["Open", [StageLevel.NONE]]);
  });
});

describe("what is still to write of the monthly report", () => {
  const overview = {
    month: "2026-11",
    status: "DRAFT",
    subjects: [{ id: "s2", name: "Science" }, { id: "s1", name: "Art" }],
    students: [
      { id: "a", full_name: "Ana", nick_name: "Ana", homeroom: ReportProgress.DONE, subjects: { s1: ReportProgress.DONE, s2: ReportProgress.DONE } },
      { id: "b", full_name: "Budi", nick_name: "Budi", homeroom: ReportProgress.EMPTY, subjects: { s1: ReportProgress.PARTIAL, s2: ReportProgress.DONE } },
      { id: "c", full_name: "Citra", nick_name: "Citra", homeroom: ReportProgress.DONE, subjects: { s1: ReportProgress.DONE, s2: ReportProgress.EMPTY } },
    ],
  } as never;

  it("lists each student who is not done with the subjects and the homeroom parts that are not, and leaves out who is done", () => {
    expect(notReadyRows(overview)).toEqual([
      { id: "b", name: "Budi", missing: ["Art", "Homeroom Parts"] },
      { id: "c", name: "Citra", missing: ["Science"] },
    ]);
  });

  it("needs a subject while the highlight is empty or an objective has no level", () => {
    const objectives = [{ id: "o1", text: "One" }, { id: "o2", text: "Two" }];
    expect(subjectNeeds({ highlight: "", objectives, levels: { o1: 1, o2: 2 } })).toBe(true);
    expect(subjectNeeds({ highlight: "Good", objectives, levels: { o1: 1 } })).toBe(true);
    expect(subjectNeeds({ highlight: "Good", objectives, levels: { o1: 1, o2: 2 } })).toBe(false);
    expect(subjectNeeds({ highlight: "Good", objectives: [], levels: {} })).toBe(false);
  });
});
