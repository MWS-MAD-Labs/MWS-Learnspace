import { describe, expect, it, vi } from "vitest";
import { iepReportPath, iepReportNarrativePath, iepStudentReportsPath } from "#lib/constants/api.ts";
import { IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import { draftGoalNote, midApproved, midGoalRows, midMonths } from "#lib/utils/iep-mid.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { GOAL_ID, IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { report, reportItem, reportSnapshot } from "./iep-report-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { IepMidSemesterState } = await import("#lib/stores/iep-mid-semester.svelte.ts");

const MID_ID = "c4d10000-0000-4000-8000-0000000000b1";
const base = reportSnapshot().entries[0]!;
const entry = (week: string, score: number, outcome: string) => ({ ...base, entry_id: `e7a10000-0000-4000-8000-${week.replaceAll("-", "").slice(2).padStart(12, "0")}`, week_starting: week, goal_id: GOAL_ID, score, strategy_support: "Picture cards\nA short routine", response_outcome: outcome });
const snapshot = reportSnapshot({ report_type: IepReportType.MID_SEMESTER, period_start: "2026-07-01", period_end: "2026-09-30", entries: [entry("2026-07-13", 2, "Needed help"), entry("2026-07-20", 3, "Greeted one"), entry("2026-08-10", 4, "Greeted two"), entry("2026-09-14", 5, "Greeted three")], week_notes: [] });

describe("the goals of the mid semester", () => {
  it("reads the score of each month as the one of the last week the goal was written in it", () => {
    const [row] = midGoalRows(snapshot);

    expect(row!.byMonth).toEqual({ "2026-07": 3, "2026-08": 4, "2026-09": 5 });
    expect(midMonths([row!])).toEqual(["2026-07", "2026-08", "2026-09"]);
  });

  it("drafts what is said of a goal from how it began, what was done and where it stands", () => {
    const [row] = midGoalRows(snapshot);

    expect(draftGoalNote(row!).split("\n")).toEqual(["Needed help", "Picture cards. A short routine", "Greeted three"]);
  });

  it("counts the months whose monthly report is approved", () => {
    const rows = [
      { month: "2026-07", label: "July 2026", item: reportItem({ report_type: IepReportType.MONTHLY, status: IepReportStatus.APPROVED }) },
      { month: "2026-08", label: "August 2026", item: reportItem({ report_type: IepReportType.MONTHLY, status: IepReportStatus.GENERATED }) },
      { month: "2026-09", label: "September 2026", item: null },
    ];

    expect(midApproved(rows)).toEqual({ approved: 1, total: 3 });
  });
});

describe("the state of the mid semester", () => {
  const item = reportItem({ id: MID_ID, plan_id: null, report_type: IepReportType.MID_SEMESTER, period_start: "2026-07-01", period_end: "2026-09-30" });
  const detail = (over = {}) => report({ id: MID_ID, plan_id: null, report_type: IepReportType.MID_SEMESTER, period_start: "2026-07-01", period_end: "2026-09-30", status: IepReportStatus.GENERATED, can_edit_narrative: true, version: 3, current: { ...report().current, snapshot }, ...over });
  const list = ok({ items: [item], paging: { page: 1, size: 100, total: 1, total_pages: 1 } });

  it("sends the note of one goal with everything the report holds, and keeps Save off until it differs", async () => {
    const saved = detail({ version: 4, current: { ...detail().current, snapshot: { ...snapshot, goal_notes: [{ goal_id: GOAL_ID, text: "Kirana grew." }] } } });
    const fetch = mockApi({ [iepStudentReportsPath(IEP_STUDENT_ID, { size: "100" })]: [list], [iepReportPath(MID_ID)]: [ok(detail())], [iepReportNarrativePath(MID_ID)]: [ok(saved)] }) as unknown as ReturnType<typeof vi.fn>;
    const state = new IepMidSemesterState(IEP_STUDENT_ID);
    await state.load();

    state.edit({ kind: "goal", goalId: GOAL_ID });
    expect(state.canSave).toBe(false);
    state.note = "  Kirana grew.  ";
    expect(state.canSave).toBe(true);
    await state.save();

    const put = fetch.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === "PUT")!;
    expect(JSON.parse(String((put[1] as RequestInit).body))).toEqual({ expected_version: 3, narrative: "", recommendations: [], goal_notes: [{ goal_id: GOAL_ID, text: "Kirana grew." }] });
    expect(state.noteOf(GOAL_ID)).toBe("Kirana grew.");
    expect(state.editing).toBe(false);
  });

  it("is not written by one who may not write, or once the report is in review", async () => {
    mockApi({ [iepStudentReportsPath(IEP_STUDENT_ID, { size: "100" })]: [list], [iepReportPath(MID_ID)]: [ok(detail({ can_edit_narrative: false }))] });
    const state = new IepMidSemesterState(IEP_STUDENT_ID);
    await state.load();

    state.edit({ kind: "recommendations" });

    expect(state.editing).toBe(false);
  });
});
