import { describe, expect, it } from "vitest";
import { IepEvidenceState, IepPlanStatus } from "#lib/constants/iep.ts";
import { StageLevel, WeekProgress, weekPanelRow, weekPanelRows } from "#lib/utils/iep-week-panel.ts";
import { iepPlanInfo } from "./iep-fixtures.ts";

const item = (over: { plan_status?: IepPlanStatus; evidence_state?: IepEvidenceState; report?: { id: string; status: string } | null } = {}) => ({
  ...iepPlanInfo({ id: "6e3f0000-0000-4000-8000-0000000000aa", period_start: "2026-11-16", period_end: "2026-11-22", month: "2026-11", week_number: 3 }),
  plan_status: IepPlanStatus.DRAFT,
  goal_count: 1,
  evidence_state: IepEvidenceState.NOT_STARTED,
  report: null,
  units: [],
  ...over,
});
const week = (plan: ReturnType<typeof item> | null) => ({ start: "2026-11-16", end: "2026-11-22", weekNumber: 3, plan });

describe("a week of the panel", () => {
  it("names the week and says in words what each part of it stands at", () => {
    expect(weekPanelRow(week(item())).label).toBe("W3, 16-22 Nov");
    expect(weekPanelRow(week(item())).lines).toEqual(["Plan Draft"]);
    expect(weekPanelRow(week(item({ plan_status: IepPlanStatus.READY }))).lines).toEqual(["Plan Ready", "Evidence Not Started"]);
    expect(weekPanelRow(week(item({ plan_status: IepPlanStatus.READY, evidence_state: IepEvidenceState.DRAFT }))).lines).toEqual(["Plan Ready", "Evidence Draft"]);
    expect(weekPanelRow(week(item({ plan_status: IepPlanStatus.CLOSED, evidence_state: IepEvidenceState.SUBMITTED, report: { id: "r", status: "APPROVED" } }))).lines).toEqual(["Plan Closed", "Evidence Submitted", "Report Approved"]);
  });

  it("gives a plan that is not ready no evidence line, and leaves out a report with a status it does not know", () => {
    expect(weekPanelRow(week(item({ evidence_state: IepEvidenceState.SUBMITTED }))).lines).toEqual(["Plan Draft"]);
    expect(weekPanelRow(week(item({ plan_status: IepPlanStatus.CLOSED, report: { id: "r", status: "SOMETHING" } }))).lines).toEqual(["Plan Closed", "Evidence Not Started"]);
  });

  it("says there is no plan, and has nothing to open", () => {
    const row = weekPanelRow(week(null));

    expect(row.lines).toEqual(["No plan"]);
    expect(row.planId).toBeNull();
    expect(weekPanelRow(week(item())).planId).toBe("6e3f0000-0000-4000-8000-0000000000aa");
  });

  it("puts the whole name of the week and every line in the title, for a reader who does not see the lines", () => {
    expect(weekPanelRow(week(item({ plan_status: IepPlanStatus.READY }))).title).toBe("Week 3, November 2026 | 16 – 22. Plan Ready. Evidence Not Started");
  });

  it("makes a row for each week, in the order it was given", () => {
    expect(weekPanelRows([week(null), week(item())]).map((row) => row.lines[0])).toEqual(["No plan", "Plan Draft"]);
  });
});

describe("the bar and the word of a week", () => {
  const stagesOf = (plan: ReturnType<typeof item> | null) => weekPanelRow(week(plan)).stages;
  const N = StageLevel.NONE;
  const H = StageLevel.HALF;
  const F = StageLevel.FULL;

  it("fills the three stages of the bar as far as each has come", () => {
    expect(stagesOf(null)).toEqual([N, N, N]);
    expect(stagesOf(item())).toEqual([H, N, N]);
    expect(stagesOf(item({ plan_status: IepPlanStatus.READY }))).toEqual([F, N, N]);
    expect(stagesOf(item({ plan_status: IepPlanStatus.READY, evidence_state: IepEvidenceState.DRAFT }))).toEqual([F, H, N]);
    expect(stagesOf(item({ plan_status: IepPlanStatus.CLOSED, evidence_state: IepEvidenceState.SUBMITTED, report: { id: "r", status: "COORDINATOR_REVIEW" } }))).toEqual([F, F, H]);
    expect(stagesOf(item({ plan_status: IepPlanStatus.CLOSED, evidence_state: IepEvidenceState.SUBMITTED, report: { id: "r", status: "APPROVED" } }))).toEqual([F, F, F]);
  });

  it("says one word, the stage the week is at, and how it stands as a whole", () => {
    const row = (over: Parameters<typeof item>[0]) => weekPanelRow(week(item(over)));

    expect([weekPanelRow(week(null)).word, weekPanelRow(week(null)).progress]).toEqual(["No plan", WeekProgress.EMPTY]);
    expect([row({}).word, row({}).progress]).toEqual(["Plan", WeekProgress.GOING]);
    expect(row({ plan_status: IepPlanStatus.READY }).word).toBe("Evidence");
    expect(row({ plan_status: IepPlanStatus.READY, evidence_state: IepEvidenceState.DRAFT }).word).toBe("Evidence");
    expect(row({ plan_status: IepPlanStatus.CLOSED, evidence_state: IepEvidenceState.SUBMITTED }).word).toBe("Report");
    expect(row({ plan_status: IepPlanStatus.CLOSED, evidence_state: IepEvidenceState.SUBMITTED, report: { id: "r", status: "COORDINATOR_REVIEW" } }).word).toBe("Report");
    const done = row({ plan_status: IepPlanStatus.CLOSED, evidence_state: IepEvidenceState.SUBMITTED, report: { id: "r", status: "APPROVED" } });
    expect([done.word, done.progress]).toEqual(["Done", WeekProgress.DONE]);
  });

  it("gives the number of the week for the closed rail", () => {
    expect(weekPanelRow(week(item())).number).toBe("W3");
  });
});
