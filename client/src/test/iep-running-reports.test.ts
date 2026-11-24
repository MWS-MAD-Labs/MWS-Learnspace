import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepReportPath, iepReportSubmitPath, iepStudentReportsPath } from "#lib/constants/api.ts";
import { IepClosingText, IepRunningText } from "#lib/constants/copy.ts";
import { IepPlanStatus, IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID, PLAN_ID, iepDesign, iepPlanInfo } from "./iep-fixtures.ts";
import { REPORT_ID, report, reportItem, reportSnapshot } from "./iep-report-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: ReportsPage } = await import("../routes/(app)/iep/students/[id]/reports/+page.svelte");
const { default: PlanPage } = await import("../routes/(app)/iep/students/[id]/plan/+page.svelte");
const { default: Harness } = await import("./harness/IepStudentReadyHarness.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const READER = [Permission.USE, Permission.IEP_READ];
const MONTH_ID = "c4d10000-0000-4000-8000-0000000000a1";
const SEMESTER_ID = "c4d10000-0000-4000-8000-0000000000a2";
const LIST = iepStudentReportsPath(IEP_STUDENT_ID, { size: "100" });
// The week of today (12 Nov) is the second week of November.
const PLAN = iepPlanInfo({ period_start: "2026-11-09", period_end: "2026-11-15", month: "2026-11", week_number: 2 });
const design = (plan = PLAN) => iepDesign({ plan, plan_status: IepPlanStatus.READY });

const weekly = reportItem({ id: REPORT_ID, plan_id: PLAN_ID, period_start: "2026-11-09", period_end: "2026-11-15", period_ended: false, in_progress: true });
const monthly = reportItem({ id: MONTH_ID, plan_id: null, report_type: IepReportType.MONTHLY, period_start: "2026-11-01", period_end: "2026-11-30", period_ended: false, in_progress: true });
const semester = reportItem({ id: SEMESTER_ID, plan_id: null, report_type: IepReportType.SEMESTER, period_start: "2026-07-13", period_end: "2026-12-18", period_ended: false, in_progress: true });
const detail = (item: typeof weekly, over: Record<string, unknown> = {}) =>
  report({ id: item.id, plan_id: item.plan_id, report_type: item.report_type, period_start: item.period_start, period_end: item.period_end, period_ended: item.period_ended, can_submit: false, current: { ...report().current, snapshot: reportSnapshot({ report_type: item.report_type }) }, ...over });

const as = (permissions: string[]) => {
  session.user = validMe({ permissions });
};
const openReports = async (routes: Parameters<typeof mockApi>[0], permissions = WRITER, plan = design()) => {
  const fetch = mockApi({ [iepStudentReportsPath(IEP_STUDENT_ID, { page: "1", size: "10" })]: [ok({ items: [], paging: { page: 1, size: 10, total: 0, total_pages: 0 } })], ...routes });
  as(permissions);
  render(Harness, { component: ReportsPage, design: plan, today: "2026-11-12" });
  return fetch;
};

afterEach(() => {
  session.user = null;
  toast.clear();
  goto.mockClear();
  vi.unstubAllGlobals();
});

describe("the Report tab", () => {
  it("shows the week, the month and the semester of the week looked at, running until their days are over", async () => {
    await openReports({
      [LIST]: [ok({ items: [weekly, monthly, semester], paging: { page: 1, size: 100, total: 3, total_pages: 1 } })],
      [iepReportPath(REPORT_ID)]: [ok(detail(weekly))],
      [iepReportPath(MONTH_ID)]: [ok(detail(monthly))],
      [iepReportPath(SEMESTER_ID)]: [ok(detail(semester))],
    });

    const cards = await screen.findAllByRole("article");
    expect(cards.map((card) => card.getAttribute("aria-label"))).toEqual([IepRunningText.THIS_WEEK, IepRunningText.THIS_MONTH, IepRunningText.THIS_SEMESTER]);
    for (const card of cards) expect(within(card).getByText(IepRunningText.IN_PROGRESS)).toBeInTheDocument();
    expect(within(cards[1]!).getByText("Greets a classmate by name")).toBeInTheDocument();
    expect(within(cards[1]!).getByText("Greeted two classmates with a prompt")).toBeInTheDocument();
  });

  it("says there is no report yet, and why, instead of a button to make one", async () => {
    await openReports({ [LIST]: [ok({ items: [], paging: { page: 1, size: 100, total: 0, total_pages: 0 } })] });

    const cards = await screen.findAllByRole("article");
    expect(cards).toHaveLength(3);
    expect(within(cards[0]!).getByText(new RegExp(`${IepRunningText.NO_REPORT}. ${IepRunningText.NO_WEEK_HINT}`))).toBeInTheDocument();
    expect(within(cards[1]!).getByText(new RegExp(IepRunningText.NO_REPORT_HINT))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Generate/ })).toBeNull();
  });

  it("holds Send for Review back while a weekly report of its weeks is not approved, and says so, not a date", async () => {
    await openReports({
      [LIST]: [ok({ items: [monthly], paging: { page: 1, size: 100, total: 1, total_pages: 1 } })],
      [iepReportPath(MONTH_ID)]: [ok(detail(monthly, { plan_id: null, can_submit: false }))],
    });

    const card = (await screen.findAllByRole("article"))[1]!;
    expect(within(card).getByRole("button", { name: IepRunningText.SEND })).toBeDisabled();
    expect(within(card).getByText(IepRunningText.WAITING_WEEKS)).toBeInTheDocument();
  });

  it("lets a report that is still running be sent as soon as the server says it can, with no wait for its last day", async () => {
    await openReports({
      [LIST]: [ok({ items: [monthly], paging: { page: 1, size: 100, total: 1, total_pages: 1 } })],
      [iepReportPath(MONTH_ID)]: [ok(detail(monthly, { plan_id: null, can_submit: true }))],
    });

    const card = (await screen.findAllByRole("article"))[1]!;
    expect(within(card).getByRole("button", { name: IepRunningText.SEND })).toBeEnabled();
    expect(within(card).queryByText(IepRunningText.WAITING_WEEKS)).toBeNull();
  });

  it("sends a report whose days are over for review, with the versions it was read at", async () => {
    const ended = reportItem({ ...monthly, period_ended: true, in_progress: false });
    const sentBack = detail(ended, { status: IepReportStatus.COORDINATOR_REVIEW, version: 2, can_submit: false });
    const fetch = await openReports({
      [LIST]: [ok({ items: [ended], paging: { page: 1, size: 100, total: 1, total_pages: 1 } }), ok({ items: [{ ...ended, status: IepReportStatus.COORDINATOR_REVIEW }], paging: { page: 1, size: 100, total: 1, total_pages: 1 } })],
      [iepReportPath(MONTH_ID)]: [ok(detail(ended, { can_submit: true, version: 1 })), ok(sentBack)],
      [iepReportSubmitPath(MONTH_ID)]: [ok(sentBack)],
    });

    const card = (await screen.findAllByRole("article"))[1]!;
    await userEvent.click(within(card).getByRole("button", { name: IepRunningText.SEND }));

    const posts = () => (fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === "POST");
    await vi.waitFor(() => expect(posts()).toHaveLength(1));
    const body = JSON.parse(String(posts()[0]![1]!.body));
    expect(body).toEqual({ expected_version: 1, expected_report_version_id: report().current.id });
    expect(toast.items.map((item) => item.message)).toContain(IepRunningText.SENT);
  });

  it("gives a reader the cards without any button", async () => {
    await openReports(
      { [LIST]: [ok({ items: [monthly], paging: { page: 1, size: 100, total: 1, total_pages: 1 } })], [iepReportPath(MONTH_ID)]: [ok(detail(monthly, { can_submit: false }))] },
      READER,
    );

    await screen.findAllByRole("article");
    expect(screen.queryByRole("button", { name: IepRunningText.SEND })).toBeNull();
  });

  it("lists every month of the school year, with No report yet for the months without one", async () => {
    const calendar = [
      { id: "6a000000-0000-4000-8000-000000000001", month: "2026-10", week_number: 1, start_date: "2026-10-01", end_date: "2026-10-11", days: 11, closing: [], semester_id: "5e3a0000-0000-4000-8000-000000000001", edited: false, locked: false, started: true },
      { id: "6a000000-0000-4000-8000-000000000002", month: "2026-11", week_number: 1, start_date: "2026-11-01", end_date: "2026-11-08", days: 8, closing: [], semester_id: "5e3a0000-0000-4000-8000-000000000001", edited: false, locked: false, started: true },
    ];
    mockApi({
      [LIST]: [ok({ items: [monthly], paging: { page: 1, size: 100, total: 1, total_pages: 1 } })],
      [iepReportPath(MONTH_ID)]: [ok(detail(monthly))],
      [iepStudentReportsPath(IEP_STUDENT_ID, { page: "1", size: "10" })]: [ok({ items: [], paging: { page: 1, size: 10, total: 0, total_pages: 0 } })],
    });
    as(WRITER);
    render(Harness, { component: ReportsPage, design: design(), calendar, today: "2026-11-12" });

    const table = await screen.findByRole("table", { name: IepRunningText.SCHOOL_YEAR_CAPTION });
    const rows = within(table).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim()));
    expect(rows).toEqual([
      ["October 2026", IepRunningText.NO_REPORT, ""],
      ["November 2026", IepRunningText.IN_PROGRESS, IepRunningText.OPEN],
    ]);
  });
});

