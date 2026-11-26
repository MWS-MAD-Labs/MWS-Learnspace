import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepReportNarrativePath, iepReportPath, iepStudentReportsPath } from "#lib/constants/api.ts";
import { IepClosingText, IepMonthSectionText } from "#lib/constants/copy.ts";
import { IepPlanStatus, IepReportType } from "#lib/constants/iep.ts";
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

const { default: PlanPage } = await import("../routes/(app)/iep/students/[id]/plan/+page.svelte");
const { default: MonthlyPage } = await import("../routes/(app)/iep/students/[id]/monthly/+page.svelte");
const { default: MonthPage } = await import("../routes/(app)/iep/students/[id]/monthly/[month]/+page.svelte");
const { default: Harness } = await import("./harness/IepStudentReadyHarness.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const MONTH_ID = "c4d10000-0000-4000-8000-0000000000a1";
const LIST = iepStudentReportsPath(IEP_STUDENT_ID, { size: "100" });
// The week of today (12 Nov) is the second week of November.
const PLAN = iepPlanInfo({ period_start: "2026-11-09", period_end: "2026-11-15", month: "2026-11", week_number: 2 });
const design = (plan = PLAN) => iepDesign({ plan, plan_status: IepPlanStatus.READY });

const weekly = reportItem({ id: REPORT_ID, plan_id: PLAN_ID, period_start: "2026-11-09", period_end: "2026-11-15", period_ended: false, in_progress: true });
const monthly = reportItem({ id: MONTH_ID, plan_id: null, report_type: IepReportType.MONTHLY, period_start: "2026-11-01", period_end: "2026-11-30", period_ended: false, in_progress: true });
const detail = (item: typeof weekly, over: Record<string, unknown> = {}) =>
  report({ id: item.id, plan_id: item.plan_id, report_type: item.report_type, period_start: item.period_start, period_end: item.period_end, period_ended: item.period_ended, can_submit: false, current: { ...report().current, snapshot: reportSnapshot({ report_type: item.report_type }) }, ...over });

const as = (permissions: string[]) => {
  session.user = validMe({ permissions });
};
const calendarWeek = (month: string, number: number, start: string, end: string) => ({ id: `a1b10000-0000-4000-8000-0000000001${String(number).padStart(2, "0")}`, month, week_number: number, start_date: start, end_date: end, days: 5, closing: [] as never[], semester_id: "e2b20000-0000-4000-8000-000000000001", edited: false, locked: false, started: true });
const CALENDAR = [calendarWeek("2026-10", 4, "2026-10-26", "2026-11-01"), calendarWeek("2026-11", 1, "2026-11-02", "2026-11-08"), calendarWeek("2026-11", 2, "2026-11-09", "2026-11-15"), calendarWeek("2026-11", 3, "2026-11-16", "2026-11-22"), calendarWeek("2026-11", 4, "2026-11-23", "2026-11-30")];
const planItem = (start: string, number: number, over: Record<string, unknown> = {}) => {
  const report = (over.report as { id: string; status: string } | null | undefined) ?? null;
  return {
    ...iepPlanInfo({ id: `9c2d0000-0000-4000-8000-0000000002${number}`, period_start: start, period_end: start, month: "2026-11", week_number: number }),
    plan_status: IepPlanStatus.READY,
    goal_count: 1,
    evidence_state: "NOT_STARTED" as never,
    report: null,
    units: [{ week_starting: start, week_number: number, evidence_state: "NOT_STARTED" as never, report }],
    ...over,
  };
};
const PLANS = [planItem("2026-11-02", 1, { report: { id: REPORT_ID, status: "APPROVED" } }), planItem("2026-11-09", 2)];

const openMonthly = async (routes: Parameters<typeof mockApi>[0], component: unknown, plan = design()) => {
  const fetch = mockApi({ [iepStudentReportsPath(IEP_STUDENT_ID, { page: "1", size: "10" })]: [ok({ items: [], paging: { page: 1, size: 10, total: 0, total_pages: 0 } })], ...routes });
  as(WRITER);
  render(Harness, { component: component as never, design: plan, calendar: CALENDAR, plans: PLANS, today: "2026-11-12" });
  return fetch;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-12T03:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  session.user = null;
  toast.clear();
  goto.mockClear();
  vi.unstubAllGlobals();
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

describe("/iep/students/[id]/monthly", () => {
  const page = { items: [monthly], paging: { page: 1, size: 100, total: 1, total_pages: 1 } };
  const PATH = iepReportPath(MONTH_ID);
  const monthDetail = (over: Record<string, unknown> = {}) => detail(monthly, { status: "GENERATED", version: 3, ...over });
  const open = (detailBody: ReturnType<typeof ok> | null = ok(monthDetail()), listBody = page, routes: Parameters<typeof mockApi>[0] = {}) =>
    openMonthly({ [LIST]: [ok(listBody)], ...(detailBody ? { [PATH]: [detailBody] } : {}), ...routes }, MonthlyPage);

  it("reads the month as six numbered sections under a header that counts its weeks and goals, with the goals as a table of scores and a plain list", async () => {
    await open();

    await screen.findByRole("heading", { name: /Quantitative Progress Monitoring/ });
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent?.trim())).toEqual(["1Quantitative Progress Monitoring", "2Notes of the Month", "3Descriptive Observation", "4Recommendations for Parents", "5Weeks", "6Monthly Report"]);
    expect(screen.getByRole("heading", { level: 1, name: "IEP Monthly" })).toBeInTheDocument();
    // The goals are read as a plain table of scores, a column for each week, and then the goal told with what was done and how it went.
    const scores = within(screen.getByRole("table", { name: "Quantitative Progress Monitoring" }));
    expect(scores.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.replace(/\s+/g, " ").trim()))).toEqual([["Goal 1 Greets a classmate by name", "4", "4/5 Consistent"]]);
    expect(scores.getByRole("columnheader", { name: "W2" })).toBeInTheDocument();
    const goal = within(screen.getByRole("article", { name: "Goal 1" }));
    expect(goal.getByText("Greets a classmate by name")).toBeInTheDocument();
    expect(goal.getAllByText("Greeted two classmates with a prompt")).toHaveLength(2);
    expect(screen.queryByText("Month Score", { selector: ".label" })).toBeNull();
    expect(screen.getByText("Warm and eager")).toBeInTheDocument();
    const weeks = within(screen.getByRole("table", { name: "Weeks of the month" }));
    expect(weeks.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell").slice(0, 3).map((cell) => cell.textContent?.replace(/\s+/g, " ").trim()))[0]).toEqual(["Week 1", "2 Nov to 8 Nov 2026", "Approved"]);
    // The report of the month is told in the section of the report, under its weeks: there is no page of it to open.
    expect(screen.queryByRole("link", { name: "Open Report" })).toBeNull();
    expect(screen.getAllByRole("link", { name: "Open Week" }).length).toBeGreaterThan(0);
  });

  it("lets the SE teacher write the narrative, with Save off until it differs, and keeps what the server returns", async () => {
    const saved = monthDetail({ version: 4, current: { ...monthDetail().current, snapshot: reportSnapshot({ report_type: IepReportType.MONTHLY, narrative: "A steady month." }) } });
    const fetch = (await open(ok(monthDetail()), page, { [iepReportNarrativePath(MONTH_ID)]: [ok(saved)] })) as unknown as ReturnType<typeof vi.fn>;
    await screen.findByRole("heading", { name: /Descriptive Observation/ });
    expect(screen.getByText(IepMonthSectionText.NARRATIVE_EMPTY)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: IepMonthSectionText.EDIT_NARRATIVE }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await fireEvent.input(screen.getByRole("textbox"), { target: { value: "  A steady month.  " } });
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() => expect(fetch.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === "PUT")).toBe(true));
    const put = fetch.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === "PUT")!;
    expect(JSON.parse(String((put[1] as RequestInit).body))).toEqual({ expected_version: 3, narrative: "A steady month.", recommendations: [] });
    expect(await screen.findByText("A steady month.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("marks the narrative as still to write, and offers no pencil to a reader or once the report is with the coordinator", async () => {
    await open();
    await screen.findByRole("heading", { name: /Descriptive Observation/ });
    expect(document.getElementById("month-narrative")!.classList.contains("needed")).toBe(true);
    cleanup();

    await open(ok(monthDetail({ status: "COORDINATOR_REVIEW" })));
    await screen.findByRole("heading", { name: /Descriptive Observation/ });
    expect(screen.queryByRole("button", { name: IepMonthSectionText.EDIT_NARRATIVE })).toBeNull();
    expect(document.getElementById("month-narrative")!.classList.contains("needed")).toBe(false);
  });

  it("says the report is not made yet when the month has none", async () => {
    await open(null, { items: [], paging: { page: 1, size: 100, total: 0, total_pages: 0 } });

    await screen.findByRole("heading", { name: /Descriptive Observation/ });
    expect(screen.getAllByText(IepMonthSectionText.NO_REPORT).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: IepMonthSectionText.EDIT_NARRATIVE })).toBeNull();
  });
});

