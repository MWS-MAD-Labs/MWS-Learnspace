import { describe, expect, it } from "vitest";
import { IepCoverageStatus, IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import { canGenerateAnyway, canGenerateRow, canGenerateWeek, coverageCounts, notCounted, notCountedLabel, owedLabel, periodInProgress, weeksCell, type PeriodRow } from "#lib/utils/iep-period.ts";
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
    expect(owedLabel(coverageWeek("2026-09-14", S.DRAFT))).toBe("Week 2, Sept (Draft)");
    expect(owedLabel(coverageWeek("2026-09-28", S.MISSING))).toBe("Week 4, Sept (Not written)");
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

describe("the weeks of a period that are not counted", () => {
  const week = (start: string, status: IepCoverageStatus, note: string | null = null) => ({ week_starting: start, status, note });

  it("lists the weeks that are not asked for, and leaves the written and the owed ones out", () => {
    const weeks = [week("2026-10-05", IepCoverageStatus.SUBMITTED), week("2026-10-12", IepCoverageStatus.MISSING), week("2026-10-19", IepCoverageStatus.UPCOMING), week("2026-10-26", IepCoverageStatus.EXCUSED)];
    expect(notCounted(coverage(IepReportType.MONTHLY, "2026-10-01", { weeks })).map((item) => item.week_starting)).toEqual(["2026-10-19", "2026-10-26"]);
    expect(notCounted(null)).toEqual([]);
  });

  it("gives the reason of a week, and the name of the holiday", () => {
    expect(notCountedLabel(week("2026-09-14", IepCoverageStatus.HOLIDAY, "Break"))).toBe("Week 2, Sept (School holiday, Break)");
    expect(notCountedLabel(week("2026-09-14", IepCoverageStatus.HOLIDAY, "Break"), true)).toBe("Week 2, September 2026 (14 Sept to 20 Sept), School holiday, Break");
    expect(notCountedLabel(week("2026-09-07", IepCoverageStatus.NOT_READY))).toBe("Week 1, Sept (Before plan ready)");
  });

  it("does not count a week that has not started as submitted or owed", () => {
    const counts = coverageCounts(coverage(IepReportType.MONTHLY, "2026-11-01", { weeks: [week("2026-11-02", IepCoverageStatus.SUBMITTED), week("2026-11-09", IepCoverageStatus.UPCOMING)] }));
    expect(counts).toMatchObject({ asked: 1, submitted: 1, owed: [] });
  });

  it("is in progress until the period ended", () => {
    expect(periodInProgress(coverage(IepReportType.MONTHLY, "2026-11-01", { period_ended: false }))).toBe(true);
    expect(periodInProgress(coverage(IepReportType.MONTHLY, "2026-10-01"))).toBe(false);
    expect(periodInProgress(null)).toBe(false);
  });
});

describe("going on before every week was written", () => {
  const late = row({ coverage: coverage(IepReportType.MONTHLY, "2026-09-01", { period_ended: true, weeks: [coverageWeek("2026-09-07", S.SUBMITTED), coverageWeek("2026-09-14", S.MISSING)] }) });

  it("is for a coordinator, once the period is over, with a week written and one owed", () => {
    expect(canGenerateAnyway(late, true)).toBe(true);
    expect(canGenerateAnyway(late, false)).toBe(false);
  });

  it("is not offered while the period runs, when nothing is owed, or when no week was written", () => {
    const weeks = late.coverage!.weeks;
    expect(canGenerateAnyway(row({ coverage: coverage(IepReportType.MONTHLY, "2026-09-01", { period_ended: false, weeks }) }), true)).toBe(false);
    expect(canGenerateAnyway(row({ coverage: coverage(IepReportType.MONTHLY, "2026-09-01", { period_ended: true, weeks: [coverageWeek("2026-09-07", S.SUBMITTED)] }) }), true)).toBe(false);
    expect(canGenerateAnyway(row({ coverage: coverage(IepReportType.MONTHLY, "2026-09-01", { period_ended: true, weeks: [coverageWeek("2026-09-14", S.MISSING)] }) }), true)).toBe(false);
    expect(canGenerateAnyway(row({ coverage: null }), true)).toBe(false);
  });

  it("is not offered over a report in review, or one that is up to date, but over one that is out of date", () => {
    expect(canGenerateAnyway({ ...late, report: reportItem({ status: IepReportStatus.COORDINATOR_REVIEW, is_stale: true }) }, true)).toBe(false);
    expect(canGenerateAnyway({ ...late, report: reportItem({ status: IepReportStatus.GENERATED }) }, true)).toBe(false);
    expect(canGenerateAnyway({ ...late, report: reportItem({ status: IepReportStatus.GENERATED, is_stale: true }) }, true)).toBe(true);
  });
});
