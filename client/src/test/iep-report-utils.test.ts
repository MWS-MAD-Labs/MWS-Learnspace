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
  periodLabel,
  reportCell,
  reviewStages,
  stageOfStatus,
  goalCount,
  preparedLine,
  reportGoalGroups,
  reportGoalSections,
  reportSubtitle,
  reportTitle,
  reportWeekNotes,
  scoreTone,
  reportWeeksWritten,
  scoreSegments,
  trailLine,
  weekNotes,
} from "#lib/utils/iep-report.ts";
import { reportItem, reportSnapshot } from "./iep-report-fixtures.ts";



describe("the list of one type", () => {
  it("has the four types in order, and an empty text for each", () => {
    expect(REPORT_TYPE_OPTIONS.map((option) => option.label)).toEqual(["Weekly", "Monthly", "Mid Semester", "Semester"]);
    expect(Object.values(IepReportType).map((type) => REPORT_EMPTY_LABEL[type])).toEqual(["No weekly reports yet.", "No monthly reports yet.", "No mid semester reports yet.", "No semester reports yet."]);
  });

  it("leaves the Type column out of the student's list, which is one type already", () => {
    expect(STUDENT_TYPE_REPORT_COLUMNS.map((column) => column.key)).toEqual(["period", "status", "shared", "evidence", "updated"]);
  });

  it("reads the type from the address, Weekly when it names none that exists, and writes it back", () => {
    expect(parseReportType("SEMESTER")).toBe(IepReportType.SEMESTER);
    expect(parseReportType("semester")).toBe(IepReportType.WEEKLY);
    expect(parseReportType(null)).toBe(IepReportType.WEEKLY);
    expect(reportsListHref("abc", IepReportType.MID_SEMESTER)).toBe("/iep/students/abc/reports?report_type=MID_SEMESTER");
  });
});

describe("the words of a report", () => {
  const item = (week: string, score: number, goal = reportSnapshot().goals[0]!.goal_id) => ({ ...reportSnapshot().entries[0]!, entry_id: `e7a10000-0000-4000-8000-0000000000${score}${week.slice(8)}`, week_starting: week, score, goal_id: goal });

  it("titles a report by its type and says what it is about", () => {
    expect(reportTitle(IepReportType.WEEKLY)).toBe("Weekly Report");
    expect(reportTitle(IepReportType.MID_SEMESTER)).toBe("Mid Semester Report");
    expect(reportSubtitle("2026-11-01", "2026-11-30")).toBe("1 Nov to 30 Nov 2026");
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

describe("the goals of a report under the long term goal", () => {
  const LONG_ONE = { id: "a1b10000-0000-4000-8000-000000000001", number: "1", area: "Area Membaca", statement: "Reads a text alone" };
  const LONG_TWO = { id: "a1b10000-0000-4000-8000-000000000002", number: "2", area: "Area Kognitif", statement: "Follows steps" };
  const goalOf = (id: string, over: object = {}) => ({ ...reportSnapshot().goals[0]!, goal_id: id, ...over });
  const entryOf = (id: string) => ({ ...reportSnapshot().entries[0]!, entry_id: `${id}-e`, goal_id: id });
  const sectionsOf = (goals: ReturnType<typeof goalOf>[]) => reportGoalSections(reportSnapshot({ goals, entries: goals.map((goal) => entryOf(goal.goal_id)) }));

  it("is one group with no long term goal for a report none of whose goals follows a short term goal", () => {
    const groups = reportGoalGroups(sectionsOf([goalOf("b1b10000-0000-4000-8000-000000000001"), goalOf("b1b10000-0000-4000-8000-000000000002")]));

    expect(groups).toHaveLength(1);
    expect(groups[0]!.long).toBeNull();
    expect(groups[0]!.sections).toHaveLength(2);
  });

  it("groups the goals by their long term goal in the order of the IEP, the goals under none last", () => {
    const [a, b, c, d] = ["b1b10000-0000-4000-8000-000000000001", "b1b10000-0000-4000-8000-000000000002", "b1b10000-0000-4000-8000-000000000003", "b1b10000-0000-4000-8000-000000000004"] as const;
    const groups = reportGoalGroups(sectionsOf([goalOf(a, { long_goal: LONG_TWO }), goalOf(b, { long_goal: LONG_ONE }), goalOf(c), goalOf(d, { long_goal: LONG_TWO })]));

    expect(groups.map((group) => [group.long?.number ?? null, group.sections.map((section) => section.goal.goal_id)])).toEqual([["1", [b]], ["2", [a, d]], [null, [c]]]);
  });

  it("orders ten long term goals by number, not by letters", () => {
    const ids = Array.from({ length: 10 }, (_, i) => `b1b10000-0000-4000-8000-0000000000${String(i + 10)}`);
    const goals = ids.map((id, i) => goalOf(id, { long_goal: { ...LONG_ONE, id: `a1b10000-0000-4000-8000-0000000000${String(i + 10)}`, number: String(10 - i) } }));

    expect(reportGoalGroups(sectionsOf(goals)).map((group) => group.long!.number)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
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
    expect(STUDENT_REPORT_COLUMNS.map((column) => reportCell(item, column.key))).toEqual(["Weekly", "14 Sept to 20 Sept 2026", "", "Not shared", "Needs update", "21 Sept"]);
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

describe("the notes of the weeks of a report", () => {
  it("lists the notes of the weeks, the newest first", () => {
    const first = reportSnapshot().week_notes![0]!;
    const snapshot = reportSnapshot({ period_start: "2026-09-01", period_end: "2026-09-30", week_notes: [{ ...first, week_starting: "2026-09-07", strengths: "Early" }, { ...first, week_starting: "2026-09-21", strengths: "Late" }] });

    expect(reportWeekNotes(snapshot).map((week) => week.strengths)).toEqual(["Late", "Early"]);
  });

  it("leaves out a week that starts outside the days of the report", () => {
    const first = reportSnapshot().week_notes![0]!;
    const snapshot = reportSnapshot({ period_start: "2026-11-01", period_end: "2026-11-30", week_notes: [{ ...first, week_starting: "2026-10-26", strengths: "October" }, { ...first, week_starting: "2026-11-02", strengths: "November" }] });

    expect(reportWeekNotes(snapshot).map((week) => week.strengths)).toEqual(["November"]);
  });

  it("reads the notes of a report made before they were written once for the week from its entries, one for each week, as points", () => {
    const entry = reportSnapshot().entries[0]!;
    const old = reportSnapshot({
      week_notes: undefined,
      entries: [
        { ...entry, week_starting: "2026-09-07", strengths: "Warm", support_needs: "A reminder", home_school_connection: "Practise\n\nRead together" },
        { ...entry, entry_id: "e7a10000-0000-4000-8000-000000000002", week_starting: "2026-09-07", strengths: "Other goal", support_needs: "Other", home_school_connection: "Other" },
      ],
    });

    expect(reportWeekNotes(old)).toEqual([{ week_starting: "2026-09-07", strengths: "Warm", challenges: "A reminder", special_note: null, home_school_points: ["Practise", "Read together"] }]);
  });

  it("has no notes for a report with none written", () => {
    expect(reportWeekNotes(reportSnapshot({ week_notes: undefined }))).toEqual([]);
  });
});

describe("the tone of the name of a score", () => {
  it("is grey at the lowest score, blue on the way and green once it is held", () => {
    expect([1, 2, 3, 4, 5].map(scoreTone)).toEqual([BadgeTone.NEUTRAL, BadgeTone.INFO, BadgeTone.INFO, BadgeTone.SUCCESS, BadgeTone.SUCCESS]);
  });
});
