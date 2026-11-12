import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath, iepAllowancePath, iepPlanReportPath, iepReportCoveragePath, iepStudentReportsPath, iepSummaryReportsPath } from "#lib/constants/api.ts";
import { IepCoverageStatus, IepReportStatus } from "#lib/constants/iep.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { canAllowIncomplete, canGenerateRow, canTakeBackAllowance, type PeriodRow } from "#lib/utils/iep-plan-report.ts";
import { mockApi, ok, validAcademicYear } from "./academic-fixtures.ts";
import { IEP_STUDENT_ID, PLAN_ID } from "./iep-fixtures.ts";
import { coverage, coverageWeek, report, reportItem, reportList } from "./iep-report-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { IepPlanReportState } = await import("#lib/stores/iep-plan-report.svelte.ts");
const { IepSummaryState } = await import("#lib/stores/iep-summary.svelte.ts");

const COVERAGE = iepReportCoveragePath(PLAN_ID);
const REPORTS = iepStudentReportsPath(IEP_STUDENT_ID, { size: "100" });
const ALLOWANCE = { reason: "Teacher was away", granted_by: "koordinator@millennia21.id", granted_at: "2026-11-16T03:00:00.000Z" };

const postsOf = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");

const owed = coverage(PLAN_ID, "2026-11-02", { complete: false, weeks: [coverageWeek("2026-11-02", IepCoverageStatus.SUBMITTED), coverageWeek("2026-11-09", IepCoverageStatus.MISSING)] });
const done = coverage(PLAN_ID, "2026-11-02", { complete: true, weeks: [coverageWeek("2026-11-02", IepCoverageStatus.SUBMITTED), coverageWeek("2026-11-09", IepCoverageStatus.SUBMITTED)] });
const row = (over: Partial<PeriodRow> = {}): PeriodRow => ({ start: PLAN_ID, label: "Plan", coverage: done, report: null, ...over });

afterEach(() => {
  toast.clear();
  vi.unstubAllGlobals();
});

describe("the rules of the report of a plan", () => {
  it("lets the teacher build it once every week is written, or the coordinator allowed going on", () => {
    expect(canGenerateRow(row(), true)).toBe(true);
    expect(canGenerateRow(row(), false)).toBe(false);
    expect(canGenerateRow(row({ coverage: owed }), true)).toBe(false);
    expect(canGenerateRow(row({ coverage: { ...owed, period_ended: false, incomplete_allowance: ALLOWANCE } }), true)).toBe(false);
    expect(canGenerateRow(row({ coverage: { ...owed, period_ended: true, incomplete_allowance: ALLOWANCE } }), true)).toBe(true);
  });

  it("builds it again only when the evidence changed and no review is under way", () => {
    expect(canGenerateRow(row({ report: reportItem({ status: IepReportStatus.GENERATED, is_stale: false }) }), true)).toBe(false);
    expect(canGenerateRow(row({ report: reportItem({ status: IepReportStatus.GENERATED, is_stale: true }) }), true)).toBe(true);
    expect(canGenerateRow(row({ report: reportItem({ status: IepReportStatus.COORDINATOR_REVIEW, is_stale: true }) }), true)).toBe(false);
  });

  it("lets the coordinator allow it once the weeks are over with a week owed, and take it back", () => {
    expect(canAllowIncomplete(row({ coverage: owed }), true)).toBe(true);
    expect(canAllowIncomplete(row({ coverage: owed }), false)).toBe(false);
    expect(canAllowIncomplete(row({ coverage: { ...owed, period_ended: false } }), true)).toBe(false);
    expect(canAllowIncomplete(row({ coverage: { ...owed, incomplete_allowance: ALLOWANCE } }), true)).toBe(false);
    expect(canTakeBackAllowance(row({ coverage: { ...owed, incomplete_allowance: ALLOWANCE } }), true)).toBe(true);
    expect(canTakeBackAllowance(row({ coverage: owed }), true)).toBe(false);
  });
});

describe("the state of the Report tab", () => {
  it("reads the coverage of the plan and the report made for it", async () => {
    mockApi({ [COVERAGE]: [ok(done)], [REPORTS]: [ok(reportList([reportItem({ plan_id: PLAN_ID }), reportItem({ plan_id: null })]))] });
    const state = new IepPlanReportState(PLAN_ID, IEP_STUDENT_ID, "Plan");

    await state.load();

    expect(state.rows).toHaveLength(1);
    expect(state.rows[0]!.coverage?.complete).toBe(true);
    expect(state.rows[0]!.report?.plan_id).toBe(PLAN_ID);
  });

  it("builds the report of the plan with the version it was read at, and opens it", async () => {
    const fetch = mockApi({ [COVERAGE]: [ok(done), ok(done)], [REPORTS]: [ok(reportList([])), ok(reportList([]))], [iepPlanReportPath(PLAN_ID)]: [ok(report())] });
    const state = new IepPlanReportState(PLAN_ID, IEP_STUDENT_ID, "Plan");
    await state.load();

    const made = await state.generate(state.rows[0]!);

    expect(made?.id).toBe(report().id);
    expect(JSON.parse(String((postsOf(fetch)[0]![1] as RequestInit).body))).toEqual({ expected_version: 0 });
  });

  it("sends the coordinator's reason to the plan, and needs one", async () => {
    const fetch = mockApi({ [COVERAGE]: [ok(owed), ok({ ...owed, incomplete_allowance: ALLOWANCE })], [REPORTS]: [ok(reportList([])), ok(reportList([]))], [iepAllowancePath(PLAN_ID)]: [ok({ ...owed, incomplete_allowance: ALLOWANCE })] });
    const state = new IepPlanReportState(PLAN_ID, IEP_STUDENT_ID, "Plan");
    await state.load();
    state.openAllow(state.rows[0]!);

    await state.allow();
    expect(postsOf(fetch)).toHaveLength(0);
    expect(state.reasonError).toBeDefined();

    state.setReason("Teacher was away");
    await state.allow();
    expect(JSON.parse(String((postsOf(fetch)[0]![1] as RequestInit).body))).toEqual({ reason: "Teacher was away" });
  });
});

describe("the state of the summaries", () => {
  it("offers the month, builds it with its first day, and opens the report", async () => {
    const fetch = mockApi({
      [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear()])],
      [REPORTS]: [ok(reportList([])), ok(reportList([]))],
      [iepSummaryReportsPath(IEP_STUDENT_ID)]: [ok(report())],
    });
    const state = new IepSummaryState(IEP_STUDENT_ID, () => "2026-11-05");
    await state.load();

    expect(state.option).toMatchObject({ type: "MONTHLY", start: "2026-10-01" });
    const made = await state.generate();

    expect(made?.id).toBe(report().id);
    expect(JSON.parse(String((postsOf(fetch)[0]![1] as RequestInit).body))).toEqual({ report_type: "MONTHLY", period_start: "2026-10-01", expected_version: 0 });
  });
});
