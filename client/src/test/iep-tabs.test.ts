import { describe, expect, it } from "vitest";
import { IepProgramTabLabel } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { canOpenNarrativeTexts, visibleIepTabs } from "#lib/utils/iep-tabs.ts";
import { reportItem } from "./iep-report-fixtures.ts";
import { NarrativeView, filterByName, parseKind, parseView, periodRailRows, pickPeriod } from "#lib/utils/iep-period-reports.ts";

const labels = (permissions: string[]) => visibleIepTabs(permissions).map((tab) => tab.label);

describe("the tabs of the IEP page", () => {
  it.each([
    ["a person with no part in the IEP", [Permission.USE]],
    ["a teacher of classes", [Permission.USE, Permission.REPORT_READ]],
  ])("shows no tab to %s", (_who, permissions) => {
    expect(labels(permissions)).toEqual([]);
  });

  it.each([
    ["a reader", [Permission.USE, Permission.IEP_READ]],
  ])("shows the overview, the students, the narrative and a list of each kind of report to %s", (_who, permissions) => {
    expect(labels(permissions)).toEqual([IepProgramTabLabel.OVERVIEW, IepProgramTabLabel.STUDENTS, IepProgramTabLabel.NARRATIVE, IepProgramTabLabel.WEEKLY, IepProgramTabLabel.MONTHLY, IepProgramTabLabel.MID_SEMESTER, IepProgramTabLabel.SEMESTER]);
    expect(visibleIepTabs(permissions).map((tab) => tab.href)).toEqual(["/iep", "/iep/students", "/iep/narrative", "/iep/weekly", "/iep/monthly", "/iep/mid-semester", "/iep/semester"]);
  });

  it("shows the Plan tab, after the students, to the coordinator, who decides on the plans of the week", () => {
    const manager = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
    expect(labels(manager)).toContain(IepProgramTabLabel.PLAN);
    expect(visibleIepTabs(manager)[2]!.href).toBe("/iep/plan");
  });

  it("shows the Plan tab, after the students, to the SE teacher", () => {
    const writer = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
    expect(labels(writer)).toEqual([IepProgramTabLabel.OVERVIEW, IepProgramTabLabel.STUDENTS, IepProgramTabLabel.PLAN, IepProgramTabLabel.NARRATIVE, IepProgramTabLabel.WEEKLY, IepProgramTabLabel.MONTHLY, IepProgramTabLabel.MID_SEMESTER, IepProgramTabLabel.SEMESTER]);
    expect(visibleIepTabs(writer)[2]!.href).toBe("/iep/plan");
    expect(labels([Permission.USE, Permission.IEP_READ])).not.toContain(IepProgramTabLabel.PLAN);
  });

  it("opens the Narrative Texts for those who write the IEP only", () => {
    expect(canOpenNarrativeTexts([Permission.IEP_READ, Permission.IEP_WRITE])).toBe(true);
    expect(canOpenNarrativeTexts([Permission.IEP_READ, Permission.IEP_MANAGE])).toBe(false);
  });

  it("makes a row of the card of periods for each period, and finds students by part of the name", () => {
    expect(periodRailRows([{ period_start: "2026-11-01", period_end: "2026-11-30" }])).toMatchObject([{ month: "2026-11-01", hasPlan: true, stages: [] }]);
    const items = [reportItem({ student: { id: "a", full_name: "Alya Putri" } }), reportItem({ student: { id: "b", full_name: "Budi" } })];
    expect(filterByName(items, " AL ").map((item) => item.student.full_name)).toEqual(["Alya Putri"]);
    expect(filterByName(items, "")).toHaveLength(2);
  });

  it("reads the view of the Narrative tab: the awaiting list only exists for a reviewer", () => {
    expect(parseView("awaiting", true)).toBe(NarrativeView.AWAITING);
    expect(parseView("awaiting", false)).toBe(NarrativeView.PERIOD);
    expect(parseView(null, true)).toBe(NarrativeView.PERIOD);
  });

  it("reads the kind of the address and picks the period asked for, else the newest", () => {
    expect(parseKind("SEMESTER")).toBe("SEMESTER");
    expect(parseKind("nope")).toBe("WEEKLY");
    const periods = [{ period_start: "2026-11-01" }, { period_start: "2026-10-01" }];
    expect(pickPeriod(periods, "2026-10-01")).toBe("2026-10-01");
    expect(pickPeriod(periods, "2000-01-01")).toBe("2026-11-01");
    expect(pickPeriod([], null)).toBe("");
  });
});