describe("/iep/students/[id]/monthly/[month]", () => {
  it("is the same document for the month the address names", async () => {
    const { page } = await import("$app/state");
    (page.params as Record<string, string>).month = "2026-11";
    try {
      await openMonthly({ [LIST]: [ok({ items: [monthly], paging: { page: 1, size: 100, total: 1, total_pages: 1 } })], [iepReportPath(MONTH_ID)]: [ok(detail(monthly, { status: "GENERATED" }))] }, MonthPage);

      const table = await screen.findByRole("table", { name: "Weeks of the month" });
      const rows = within(table).getAllByRole("row").slice(1);
      expect(rows.map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.replace(/\s+/g, " ").trim()))).toEqual([
        ["Week 1", "2 Nov to 8 Nov 2026", "Approved", "Open Week"],
        ["Week 2", "9 Nov to 15 Nov 2026", "No report yet Waiting for the week to be submitted", "Open Week"],
        ["Week 3", "16 Nov to 22 Nov 2026", "No report yet The week has not started", ""],
        ["Week 4", "23 Nov to 30 Nov 2026", "No report yet The week has not started", ""],
      ]);
      expect(within(rows[0]!).getByRole("link", { name: "Open Week" })).toHaveAttribute("href", "/iep/students/5d2c0000-0000-4000-8000-000000000001/weekly?week=2026-11-02");
      expect(within(rows[1]!).getByRole("link", { name: "Open Week" })).toHaveAttribute("href", "/iep/students/5d2c0000-0000-4000-8000-000000000001/weekly?week=2026-11-09");
    } finally {
      delete (page.params as Record<string, string>).month;
    }
  });
});
