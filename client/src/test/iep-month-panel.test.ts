import { describe, expect, it } from "vitest";
import { IepReportStatus } from "#lib/constants/iep.ts";
import { monthPanelRow } from "#lib/utils/iep-month-panel.ts";
import { StageLevel } from "#lib/utils/iep-week-panel.ts";
import { reportItem } from "./iep-report-fixtures.ts";

const WEEKS = ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"];
const calendar = WEEKS.map((start, index) => ({ month: "2026-11", start_date: start, end_date: start, week_number: index + 1 })) as never;
const plansWith = (statuses: (IepReportStatus | null)[]) =>
  [{ id: "p", month: "2026-11", period_start: "2026-11-01", period_end: "2026-11-30", units: WEEKS.map((week, index) => ({ week_starting: week, report: statuses[index] ? { id: `r${index}`, status: statuses[index] } : null })) }] as never;
const row = (item = null as ReturnType<typeof reportItem> | null) => ({ month: "2026-11", label: "November 2026", item });
const TODAY = "2026-12-01";

describe("the month in the card of months", () => {
  it("says no plan for a month the student has no plan for, and not started for one that has a plan and no report yet", () => {
    expect(monthPanelRow(row(), calendar, [], TODAY)).toMatchObject({ word: "No Plan", hasPlan: false });
    expect(monthPanelRow(row(), calendar, plansWith([null, null, null, null]), TODAY)).toMatchObject({ word: "Not Started", hasPlan: true });
  });

  it("counts the weeks that are approved while the month is on its way, with a mark for each week and one for the report", () => {
    const panel = monthPanelRow(row(reportItem({ status: IepReportStatus.GENERATED })), calendar, plansWith([IepReportStatus.APPROVED, IepReportStatus.APPROVED, IepReportStatus.COORDINATOR_REVIEW, null]), TODAY);

    expect(panel.word).toBe("In Progress 2/4");
    expect(panel.stages).toEqual([StageLevel.FULL, StageLevel.FULL, StageLevel.HALF, StageLevel.NONE, StageLevel.HALF]);
    expect(panel.title).toContain("2/4");
  });

  it("is ready to send once every week is approved and the report waits to go to the coordinator", () => {
    const all = plansWith([IepReportStatus.APPROVED, IepReportStatus.APPROVED, IepReportStatus.APPROVED, IepReportStatus.APPROVED]);

    expect(monthPanelRow(row(reportItem({ status: IepReportStatus.GENERATED })), calendar, all, TODAY).word).toBe("Ready to Send");
    expect(monthPanelRow(row(reportItem({ status: IepReportStatus.REVISION_REQUESTED })), calendar, all, TODAY).word).toBe("Revision Requested");
  });

  it("says where the report is in review, approved, and sent to the guardians", () => {
    const all = plansWith([IepReportStatus.APPROVED, IepReportStatus.APPROVED, IepReportStatus.APPROVED, IepReportStatus.APPROVED]);

    expect(monthPanelRow(row(reportItem({ status: IepReportStatus.COORDINATOR_REVIEW })), calendar, all, TODAY).word).toBe("Coordinator Review");
    expect(monthPanelRow(row(reportItem({ status: IepReportStatus.DIRECTOR_REVIEW })), calendar, all, TODAY).word).toBe("Principal Review");
    expect(monthPanelRow(row(reportItem({ status: IepReportStatus.APPROVED })), calendar, all, TODAY)).toMatchObject({ word: "Approved", stages: [...Array(4).fill(StageLevel.FULL), StageLevel.FULL] });
    expect(monthPanelRow(row(reportItem({ status: IepReportStatus.APPROVED, published_at: "2026-12-01T00:00:00.000Z" })), calendar, all, TODAY).word).toBe("Sent");
  });
});
