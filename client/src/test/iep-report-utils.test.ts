import { describe, expect, it } from "vitest";
import { IepReportStatus, IepReportType, IepReviewStage } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import {
  QUEUE_REPORT_COLUMNS,
  REPORT_STATUS_TONE,
  STUDENT_REPORT_COLUMNS,
  canReviewReports,
  canWriteReports,
  periodLabel,
  reportCell,
  reportPeriodOptions,
  reviewStages,
  stageOfStatus,
} from "#lib/utils/iep-report.ts";
import { validAcademicYear, validSemester } from "./academic-fixtures.ts";
import { reportItem } from "./iep-report-fixtures.ts";

const TODAY = "2026-11-05";
const values = (options: { value: string }[]) => options.map((option) => option.value);

describe("report periods follow the calendar", () => {
  it("offers the recent weeks, this week first", () => {
    const options = reportPeriodOptions(IepReportType.WEEKLY, null, TODAY);
    expect(options).toHaveLength(12);
    expect(options[0]!.value).toBe("2026-11-02");
    expect(options[1]!.value).toBe("2026-10-26");
  });

  it("offers the months from the start of the year to the current one, newest first", () => {
    const options = reportPeriodOptions(IepReportType.MONTHLY, validAcademicYear(), TODAY);
    expect(values(options)).toEqual(["2026-11-01", "2026-10-01", "2026-09-01", "2026-08-01", "2026-07-01"]);
    expect(options[0]!.label).toBe("November 2026");
  });

  it("offers no month without a year", () => {
    expect(reportPeriodOptions(IepReportType.MONTHLY, null, TODAY)).toEqual([]);
  });

  it("offers only the semesters that have started, with their dates", () => {
    const options = reportPeriodOptions(IepReportType.SEMESTER, validAcademicYear(), TODAY);
    expect(values(options)).toEqual(["2026-07-01"]);
    expect(options[0]!.label).toBe("Semester 1: 1 Jul to 30 Dec");
  });

  it("offers a mid semester only when Central sent the mid point, ending there", () => {
    const withHalf = reportPeriodOptions(IepReportType.MID_SEMESTER, validAcademicYear(), TODAY);
    const without = reportPeriodOptions(IepReportType.MID_SEMESTER, validAcademicYear({ semesters: [validSemester({ half_end_date: null })] }), TODAY);

    expect(withHalf.map((option) => option.label)).toEqual(["Mid Semester 1: 1 Jul to 30 Sept"]);
    expect(without).toEqual([]);
  });
});

describe("labels and lists", () => {
  it("writes a period as its first and last day", () => {
    expect(periodLabel("2026-09-14", "2026-09-20")).toBe("14 Sept to 20 Sept 2026");
  });

  it("gives each cell one value", () => {
    const item = reportItem({ is_stale: true, version_number: 3 });
    expect(STUDENT_REPORT_COLUMNS.map((column) => reportCell(item, column.key))).toEqual(["Weekly", "14 Sept to 20 Sept 2026", "", "Not shared", "3", "Out of date", expect.stringContaining("2026")]);
    expect(reportCell(reportItem(), "evidence")).toBe("Up to date");
    expect(reportCell(reportItem({ published_at: "2026-09-22T03:00:00.000Z" }), "shared")).toContain("22 Sept 2026");
  });

  it("puts the student first in the review queue", () => {
    expect(QUEUE_REPORT_COLUMNS.map((column) => column.key)).toEqual(["student", ...STUDENT_REPORT_COLUMNS.map((column) => column.key)]);
  });

  it("colors a status by where the report stands", () => {
    expect(REPORT_STATUS_TONE).toEqual({
      [IepReportStatus.GENERATED]: BadgeTone.NEUTRAL,
      [IepReportStatus.COORDINATOR_REVIEW]: BadgeTone.INFO,
      [IepReportStatus.REVISION_REQUESTED]: BadgeTone.WARNING,
      [IepReportStatus.DIRECTOR_REVIEW]: BadgeTone.INFO,
      [IepReportStatus.APPROVED]: BadgeTone.SUCCESS,
    });
  });

  it("says whose decision a report waits for", () => {
    expect(stageOfStatus(IepReportStatus.COORDINATOR_REVIEW)).toBe(IepReviewStage.COORDINATOR);
    expect(stageOfStatus(IepReportStatus.DIRECTOR_REVIEW)).toBe(IepReviewStage.DIRECTOR);
    expect(stageOfStatus(IepReportStatus.GENERATED)).toBeNull();
    expect(stageOfStatus(IepReportStatus.APPROVED)).toBeNull();
  });
});

describe("who does what", () => {
  it("reviews as coordinator with manage and as director with approve", () => {
    expect(reviewStages([Permission.USE, Permission.IEP_READ])).toEqual([]);
    expect(reviewStages([Permission.IEP_MANAGE])).toEqual([IepReviewStage.COORDINATOR]);
    expect(reviewStages([Permission.IEP_APPROVE])).toEqual([IepReviewStage.DIRECTOR]);
    expect(reviewStages([Permission.IEP_MANAGE, Permission.IEP_APPROVE])).toEqual([IepReviewStage.COORDINATOR, IepReviewStage.DIRECTOR]);
    expect(canReviewReports([Permission.IEP_READ])).toBe(false);
    expect(canReviewReports([Permission.IEP_APPROVE])).toBe(true);
  });

  it("writes reports with write or manage", () => {
    expect(canWriteReports([Permission.IEP_READ])).toBe(false);
    expect(canWriteReports([Permission.IEP_WRITE])).toBe(true);
    expect(canWriteReports([Permission.IEP_MANAGE])).toBe(true);
  });
});
