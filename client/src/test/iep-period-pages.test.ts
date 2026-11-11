import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepAllowancePath, iepReportCoveragePath, iepReportPath, iepStudentReportsPath, iepStudentReportsWritePath } from "#lib/constants/api.ts";
import { IepGoalListText, IepIncompleteText, IepPeriodText, IepReportText } from "#lib/constants/copy.ts";
import { IepCoverageStatus, IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { iepReportRoute } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok, validAcademicYear } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { REPORT_ID, coverage, coverageWeek, report, reportItem, reportList } from "./iep-report-fixtures.ts";

const { goto, pageState } = vi.hoisted(() => ({ goto: vi.fn(), pageState: { params: {} as Record<string, string>, url: new URL("http://app.test/iep") } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: MonthlyPage } = await import("../routes/(app)/iep/students/[id]/monthly/+page.svelte");
const { default: SemesterPage } = await import("../routes/(app)/iep/students/[id]/semester/+page.svelte");
const { default: Harness } = await import("./harness/IepStudentContextHarness.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const READER = [Permission.USE, Permission.IEP_READ];
const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const S = IepCoverageStatus;
const YEARS = "/api/academic-years";
// Today is 5 November 2026: the months of the year are July to November, the first semester has started.
const MONTHS = ["2026-11-01", "2026-10-01", "2026-09-01", "2026-08-01", "2026-07-01"];

const as = (permissions: string[]) => {
  session.user = validMe({ permissions });
};
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const rowsOf = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const cellsOf = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
const reportsOf = (type: IepReportType, items = [reportItem()]) => ({ [iepStudentReportsPath(IEP_STUDENT_ID, { report_type: type, size: "100" })]: [ok(reportList(items))] });
const coverageOf = (type: IepReportType, start: string, over: Parameters<typeof coverage>[2] = {}) => ({ [iepReportCoveragePath(IEP_STUDENT_ID, { report_type: type, period_start: start })]: [ok(coverage(type, start, over))] });
const months = (over: Record<string, Parameters<typeof coverage>[2]> = {}) => Object.assign({}, ...MONTHS.map((start) => coverageOf(IepReportType.MONTHLY, start, over[start])));

const openMenu = (label: string) => userEvent.click(screen.getByRole("button", { name: `${IepPeriodText.ACTION}: ${label}` }));

async function openMonthly(routes: Record<string, ReturnType<typeof ok>[]>, permissions: string[] = WRITER) {
  pageState.params = { id: IEP_STUDENT_ID };
  const fetch = mockApi({ [YEARS]: [ok([validAcademicYear()])], ...routes });
  as(permissions);
  render(Harness, { component: MonthlyPage });
  await screen.findByRole("table", { name: IepPeriodText.CAPTION_MONTHLY });
  return fetch;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-05T03:00:00Z"));
});

afterEach(() => {
  cleanup();
  session.user = null;
  toast.clear();
  goto.mockClear();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("/iep/students/[id]/monthly", () => {
  it("lists the months that have started, newest first, with the weeks submitted of those asked for", async () => {
    await openMonthly({ ...reportsOf(IepReportType.MONTHLY, []), ...months({ "2026-10-01": { weeks: [coverageWeek("2026-10-05", S.SUBMITTED), coverageWeek("2026-10-12", S.SUBMITTED), coverageWeek("2026-10-19", S.MISSING), coverageWeek("2026-10-26", S.HOLIDAY, "Break")] } }) });

    expect(rowsOf().map((row) => cellsOf(row)[0])).toEqual(["November 2026", "October 2026", "September 2026", "August 2026", "July 2026"]);
    expect(cellsOf(rowsOf()[1]!).slice(0, 3)).toEqual(["October 2026", "2 of 3", "Week 3, Oct (Not written)"]);
    expect(cellsOf(rowsOf()[0]!).slice(1, 3)).toEqual(["-", "-"]);
  });

  it("says which weeks are not counted and why, one in words and several from a count", async () => {
    await openMonthly({
      ...reportsOf(IepReportType.MONTHLY, []),
      ...months({
        "2026-10-01": { weeks: [coverageWeek("2026-10-05", S.SUBMITTED), coverageWeek("2026-10-12", S.EXCUSED), coverageWeek("2026-10-19", S.SUBMITTED), coverageWeek("2026-10-26", S.SUBMITTED)] },
        "2026-09-01": { weeks: [coverageWeek("2026-09-07", S.NOT_READY), coverageWeek("2026-09-14", S.HOLIDAY, "Break"), coverageWeek("2026-09-21", S.SUBMITTED), coverageWeek("2026-09-28", S.NO_GOAL)] },
      }),
    });

    expect(cellsOf(rowsOf()[1]!)[3]).toBe("Week 2, Oct (Away all week)");
    await userEvent.click(within(rowsOf()[2]!).getByRole("button", { name: `3 ${IepPeriodText.NOT_COUNTED_MANY}` }));
    const list = screen.getByRole("dialog", { name: `${IepPeriodText.NOT_COUNTED_LIST}: September 2026` });
    expect(within(list).getAllByRole("listitem").map((item) => item.textContent?.trim())).toEqual([
      "Week 1, September 2026 (7 Sept to 13 Sept), Before plan ready",
      "Week 2, September 2026 (14 Sept to 20 Sept), School holiday, Break",
      "Week 4, September 2026 (28 Sept to 4 Oct), No goal in effect",
    ]);
    expect(cellsOf(rowsOf()[3]!)[3]).toBe("-");
  });

  it("shows a month that has not ended as in progress, without counting the weeks that have not started", async () => {
    await openMonthly({
      ...reportsOf(IepReportType.MONTHLY, []),
      ...months({ "2026-11-01": { period_ended: false, weeks: [coverageWeek("2026-11-02", S.SUBMITTED), coverageWeek("2026-11-09", S.UPCOMING), coverageWeek("2026-11-16", S.UPCOMING)] } }),
    });

    const november = rowsOf()[0]!;
    expect(cellsOf(november).slice(0, 6)).toEqual(["November 2026", "1 of 1", "-", "2 weeks", "-", IepPeriodText.IN_PROGRESS]);
    await openMenu("November 2026");
    expect(screen.getByRole("menuitem", { name: IepPeriodText.GENERATE })).toBeDisabled();
  });

  it("opens the weeks still needed from a count when there are several", async () => {
    await openMonthly({ ...reportsOf(IepReportType.MONTHLY, []), ...months({ "2026-09-01": { weeks: [coverageWeek("2026-09-07", S.DRAFT), coverageWeek("2026-09-14", S.MISSING), coverageWeek("2026-09-21", S.SUBMITTED)] } }) });

    await userEvent.click(within(rowsOf()[2]!).getByRole("button", { name: `2 ${IepPeriodText.MISSING_MANY}` }));

    const list = screen.getByRole("dialog", { name: `${IepPeriodText.MISSING_LIST}: September 2026` });
    expect(within(list).getAllByRole("listitem").map((item) => item.textContent?.trim())).toEqual(["Week 1, September 2026 (7 Sept to 13 Sept), Draft", "Week 2, September 2026 (14 Sept to 20 Sept), Not written"]);
  });

  it("keeps Generate off until every week of the month is submitted, and turns it on once it is", async () => {
    await openMonthly({
      ...reportsOf(IepReportType.MONTHLY, []),
      ...months({
        "2026-10-01": { weeks: [coverageWeek("2026-10-05", S.SUBMITTED), coverageWeek("2026-10-12", S.MISSING)] },
        "2026-09-01": { complete: true, weeks: [coverageWeek("2026-09-07", S.SUBMITTED), coverageWeek("2026-09-14", S.HOLIDAY)] },
      }),
    });

    await openMenu("October 2026");
    expect(screen.getByRole("menuitem", { name: IepPeriodText.GENERATE })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await openMenu("September 2026");
    expect(screen.getByRole("menuitem", { name: IepPeriodText.GENERATE })).toBeEnabled();
  });

  it("builds the report of a complete month with version 0, and opens it", async () => {
    const fetch = await openMonthly({
      ...reportsOf(IepReportType.MONTHLY, []),
      ...months({ "2026-09-01": { complete: true, weeks: [coverageWeek("2026-09-07", S.SUBMITTED)] } }),
      [iepStudentReportsWritePath(IEP_STUDENT_ID)]: [ok(report({ id: REPORT_ID, report_type: IepReportType.MONTHLY }))],
    });

    await openMenu("September 2026");
    await userEvent.click(screen.getByRole("menuitem", { name: IepPeriodText.GENERATE }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(JSON.parse(String((calls(fetch, "POST")[0]![1] as RequestInit).body))).toEqual({ report_type: IepReportType.MONTHLY, period_start: "2026-09-01", expected_version: 0 });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(iepReportRoute(IEP_STUDENT_ID, REPORT_ID)));
    expect(toast.items.map((item) => item.message)).toContain(IepReportText.GENERATED);
  });

  it("shows the report of a month, opens it, and offers to build it again only when the evidence changed", async () => {
    const generated = reportItem({ id: REPORT_ID, report_type: IepReportType.MONTHLY, period_start: "2026-09-01", period_end: "2026-09-30", status: IepReportStatus.GENERATED, version: 3, is_stale: true });
    const unchanged = reportItem({ id: "c4d10000-0000-4000-8000-000000000009", report_type: IepReportType.MONTHLY, period_start: "2026-10-01", period_end: "2026-10-31", status: IepReportStatus.GENERATED });
    await openMonthly({ ...reportsOf(IepReportType.MONTHLY, [generated, unchanged]), ...months({ "2026-09-01": { complete: true }, "2026-10-01": { complete: true } }) });

    expect(cellsOf(rowsOf()[2]!)[5]).toBe("Generated");
    await openMenu("September 2026");
    expect(screen.getByRole("menuitem", { name: IepPeriodText.GENERATE_AGAIN })).toBeEnabled();
    await userEvent.click(screen.getByRole("menuitem", { name: IepPeriodText.OPEN }));
    expect(goto).toHaveBeenCalledWith(iepReportRoute(IEP_STUDENT_ID, REPORT_ID));
    await openMenu("October 2026");
    expect(screen.getByRole("menuitem", { name: IepPeriodText.GENERATE_AGAIN })).toBeDisabled();
    expect(cellsOf(rowsOf()[3]!)[5]).toBe(IepPeriodText.NOT_GENERATED);
  });

  it("sends the version of the report when it is built again", async () => {
    const generated = reportItem({ report_type: IepReportType.MONTHLY, period_start: "2026-09-01", period_end: "2026-09-30", status: IepReportStatus.GENERATED, version: 3, is_stale: true });
    const fetch = await openMonthly({
      ...reportsOf(IepReportType.MONTHLY, [generated]),
      ...months({ "2026-09-01": { complete: true } }),
      [iepStudentReportsWritePath(IEP_STUDENT_ID)]: [ok(report())],
    });

    await openMenu("September 2026");
    await userEvent.click(screen.getByRole("menuitem", { name: IepPeriodText.GENERATE_AGAIN }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(JSON.parse(String((calls(fetch, "POST")[0]![1] as RequestInit).body)).expected_version).toBe(3);
    expect(toast.items.map((item) => item.message)).toContain(IepReportText.GENERATED_AGAIN);
  });

  it("says what the server refused, and reads the month again", async () => {
    await openMonthly({
      ...reportsOf(IepReportType.MONTHLY, []),
      ...months({ "2026-09-01": { complete: true } }),
      [iepStudentReportsWritePath(IEP_STUDENT_ID)]: [{ status: 409, body: { errors: "Some weeks of this period still have no submitted evidence" } }],
    });

    await openMenu("September 2026");
    await userEvent.click(screen.getByRole("menuitem", { name: IepPeriodText.GENERATE }));

    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain("Some weeks of this period still have no submitted evidence"));
    expect(goto).not.toHaveBeenCalled();
  });

  it("offers Delete Report only for a report that was never sent for review, after asking", async () => {
    const generated = reportItem({ id: REPORT_ID, report_type: IepReportType.MONTHLY, period_start: "2026-09-01", period_end: "2026-09-30", status: IepReportStatus.GENERATED });
    const inReview = reportItem({ id: "c4d10000-0000-4000-8000-000000000009", report_type: IepReportType.MONTHLY, period_start: "2026-10-01", period_end: "2026-10-31", status: IepReportStatus.COORDINATOR_REVIEW });
    const fetch = await openMonthly({
      ...reportsOf(IepReportType.MONTHLY, [generated, inReview]),
      ...months({ "2026-09-01": { complete: true }, "2026-10-01": { complete: true } }),
      [iepReportPath(REPORT_ID)]: [ok(null)],
    });

    await openMenu("October 2026");
    expect(screen.queryByRole("menuitem", { name: IepGoalListText.DELETE_REPORT })).toBeNull();
    await userEvent.keyboard("{Escape}");
    const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await openMenu("September 2026");
    await userEvent.click(screen.getByRole("menuitem", { name: IepGoalListText.DELETE_REPORT }));
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    expect(calls(fetch, "DELETE")).toHaveLength(0);

    await openMenu("September 2026");
    await userEvent.click(screen.getByRole("menuitem", { name: IepGoalListText.DELETE_REPORT }));
    await vi.waitFor(() => expect(calls(fetch, "DELETE")).toHaveLength(1));
    expect(toast.items.map((item) => item.message)).toContain(IepGoalListText.REPORT_DELETED);
  });

  describe("going on before every week was written", () => {
    const COORDINATOR = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
    const ALLOWANCE = { reason: "The teacher was away", granted_by: "coordinator@school.test", granted_at: "2026-11-05T01:00:00.000Z" };
    const SEPT = { period_ended: true, weeks: [coverageWeek("2026-09-07", S.SUBMITTED), coverageWeek("2026-09-14", S.MISSING)] };
    const septPath = iepReportCoveragePath(IEP_STUDENT_ID, { report_type: IepReportType.MONTHLY, period_start: "2026-09-01" });

    it("lets the coordinator allow it with the reason, once the period is over, and says so in the table", async () => {
      const fetch = await openMonthly(
        {
          ...reportsOf(IepReportType.MONTHLY, []),
          ...months({ "2026-09-01": SEPT }),
          [septPath]: [ok(coverage(IepReportType.MONTHLY, "2026-09-01", SEPT)), ok(coverage(IepReportType.MONTHLY, "2026-09-01", { ...SEPT, incomplete_allowance: ALLOWANCE }))],
          [iepAllowancePath(IEP_STUDENT_ID)]: [ok(coverage(IepReportType.MONTHLY, "2026-09-01", { ...SEPT, incomplete_allowance: ALLOWANCE }))],
        },
        COORDINATOR,
      );

      await openMenu("September 2026");
      await userEvent.click(screen.getByRole("menuitem", { name: IepIncompleteText.ALLOW }));
      const dialog = screen.getByRole("dialog", { name: IepIncompleteText.TITLE });
      expect(within(dialog).getByRole("button", { name: IepIncompleteText.CONFIRM })).toBeDisabled();
      await fireEvent.input(within(dialog).getByLabelText(IepIncompleteText.REASON_LABEL), { target: { value: "The teacher was away" } });
      await userEvent.click(within(dialog).getByRole("button", { name: IepIncompleteText.CONFIRM }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(JSON.parse(String((calls(fetch, "POST")[0]![1] as RequestInit).body))).toEqual({ report_type: IepReportType.MONTHLY, period_start: "2026-09-01", reason: "The teacher was away" });
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepIncompleteText.ALLOWED));
      await vi.waitFor(() => expect(cellsOf(rowsOf()[2]!)[4]).toBe(IepIncompleteText.PERMISSION_GIVEN));
    });

    it("does not let the coordinator build the report, only allow it", async () => {
      await openMonthly({ ...reportsOf(IepReportType.MONTHLY, []), ...months({ "2026-09-01": SEPT }) }, COORDINATOR);

      await openMenu("September 2026");

      expect(screen.queryByRole("menuitem", { name: IepPeriodText.GENERATE })).toBeNull();
      expect(screen.getByRole("menuitem", { name: IepIncompleteText.ALLOW })).toBeInTheDocument();
    });

    it("does not offer the permission to the SE Teacher, or while the weeks are all there", async () => {
      await openMonthly({ ...reportsOf(IepReportType.MONTHLY, []), ...months({ "2026-09-01": SEPT, "2026-10-01": { complete: true, weeks: [coverageWeek("2026-10-05", S.SUBMITTED)] } }) });

      await openMenu("September 2026");
      expect(screen.queryByRole("menuitem", { name: IepIncompleteText.ALLOW })).toBeNull();
      expect(screen.queryByRole("menuitem", { name: IepIncompleteText.TAKE_BACK })).toBeNull();
    });

    it("lets the SE Teacher build the report once the coordinator allowed it", async () => {
      const fetch = await openMonthly({
        ...reportsOf(IepReportType.MONTHLY, []),
        ...months({ "2026-09-01": { ...SEPT, incomplete_allowance: ALLOWANCE } }),
        [iepStudentReportsWritePath(IEP_STUDENT_ID)]: [ok(report({ id: REPORT_ID, report_type: IepReportType.MONTHLY }))],
      });

      expect(cellsOf(rowsOf()[2]!)[4]).toBe(IepIncompleteText.PERMISSION_GIVEN);
      await openMenu("September 2026");
      await userEvent.click(screen.getByRole("menuitem", { name: IepPeriodText.GENERATE }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(JSON.parse(String((calls(fetch, "POST")[0]![1] as RequestInit).body))).toEqual({ report_type: IepReportType.MONTHLY, period_start: "2026-09-01", expected_version: 0 });
      await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(iepReportRoute(IEP_STUDENT_ID, REPORT_ID)));
    });

    it("lets the coordinator take the permission back, after asking", async () => {
      const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      const fetch = await openMonthly(
        {
          ...reportsOf(IepReportType.MONTHLY, []),
          ...months({ "2026-09-01": { ...SEPT, incomplete_allowance: ALLOWANCE } }),
          [septPath]: [ok(coverage(IepReportType.MONTHLY, "2026-09-01", { ...SEPT, incomplete_allowance: ALLOWANCE })), ok(coverage(IepReportType.MONTHLY, "2026-09-01", SEPT))],
          [iepAllowancePath(IEP_STUDENT_ID, { report_type: IepReportType.MONTHLY, period_start: "2026-09-01" })]: [ok(coverage(IepReportType.MONTHLY, "2026-09-01", SEPT))],
        },
        COORDINATOR,
      );

      await openMenu("September 2026");
      await userEvent.click(screen.getByRole("menuitem", { name: IepIncompleteText.TAKE_BACK }));
      await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
      expect(calls(fetch, "DELETE")).toHaveLength(0);
      await openMenu("September 2026");
      await userEvent.click(screen.getByRole("menuitem", { name: IepIncompleteText.TAKE_BACK }));

      await vi.waitFor(() => expect(calls(fetch, "DELETE")).toHaveLength(1));
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepIncompleteText.TAKEN_BACK));
    });
  });

  it("shows a reader the weeks and the reports, without a menu to build", async () => {
    await openMonthly({ ...reportsOf(IepReportType.MONTHLY, []), ...months({ "2026-09-01": { complete: true } }) }, READER);

    expect(screen.queryByRole("button", { name: new RegExp(`^${IepPeriodText.ACTION}`) })).toBeNull();
    expect(cellsOf(rowsOf()[2]!)[6]).toBe("-");
  });
});

describe("/iep/students/[id]/semester", () => {
  const semester = (type: IepReportType, start = "2026-07-01") => ({ ...reportsOf(type, []), ...coverageOf(type, start, { complete: true, weeks: [coverageWeek("2026-07-06", S.SUBMITTED)] }) });

  it("lists the mid semester, and the semester once that is chosen", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    mockApi({ [YEARS]: [ok([validAcademicYear()])], ...semester(IepReportType.MID_SEMESTER), ...semester(IepReportType.SEMESTER) });
    as(WRITER);
    render(Harness, { component: SemesterPage });
    await screen.findByRole("table", { name: IepPeriodText.CAPTION_SEMESTER });

    expect(screen.getByRole("radio", { name: "Mid Semester" })).toBeChecked();
    expect(cellsOf(rowsOf()[0]!)[0]).toContain("Mid Semester 1");
    await userEvent.click(screen.getByRole("radio", { name: "Semester" }));

    await vi.waitFor(() => expect(cellsOf(rowsOf()[0]!)[0]).toMatch(/^Semester 1/));
  });
});
