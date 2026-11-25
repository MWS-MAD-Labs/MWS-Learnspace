import { describe, expect, it } from "vitest";
import { IepEvidenceState } from "#lib/constants/iep.ts";
import { monthLabelParts, monthSectionItems, planSectionItems, weeklySectionItems } from "#lib/utils/iep-sections.ts";
import { evidenceEntry, evidenceWeek } from "./iep-evidence-fixtures.ts";

describe("the sections of a document beside its page", () => {
  it("ticks the goals once there is evidence, the notes once they are complete, the versions once the week was saved", () => {
    const empty = weeklySectionItems({ evidence: evidenceWeek(), attachments: 0, withReport: false, reportMade: false });
    expect(empty.map((item) => [item.number, item.filled])).toEqual([[1, false], [2, false], [3, false], [4, false]]);

    const written = evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry()], strengths: "Warm", challenges: "A reminder", home_school_points: ["Practise"] });
    expect(weeklySectionItems({ evidence: written, attachments: 1, withReport: false, reportMade: false }).map((item) => item.filled)).toEqual([true, true, true, true]);
  });

  it("leaves the notes out for a week with no school, adds the report only where it is shown, and lists nothing before the week is read", () => {
    const off = weeklySectionItems({ evidence: evidenceWeek({ no_school: true }), attachments: 0, withReport: true, reportMade: true });
    expect(off.map((item) => item.label)).toEqual(["Goals and Evidence", "Attachments", "Versions", "Weekly Report"]);
    expect(weeklySectionItems({ evidence: null, attachments: 0, withReport: true, reportMade: true })).toEqual([]);
  });

  it("numbers the seven sections of the month in order, with the narrative ticked only when it is written", () => {
    const items = monthSectionItems({ goals: 2, notes: 0, narrative: false, weeksReported: true, reported: true });
    expect(items.map((item) => [item.number, item.filled])).toEqual([[1, true], [2, true], [3, true], [4, false], [5, false], [6, true], [7, true]]);
  });

  it("numbers the sections of the plan by what is shown: the notes only when the coordinator wrote some", () => {
    expect(planSectionItems({ context: true, notes: 0, goals: 0 }).map((item) => [item.number, item.label, item.filled])).toEqual([[1, "Learning Context", true], [2, "Goals", false]]);
    expect(planSectionItems({ context: false, notes: 2, goals: 3 }).map((item) => [item.number, item.label, item.filled])).toEqual([[1, "Learning Context", false], [2, "Notes on the Plan", true], [3, "Goals", true]]);
  });

  it("splits a month label into the month and the year", () => {
    expect(monthLabelParts("November 2026")).toEqual({ name: "November", year: "2026" });
    expect(monthLabelParts("")).toEqual({ name: "", year: "" });
  });
});
