import { describe, expect, it } from "vitest";
import { Permission } from "#lib/constants/permissions.ts";
import { OverviewSection, overviewSections } from "#lib/utils/class-overview.ts";

describe("the parts of the Overview of a class", () => {
  it("are the attendance for everyone, the reports for whoever reads them, and the interventions for whoever reads MTSS", () => {
    expect(overviewSections([Permission.USE])).toEqual([OverviewSection.ATTENDANCE]);
    expect(overviewSections([Permission.USE, Permission.REPORT_WRITE])).toEqual([OverviewSection.ATTENDANCE]);
    expect(overviewSections([Permission.USE, Permission.REPORT_READ])).toEqual([OverviewSection.ATTENTION, OverviewSection.REPORTS, OverviewSection.MONTHLY_REPORT, OverviewSection.ATTENDANCE]);
    expect(overviewSections([Permission.USE, Permission.MTSS_READ])).toEqual([OverviewSection.ATTENTION, OverviewSection.ATTENDANCE, OverviewSection.INTERVENTIONS]);
    expect(overviewSections([Permission.USE, Permission.REPORT_READ, Permission.MTSS_READ])).toEqual([OverviewSection.ATTENTION, OverviewSection.REPORTS, OverviewSection.MONTHLY_REPORT, OverviewSection.ATTENDANCE, OverviewSection.INTERVENTIONS]);
  });
});
