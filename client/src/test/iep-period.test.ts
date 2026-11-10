import { describe, expect, it } from "vitest";
import { IepCoverageStatus, IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import { canGenerateRow, canGenerateWeek, coverageCounts, owedLabel, weeksCell, type PeriodRow } from "#lib/utils/iep-period.ts";
import { coverage, coverageWeek, reportItem } from "./iep-report-fixtures.ts";

const S = IepCoverageStatus;
const mixed = coverage(IepReportType.MONTHLY, "2026-09-01", {
  weeks: [coverageWeek("2026-09-07", S.SUBMITTED), coverageWeek("2026-09-14", S.DRAFT), coverageWeek("2026-09-21", S.HOLIDAY, "Break"), coverageWeek("2026-09-28", S.MISSING), coverageWeek("2026-08-31", S.EXCUSED), coverageWeek("2026-08-24", S.NOT_READY), coverageWeek("2026-08-17", S.NO_GOAL)],
});
const row = (over: Partial<PeriodRow> = {}): PeriodRow => ({ start: "2026-09-01", label: "September 2026", coverage: coverage(IepReportType.MONTHLY, "2026-09-01", { complete: true }), report: null, ...over });

describe("what a period asks for", () => {
  it("counts only the weeks that are written or owed, and lists the ones still needed", () => {
    const counts = coverageCounts(mixed);

    expect(counts.asked).toBe(3);
    expect(counts.submitted).toBe(1);
    expect(counts.owed.map((week) => week.week_starting)).toEqual(["2026-09-14", "2026-09-28"]);
  });

  it("writes the weeks as submitted of asked, and a dash when nothing is asked or nothing is known", () => {
    expect(weeksCell(mixed)).toBe("1 of 3");
    expect(weeksCell(coverage(IepReportType.MONTHLY, "2026-09-01", { weeks: [coverageWeek("2026-09-21", S.HOLIDAY)] }))).toBe("-");
    expect(weeksCell(null)).toBe("-");
  });

  it("says of a week still needed whether it was started", () => {
    expect(owedLabel(coverageWeek("2026-09-14", S.DRAFT))).toBe("Week 2, September 2026 (14 Sept to 20 Sept): Draft, not submitted");
    expect(owedLabel(coverageWeek("2026-09-28", S.MISSING))).toBe("Week 4, September 2026 (28 Sept to 4 Oct): Not written");
  });
});

describe("when a report can be built", () => {
  it("needs a complete period and someone who writes", () => {
    expect(canGenerateRow(row(), true)).toBe(true);
    expect(canGenerateRow(row(), false)).toBe(false);
    expect(canGenerateRow(row({ coverage: mixed }), true)).toBe(false);
    expect(canGenerateRow(row({ coverage: null }), true)).toBe(false);
  });

  it("builds again unless the report is in review or approved with unchanged evidence", () => {
    expect(canGenerateRow(row({ report: reportItem({ status: IepReportStatus.GENERATED, is_stale: true }) }), true)).toBe(true);
    expect(canGenerateRow(row({ report: reportItem({ status: IepReportStatus.REVISION_REQUESTED, is_stale: true }) }), true)).toBe(true);
    expect(canGenerateRow(row({ report: reportItem({ status: IepReportStatus.APPROVED, is_stale: true }) }), true)).toBe(true);
    expect(canGenerateRow(row({ report: reportItem({ status: IepReportStatus.COORDINATOR_REVIEW, is_stale: true }) }), true)).toBe(false);
  });

  it("does not build again while nothing changed", () => {
    expect(canGenerateRow(row({ report: reportItem({ status: IepReportStatus.GENERATED }) }), true)).toBe(false);
    expect(canGenerateRow(row({ report: reportItem({ status: IepReportStatus.REVISION_REQUESTED }) }), true)).toBe(false);
    expect(canGenerateRow(row({ report: reportItem({ status: IepReportStatus.APPROVED }) }), true)).toBe(false);
  });

  it("builds a weekly report only from a submitted week", () => {
    expect(canGenerateWeek(null, true, true)).toBe(true);
    expect(canGenerateWeek(null, false, true)).toBe(false);
    expect(canGenerateWeek(null, true, false)).toBe(false);
    expect(canGenerateWeek(reportItem({ status: IepReportStatus.APPROVED }), true, true)).toBe(false);
    expect(canGenerateWeek(reportItem({ status: IepReportStatus.GENERATED }), true, true)).toBe(false);
    expect(canGenerateWeek(reportItem({ status: IepReportStatus.GENERATED, is_stale: true }), true, true)).toBe(true);
  });
});
