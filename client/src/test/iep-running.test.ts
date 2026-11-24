import { describe, expect, it } from "vitest";
import { IepRunningText } from "#lib/constants/copy.ts";
import { IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import { monthRows, runningGoals, runningSlots, waitsForWeeks } from "#lib/utils/iep-running.ts";
import { PLAN_ID } from "./iep-fixtures.ts";
import { report, reportItem, reportSnapshot } from "./iep-report-fixtures.ts";

const PLAN = { id: PLAN_ID, period_start: "2026-11-09" };
const weekly = reportItem({ plan_id: PLAN_ID, period_start: "2026-11-09", period_end: "2026-11-15" });
const monthly = reportItem({ id: "c4d10000-0000-4000-8000-0000000000b1", plan_id: null, report_type: IepReportType.MONTHLY, period_start: "2026-11-01", period_end: "2026-11-30" });
const october = reportItem({ id: "c4d10000-0000-4000-8000-0000000000b2", plan_id: null, report_type: IepReportType.MONTHLY, period_start: "2026-10-01", period_end: "2026-10-31" });
const semester = reportItem({ id: "c4d10000-0000-4000-8000-0000000000b3", plan_id: null, report_type: IepReportType.SEMESTER, period_start: "2026-07-13", period_end: "2026-12-18" });
const mid = reportItem({ id: "c4d10000-0000-4000-8000-0000000000b4", plan_id: null, report_type: IepReportType.MID_SEMESTER, period_start: "2026-07-13", period_end: "2026-09-30" });

describe("the reports kept up for a week", () => {
  it("picks the report of the week, of the month it is in, and of the semester, and says This while it is the week of today", () => {
    const slots = runningSlots([october, monthly, semester, weekly], PLAN, true);

    expect(slots.map((slot) => [slot.title, slot.item?.id ?? null])).toEqual([
      [IepRunningText.THIS_WEEK, weekly.id],
      [IepRunningText.THIS_MONTH, monthly.id],
      [IepRunningText.THIS_SEMESTER, semester.id],
    ]);
    expect(runningSlots([], PLAN, false).map((slot) => slot.title)).toEqual([IepRunningText.WEEK, IepRunningText.MONTH, IepRunningText.SEMESTER]);
  });

  it("shows the mid semester only when the week is in its days and the report exists", () => {
    expect(runningSlots([semester], PLAN, true).some((slot) => slot.type === IepReportType.MID_SEMESTER)).toBe(false);
    expect(runningSlots([mid, semester], { id: PLAN_ID, period_start: "2026-09-14" }, true).some((slot) => slot.type === IepReportType.MID_SEMESTER)).toBe(true);
    expect(runningSlots([mid, semester], PLAN, true).some((slot) => slot.type === IepReportType.MID_SEMESTER)).toBe(false);
  });

  it("says no report for a period that has none, never the report of another", () => {
    const slots = runningSlots([october], PLAN, true);
    expect(slots.map((slot) => slot.item)).toEqual([null, null, null]);
  });
});

describe("what a card reads of a report", () => {
  it("gives each goal its latest outcome, its status and the weeks behind it", () => {
    const first = reportSnapshot().entries[0]!;
    const snapshot = reportSnapshot({
      goals: [{ ...reportSnapshot().goals[0]!, status: "ACHIEVED", evidence_count: 2 }],
      entries: [first, { ...first, entry_id: "e7a10000-0000-4000-8000-000000000002", week_starting: "2026-09-21", response_outcome: "Greeted three classmates" }],
    });

    const goals = runningGoals(report({ current: { ...report().current, snapshot } }));

    expect(goals).toEqual([{ id: first.goal_id, number: 1, title: "Greets a classmate by name", achieved: true, progress: "Greeted three classmates", weeks: 2, scores: [{ week: "2026-09-14", score: 4 }, { week: "2026-09-21", score: 4 }] }]);
  });

  it("numbers a goal as the report does, and in the order it holds them for a report made before the numbers", () => {
    const first = reportSnapshot().goals[0]!;
    const snapshot = reportSnapshot({ goals: [{ ...first, goal_number: 4 }, { ...first, goal_id: "9a000000-0000-4000-8000-000000000009" }] });

    expect(runningGoals(report({ current: { ...report().current, snapshot } })).map((goal) => goal.number)).toEqual([4, 2]);
  });

  it("waits for the weekly reports of its weeks only for a summary nobody has sent that cannot be sent yet, and not for the last day", () => {
    const summary = (over = {}) => report({ plan_id: null, can_submit: false, ...over });
    expect(waitsForWeeks(summary({ status: IepReportStatus.GENERATED }))).toBe(true);
    expect(waitsForWeeks(summary({ status: IepReportStatus.REVISION_REQUESTED }))).toBe(true);
    expect(waitsForWeeks(summary({ status: IepReportStatus.GENERATED, can_submit: true }))).toBe(false);
    expect(waitsForWeeks(summary({ status: IepReportStatus.GENERATED, is_stale: true }))).toBe(false);
    expect(waitsForWeeks(summary({ status: IepReportStatus.COORDINATOR_REVIEW }))).toBe(false);
    expect(waitsForWeeks(report({ plan_id: "9c2d0000-0000-4000-8000-000000000001", can_submit: false, status: IepReportStatus.GENERATED }))).toBe(false);
    expect(waitsForWeeks(null)).toBe(false);
  });

  it("lists the months of the school year with the monthly report each has, none where there is none", () => {
    const calendar = [{ month: "2026-11" }, { month: "2026-10" }, { month: "2026-10" }, { month: "2026-09" }];

    expect(monthRows(calendar, [monthly, october, weekly]).map((row) => [row.label, row.item?.id ?? null])).toEqual([
      ["September 2026", null],
      ["October 2026", october.id],
      ["November 2026", monthly.id],
    ]);
  });

  it("leaves out the months still to come that have no report, and keeps one that has", () => {
    const calendar = [{ month: "2026-09" }, { month: "2026-10" }, { month: "2026-11" }, { month: "2026-12" }];

    expect(monthRows(calendar, [], "2026-10-15").map((row) => row.label)).toEqual(["September 2026", "October 2026"]);
    expect(monthRows(calendar, [{ ...monthly, period_start: "2026-12-01" }], "2026-10-15").map((row) => row.label)).toEqual(["September 2026", "October 2026", "December 2026"]);
  });
});