describe("the Plan tab in a week that closes a period", () => {
  const closingPlan = iepPlanInfo({ period_start: "2026-11-23", period_end: "2026-11-30", month: "2026-11", week_number: 4, days: 8, closing: ["MONTH"] });

  it("gathers the month above the plan of the week, from the running report", async () => {
    mockApi({
      [LIST]: [ok({ items: [monthly], paging: { page: 1, size: 100, total: 1, total_pages: 1 } })],
      [iepReportPath(MONTH_ID)]: [ok(detail(monthly))],
    });
    as(WRITER);
    render(Harness, { component: PlanPage, design: design(closingPlan), today: "2026-11-24" });

    const card = await screen.findByRole("article", { name: IepClosingText.MONTH });
    expect(within(card).getByText("Greets a classmate by name")).toBeInTheDocument();
    expect(screen.queryByText(/This week closes the period/)).toBeNull();
  });

  it("says the summary is not there yet while no weekly report was approved", async () => {
    mockApi({ [LIST]: [ok({ items: [], paging: { page: 1, size: 100, total: 0, total_pages: 0 } })] });
    as(WRITER);
    render(Harness, { component: PlanPage, design: design(closingPlan), today: "2026-11-24" });

    const card = await screen.findByRole("article", { name: IepClosingText.MONTH });
    expect(within(card).getByText(new RegExp(IepClosingText.NONE))).toBeInTheDocument();
  });

  it("shows nothing of the kind in an ordinary week", async () => {
    mockApi({ [LIST]: [ok({ items: [], paging: { page: 1, size: 100, total: 0, total_pages: 0 } })] });
    as(WRITER);
    render(Harness, { component: PlanPage, design: design(), today: "2026-11-12" });

    await screen.findByRole("heading", { name: "Greets a classmate by name" });
  });
});
