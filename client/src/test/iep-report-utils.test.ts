import { describe, expect, it } from "vitest";
import { IepReportStatus, IepReportType, IepReviewStage } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import {
  REPORT_STATUS_TONE,
  STUDENT_REPORT_COLUMNS,
  canReviewReports,
  canWriteReports,
  REPORT_EMPTY_LABEL,
  REPORT_TYPE_OPTIONS,
  STUDENT_TYPE_REPORT_COLUMNS,
  parseReportType,
  reportsListHref,
  reportBlocksGenerate,
  periodLabel,
  reportCell,
  reportPeriodOptions,
  reviewStages,
  stageOfStatus,
  goalCount,
  preparedLine,
  reportGoalSections,
  reportSubtitle,
  reportTitle,
  reportWeeksWritten,
  scoreSegments,
  trailLine,
  weekNotes,
} from "#lib/utils/iep-report.ts";
import { validAcademicYear, validSemester } from "./academic-fixtures.ts";
import { reportItem, reportSnapshot } from "./iep-report-fixtures.ts";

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

describe("reports that stand in the way", () => {
  it("blocks building again only while in review, or approved with unchanged evidence", () => {
    expect(reportBlocksGenerate({ status: IepReportStatus.COORDINATOR_REVIEW, is_stale: false })).toBe(true);
    expect(reportBlocksGenerate({ status: IepReportStatus.DIRECTOR_REVIEW, is_stale: true })).toBe(true);
    expect(reportBlocksGenerate({ status: IepReportStatus.APPROVED, is_stale: false })).toBe(true);
    expect(reportBlocksGenerate({ status: IepReportStatus.APPROVED, is_stale: true })).toBe(false);
    expect(reportBlocksGenerate({ status: IepReportStatus.GENERATED, is_stale: false })).toBe(false);
    expect(reportBlocksGenerate({ status: IepReportStatus.REVISION_REQUESTED, is_stale: false })).toBe(false);
  });
});

describe("the list of one type", () => {
  it("has the four types in order, and an empty text for each", () => {
    expect(REPORT_TYPE_OPTIONS.map((option) => option.label)).toEqual(["Weekly", "Monthly", "Mid Semester", "Semester"]);
    expect(Object.values(IepReportType).map((type) => REPORT_EMPTY_LABEL[type])).toEqual(["No weekly reports yet.", "No monthly reports yet.", "No mid semester reports yet.", "No semester reports yet."]);
  });

  it("leaves the Type column out of the student's list, which is one type already", () => {
    expect(STUDENT_TYPE_REPORT_COLUMNS.map((column) => column.key)).toEqual(["period", "status", "shared", "evidence", "updated"]);
  });

  it("reads the type from the address, Weekly when it names none that exists, and writes it back", () => {
    expect(parseReportType("MONTHLY")).toBe(IepReportType.MONTHLY);
    expect(parseReportType("monthly")).toBe(IepReportType.WEEKLY);
    expect(parseReportType(null)).toBe(IepReportType.WEEKLY);
    expect(reportsListHref("abc", IepReportType.MID_SEMESTER)).toBe("/iep/students/abc/reports?report_type=MID_SEMESTER");
  });
});

describe("the words of a report", () => {
  const item = (week: string, score: number, goal = reportSnapshot().goals[0]!.goal_id) => ({ ...reportSnapshot().entries[0]!, entry_id: `e7a10000-0000-4000-8000-0000000000${score}${week.slice(8)}`, week_starting: week, score, goal_id: goal });

  it("titles a report by its type and says what it is about", () => {
    expect(reportTitle(IepReportType.WEEKLY)).toBe("Weekly Report");
    expect(reportTitle(IepReportType.MID_SEMESTER)).toBe("Mid Semester Report");
    expect(reportSubtitle(IepReportType.WEEKLY, "2026-10-26", "2026-11-01")).toBe("Week 4, Oct (26 Oct to 1 Nov 2026)");
    expect(reportSubtitle(IepReportType.MONTHLY, "2026-11-01", "2026-11-30")).toBe("1 Nov to 30 Nov 2026");
  });

  it("says who prepared it, with the update number only from the second version", () => {
    expect(preparedLine("guru-se@dev.local", "2026-11-02T02:00:00.000Z", 1)).toBe("Prepared by guru-se, 2 Nov");
    expect(preparedLine("guru-se@dev.local", "2026-11-02T02:00:00.000Z", 3)).toBe("Prepared by guru-se, 2 Nov, update 3");
  });

  it("counts goals and weeks in the singular and the plural", () => {
    expect(goalCount(1)).toBe("1 goal");
    expect(goalCount(2)).toBe("2 goals");
    expect(weekNotes(1)).toBe("1 week of notes");
    expect(weekNotes(3)).toBe("3 weeks of notes");
  });

  it("makes a section of each goal with evidence, the newest week first and the others kept apart", () => {
    const snapshot = reportSnapshot({ entries: [item("2026-09-07", 2), item("2026-09-21", 5), item("2026-09-14", 3)] });

    const [section] = reportGoalSections(snapshot);

    expect(section!.latest.week_starting).toBe("2026-09-21");
    expect(section!.earlier.map((entry) => entry.week_starting)).toEqual(["2026-09-14", "2026-09-07"]);
    expect(reportWeeksWritten(snapshot)).toBe(3);
    expect(reportGoalSections(reportSnapshot({ entries: [] }))).toEqual([]);
  });
});

describe("the meter and the trail", () => {
  it("fills the segments up to the score, held inside the scale", () => {
    expect(scoreSegments(4, 5)).toEqual([true, true, true, true, false]);
    expect(scoreSegments(9, 3)).toEqual([true, true, true]);
    expect(scoreSegments(-1, 2)).toEqual([false, false]);
  });

  it("writes a step of the review as a plain line, the update number only from the second version", () => {
    expect(trailLine("Sent for review", "guru-se@dev.local", "2026-11-10T07:48:00.000Z", 1)).toBe("Sent for review, guru-se, 10 Nov");
    expect(trailLine("Approved by the coordinator", "ratih@dev.local", "2026-11-11T03:00:00.000Z", 2)).toBe("Approved by the coordinator, ratih, 11 Nov, update 2");
  });
});

describe("labels and lists", () => {
  it("writes a period as its first and last day", () => {
    expect(periodLabel("2026-09-14", "2026-09-20")).toBe("14 Sept to 20 Sept 2026");
  });

  it("gives each cell one value", () => {
    const item = reportItem({ is_stale: true, version_number: 3 });
    expect(STUDENT_REPORT_COLUMNS.map((column) => reportCell(item, column.key))).toEqual(["Weekly", "Week 2, Sept", "", "Not shared", "Needs update", "21 Sept"]);
    expect(reportCell(reportItem(), "evidence")).toBe("-");
    expect(reportCell(reportItem({ published_at: "2026-09-22T03:00:00.000Z" }), "shared")).toContain("22 Sept 2026");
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

  it("writes reports with write only: the coordinator reviews them", () => {
    expect(canWriteReports([Permission.IEP_READ])).toBe(false);
    expect(canWriteReports([Permission.IEP_WRITE])).toBe(true);
    expect(canWriteReports([Permission.IEP_MANAGE])).toBe(false);
  });
});
