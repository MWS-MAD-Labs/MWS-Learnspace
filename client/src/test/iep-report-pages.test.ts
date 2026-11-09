import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepEvidenceWeeksPath, iepReportDecisionPath, iepReportPath, iepReportPublicationsPath, iepReportPublishPath, iepReportQueuePath, iepReportSubmitPath, iepStudentReportsPath, iepStudentReportsWritePath } from "#lib/constants/api.ts";
import { ButtonLabel, IepPublishText, IepReportFormText, IepReportListText, IepStepText, IepReportQueueLabel, IepReportStageLabel, IepReportTabLabel, IepReportText } from "#lib/constants/copy.ts";
import { IepEvidenceState, IepReportStatus, IepReportType, IepReviewDecision } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { iepReportRoute, Route } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok, validAcademicYear } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { evidenceWeeks } from "./iep-evidence-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { REPORT_ID, REPORT_VERSION_ID, SECOND_REPORT_ID, WEEK, report, reportItem, reportList, reviewed } from "./iep-report-fixtures.ts";

const { goto, pageState } = vi.hoisted(() => ({ goto: vi.fn(), pageState: { params: {} as Record<string, string>, url: new URL("http://app.test/iep/reports") } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: StudentReportsRoute } = await import("../routes/(app)/iep/students/[id]/reports/+page.svelte");
const { default: Harness } = await import("./harness/IepStudentContextHarness.svelte");
const { default: ReportPage } = await import("../routes/(app)/iep/students/[id]/reports/[reportId]/+page.svelte");
const { default: QueuePage } = await import("../routes/(app)/iep/(overview)/reports/+page.svelte");
const { default: OverviewLayout } = await import("../routes/(app)/iep/(overview)/+layout.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const READER = [Permission.USE, Permission.IEP_READ];
const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const COORDINATOR = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
const DIRECTOR = [Permission.USE, Permission.IEP_READ, Permission.IEP_APPROVE];
const BOTH = [...COORDINATOR, Permission.IEP_APPROVE];

const as = (permissions: string[]) => {
  session.user = validMe({ permissions });
};
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const sent = (fetch: ReturnType<typeof vi.fn>, method: string, index = 0) => JSON.parse(String((calls(fetch, method)[index]![1] as RequestInit).body));
const rowsOf = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const cellsOf = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());

const LIST = iepStudentReportsPath(IEP_STUDENT_ID, { report_type: "WEEKLY", page: "1", size: "10" });
const ACADEMIC_YEARS = "/api/academic-years";
const REPORT = iepReportPath(REPORT_ID);
const queuePath = (over: Record<string, string> = {}) => iepReportQueuePath({ stage: "COORDINATOR", queue: "AWAITING", page: "1", size: "10", ...over });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-05T03:00:00Z"));
});

afterEach(() => {
  session.user = null;
  toast.clear();
  goto.mockClear();
  pageState.url = new URL("http://app.test/iep/reports");
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// Submitted weeks across the test year, so every period the dialog can offer has evidence.
const submittedWeek = (monday: string) => ({ week_starting: monday, state: IepEvidenceState.SUBMITTED, version: 2, entry_count: 1, submitted_at: "2026-09-21T03:00:00.000Z" });
const MONTHLY_LIST = iepStudentReportsPath(IEP_STUDENT_ID, { report_type: "MONTHLY", page: "1", size: "10" });
const ALL_REPORTS = iepStudentReportsPath(IEP_STUDENT_ID, { size: "100" });
const WEEKS_PATH = iepEvidenceWeeksPath(IEP_STUDENT_ID, { size: String(LIMITS.IEP_WEEKS_SIZE_MAX) });
const EVIDENCE_EVERYWHERE = { [WEEKS_PATH]: [ok(evidenceWeeks(["2026-07-13", "2026-08-10", "2026-09-14", "2026-10-12", "2026-11-02"].map(submittedWeek)))] };

describe("/iep/students/[id]/reports", () => {
  const open = async (permissions: string[] = WRITER, routes: Record<string, ReturnType<typeof ok>[]> = {}, list = reportList()) => {
    pageState.params = { id: IEP_STUDENT_ID };
    const fetch = mockApi({ [LIST]: [ok(list)], [ACADEMIC_YEARS]: [ok([validAcademicYear()])], ...routes });
    as(permissions);
    render(Harness, { component: StudentReportsRoute });
    await vi.waitFor(() => expect(screen.queryByText(IepReportText.LOADING)).toBeNull());
    return fetch;
  };

  it("shows when a report was shared with guardians, or that it was not", async () => {
    await open(WRITER, {}, reportList([reportItem({ published_at: "2026-09-22T03:00:00.000Z" }), reportItem({ id: SECOND_REPORT_ID })]));

    await screen.findByRole("table", { name: IepReportText.CAPTION });

    expect(cellsOf(rowsOf()[0]!)[2]).toContain("22 Sept 2026");
    expect(cellsOf(rowsOf()[1]!)[2]).toBe(IepPublishText.NOT_SHARED_CELL);
  });

  it("lists the reports with one value in each cell, and the period links to the report", async () => {
    await open(WRITER, {}, reportList([reportItem({ is_stale: true, version_number: 2 })]));

    await screen.findByRole("table", { name: IepReportText.CAPTION });

    expect(cellsOf(rowsOf()[0]!).slice(0, 5)).toEqual(["14 Sept to 20 Sept 2026", "Generated", "Not shared", "2", "Out of date"]);
    expect(screen.getByRole("link", { name: "14 Sept to 20 Sept 2026" })).toHaveAttribute("href", iepReportRoute(IEP_STUDENT_ID, REPORT_ID));
  });

  it("says there is nothing yet, and tries again after a failure", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    mockApi({ [LIST]: [{ status: 500, body: {} }, ok(reportList([]))] });
    as(WRITER);
    render(Harness, { component: StudentReportsRoute });

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByText(IepReportListText.EMPTY_WEEKLY)).toBeInTheDocument();
  });

  it("shows one type of report at a time, Weekly first, without a Type column", async () => {
    await open(WRITER);
    await screen.findByRole("table", { name: IepReportText.CAPTION });

    expect(screen.getAllByRole("radio").map((radio) => (radio as HTMLInputElement).labels?.[0]?.textContent?.trim())).toEqual(["Weekly", "Monthly", "Mid Semester", "Semester"]);
    expect(screen.getByRole("radio", { name: "Weekly" })).toBeChecked();
    expect(within(screen.getByRole("table")).queryByRole("columnheader", { name: "Type" })).toBeNull();
  });

  it("loads the list of another type, with its own empty text, and keeps the type in the address", async () => {
    const fetch = await open(WRITER, { [MONTHLY_LIST]: [ok(reportList([]))] });

    await userEvent.click(screen.getByRole("radio", { name: "Monthly" }));

    expect(await screen.findByText(IepReportListText.EMPTY_MONTHLY)).toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => String(url).includes("report_type=MONTHLY"))).toBe(true);
    expect(goto).toHaveBeenCalledWith(`/iep/students/${IEP_STUDENT_ID}/reports?report_type=MONTHLY`, { replaceState: true });
  });

  it("opens on the type named in the address, and on Weekly when the address names none that exists", async () => {
    pageState.url = new URL("http://app.test/iep/students/x/reports?report_type=SEMESTER");
    await open(WRITER, { [iepStudentReportsPath(IEP_STUDENT_ID, { report_type: "SEMESTER", page: "1", size: "10" })]: [ok(reportList([]))] });
    expect(await screen.findByText(IepReportListText.EMPTY_SEMESTER)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Semester" })).toBeChecked();
    cleanup();

    pageState.url = new URL("http://app.test/iep/students/x/reports?report_type=NOPE");
    await open(WRITER);
    expect(screen.getByRole("radio", { name: "Weekly" })).toBeChecked();
  });

  it("offers Generate Report to someone who writes, and not to a reader", async () => {
    await open(WRITER);
    expect(screen.getByRole("button", { name: IepReportText.GENERATE })).toBeInTheDocument();
    cleanup();

    await open(READER);
    expect(screen.queryByRole("button", { name: IepReportText.GENERATE })).toBeNull();
  });

  describe("generating a report", () => {
    const openDialog = async (routes: Record<string, ReturnType<typeof ok>[]> = {}, list = reportList([])) => {
      const fetch = await open(WRITER, { ...EVIDENCE_EVERYWHERE, [ALL_REPORTS]: [ok(list)], ...routes }, list);
      await userEvent.click(screen.getByRole("button", { name: IepReportText.GENERATE }));
      return { fetch, dialog: await screen.findByRole("dialog", { name: IepReportFormText.GENERATE_TITLE }) };
    };

    it("starts on the current weekly period without an extra hint", async () => {
      const { dialog } = await openDialog();

      expect(within(dialog).getByText("Weekly")).toBeInTheDocument();
      expect(within(dialog).queryByRole("button", { name: new RegExp(IepReportFormText.TYPE_LABEL) })).toBeNull();
      expect(within(dialog).getByRole("button", { name: new RegExp(IepReportFormText.PERIOD_LABEL) })).toHaveTextContent("2 Nov to 8 Nov 2026");
    });

    it("builds the type whose list is open, and lists the months of the year for Monthly", async () => {
      await open(WRITER, { ...EVIDENCE_EVERYWHERE, [ALL_REPORTS]: [ok(reportList([]))], [MONTHLY_LIST]: [ok(reportList([]))] }, reportList([]));
      await userEvent.click(screen.getByRole("radio", { name: "Monthly" }));
      await userEvent.click(await screen.findByRole("button", { name: IepReportText.GENERATE }));
      const dialog = await screen.findByRole("dialog", { name: IepReportFormText.GENERATE_TITLE });

      expect(within(dialog).getByText("Monthly")).toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole("button", { name: new RegExp(IepReportFormText.PERIOD_LABEL) }));

      expect(screen.getAllByRole("option").map((option) => option.textContent?.trim())).toEqual(["November 2026", "October 2026", "September 2026", "August 2026", "July 2026"]);
    });

    it("offers only the periods that hold a submitted week", async () => {
      const { dialog } = await openDialog({ [WEEKS_PATH]: [ok(evidenceWeeks([submittedWeek("2026-10-12"), submittedWeek("2026-10-26")]))] });

      await userEvent.click(within(dialog).getByRole("button", { name: new RegExp(IepReportFormText.PERIOD_LABEL) }));
      expect(screen.getAllByRole("option").map((option) => option.textContent?.trim())).toEqual(["26 Oct to 1 Nov 2026", "12 Oct to 18 Oct 2026"]);
    });

    it("says there is no evidence yet, links to Weekly Evidence, and keeps Generate off", async () => {
      const { dialog } = await openDialog({ [WEEKS_PATH]: [ok(evidenceWeeks([]))] });

      expect(within(dialog).getByText(IepStepText.NO_PERIOD_WITH_EVIDENCE, { exact: false })).toBeInTheDocument();
      expect(within(dialog).getByRole("link", { name: "Weekly Evidence" })).toHaveAttribute("href", `/iep/students/${IEP_STUDENT_ID}/evidence`);
      expect(within(dialog).getByRole("button", { name: IepReportFormText.GENERATE_CONFIRM })).toBeDisabled();
    });

    it("leaves out a period whose report is approved or in review, and offers the ones that can be built again", async () => {
      const approved = reportItem({ id: REPORT_ID, period_start: "2026-11-02", period_end: "2026-11-08", status: IepReportStatus.APPROVED });
      const sentBack = reportItem({ id: SECOND_REPORT_ID, period_start: "2026-10-12", period_end: "2026-10-18", status: IepReportStatus.REVISION_REQUESTED });
      const { dialog } = await openDialog({}, reportList([approved, sentBack]));

      expect(within(dialog).getByRole("button", { name: new RegExp(IepReportFormText.PERIOD_LABEL) })).toHaveTextContent("12 Oct to 18 Oct 2026");
      await userEvent.click(within(dialog).getByRole("button", { name: new RegExp(IepReportFormText.PERIOD_LABEL) }));
      expect(screen.getAllByRole("option").map((option) => option.textContent?.trim())).toEqual(["12 Oct to 18 Oct 2026", "14 Sept to 20 Sept 2026"]);
    });

    it("offers an approved period again when its evidence changed", async () => {
      const stale = reportItem({ period_start: "2026-11-02", period_end: "2026-11-08", status: IepReportStatus.APPROVED, is_stale: true });
      const { dialog } = await openDialog({}, reportList([stale]));

      expect(within(dialog).getByRole("button", { name: new RegExp(IepReportFormText.PERIOD_LABEL) })).toHaveTextContent("2 Nov to 8 Nov 2026");
    });

    it("says every period already has a report when nothing is left to build, and keeps Generate off", async () => {
      const review = reportItem({ period_start: "2026-11-02", period_end: "2026-11-08", status: IepReportStatus.COORDINATOR_REVIEW });
      const { dialog } = await openDialog({ [WEEKS_PATH]: [ok(evidenceWeeks([submittedWeek("2026-11-02")]))] }, reportList([review]));

      expect(within(dialog).getByText(IepStepText.ALL_PERIODS_TAKEN)).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: IepReportFormText.GENERATE_CONFIRM })).toBeDisabled();
    });

    it("builds the report, opens it, and sends a first report with version 0", async () => {
      const fetch = (await openDialog({ [iepStudentReportsWritePath(IEP_STUDENT_ID)]: [ok(report())] })).fetch;

      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: IepReportFormText.GENERATE_CONFIRM }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(sent(fetch, "POST")).toEqual({ report_type: IepReportType.WEEKLY, period_start: "2026-11-02", expected_version: 0 });
      await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(iepReportRoute(IEP_STUDENT_ID, REPORT_ID)));
      expect(toast.items.map((item) => item.message)).toContain(IepReportText.GENERATED);
    });

    it("sends the version of a report that exists for the period, as a new version", async () => {
      const existing = reportItem({ period_start: "2026-11-02", period_end: "2026-11-08", version: 4 });
      const fetch = (await openDialog({ [iepStudentReportsWritePath(IEP_STUDENT_ID)]: [ok(report())] }, reportList([existing]))).fetch;

      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: IepReportFormText.GENERATE_CONFIRM }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(sent(fetch, "POST").expected_version).toBe(4);
      expect(toast.items.map((item) => item.message)).toContain(IepReportText.GENERATED_AGAIN);
    });

    it("shows what the server refused and keeps the dialog", async () => {
      const { dialog } = await openDialog({ [iepStudentReportsWritePath(IEP_STUDENT_ID)]: [{ status: 400, body: { errors: "No submitted weekly evidence was found in this period" } }] });

      await userEvent.click(within(dialog).getByRole("button", { name: IepReportFormText.GENERATE_CONFIRM }));

      expect(await within(dialog).findByText("No submitted weekly evidence was found in this period")).toBeInTheDocument();
      expect(goto).not.toHaveBeenCalled();
    });
  });

  it("sends someone with no part in the IEP home, and asks the server for nothing", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    const fetch = mockApi({});
    as([Permission.USE]);
    render(Harness, { component: StudentReportsRoute });

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true }));
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("/iep/reports/[id]", () => {
  const SUBMIT = iepReportSubmitPath(REPORT_ID);
  const open = async (data = report(), permissions: string[] = WRITER, routes: Record<string, ReturnType<typeof ok>[]> = {}) => {
    pageState.params = { id: IEP_STUDENT_ID, reportId: REPORT_ID };
    const fetch = mockApi({ [REPORT]: [ok(data)], ...routes });
    as(permissions);
    render(ReportPage);
    await screen.findByText(IepReportText.GENERATED_BY, { exact: false });
    return fetch;
  };

  it("shows the period, the status, the goals with their latest score, and each week of evidence", async () => {
    await open();

    expect(screen.getByText(/Weekly: 14 Sept to 20 Sept 2026/)).toBeInTheDocument();
    expect(screen.getByText("Generated")).toBeInTheDocument();
    const goal = screen.getByRole("article", { name: "Greets a classmate by name" });
    expect(within(goal).getByText("4")).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "14 Sept to 20 Sept 2026 Greets a classmate by name" })).toBeInTheDocument();
    expect(screen.getByText("Greeted two classmates with a prompt")).toBeInTheDocument();
    expect(screen.getByText(IepReportText.NO_REVIEWS)).toBeInTheDocument();
  });

  it("goes back to the list of the type of the report", async () => {
    await open(report({ report_type: IepReportType.MONTHLY, period_start: "2026-09-01", period_end: "2026-09-30" }));

    expect(screen.getByRole("link", { name: IepReportText.BACK_TO_REPORTS })).toHaveAttribute("href", `/iep/students/${IEP_STUDENT_ID}/reports?report_type=MONTHLY`);
  });

  it("warns when the evidence changed after the report was generated", async () => {
    await open(report({ is_stale: true, can_submit: false }));
    expect(screen.getByText(IepReportText.STALE_REPORT)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepReportText.SUBMIT })).toBeNull();
  });

  it("shows a reader the report without any button", async () => {
    await open(report({ can_generate: false, can_submit: false, can_review: false }), READER);
    for (const name of [IepReportText.SUBMIT, IepReportText.GENERATE_AGAIN, IepReportText.APPROVE, IepReportText.REQUEST_REVISION]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("sends the report for review with the versions it was read at, and shows the new state", async () => {
    const inReview = report({ status: IepReportStatus.COORDINATOR_REVIEW, version: 2, can_submit: false, can_generate: false, reviews: [reviewed(IepReviewDecision.SUBMITTED)] });
    const fetch = await open(report({ version: 1 }), WRITER, { [SUBMIT]: [ok(inReview)] });

    await userEvent.click(screen.getByRole("button", { name: IepReportText.SUBMIT }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ expected_version: 1, expected_report_version_id: REPORT_VERSION_ID });
    expect(await screen.findByText("Coordinator Review")).toBeInTheDocument();
    expect(screen.getByText("Sent for review")).toBeInTheDocument();
    expect(toast.items.map((item) => item.message)).toContain(IepReportText.SUBMITTED_DONE);
  });

  it("builds the report again from its period", async () => {
    const again = report({ version: 2, current: { ...report().current, version_number: 2 } });
    const fetch = await open(report(), WRITER, { [iepStudentReportsWritePath(IEP_STUDENT_ID)]: [ok(again)] });

    await userEvent.click(screen.getByRole("button", { name: IepReportText.GENERATE_AGAIN }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ report_type: IepReportType.WEEKLY, period_start: WEEK, expected_version: 1 });
    expect(toast.items.map((item) => item.message)).toContain(IepReportText.GENERATED_AGAIN);
  });

  describe("reviewing", () => {
    const waiting = (status = IepReportStatus.COORDINATOR_REVIEW) => report({ status, version: 2, can_submit: false, can_generate: false, can_review: true });

    it("approves as the coordinator after asking, at the coordinator endpoint", async () => {
      vi.spyOn(confirm, "ask").mockResolvedValue(true);
      const approved = report({ status: IepReportStatus.APPROVED, version: 3, can_review: false, reviews: [reviewed(IepReviewDecision.COORDINATOR_APPROVED)] });
      const fetch = await open(waiting(), COORDINATOR, { [iepReportDecisionPath(REPORT_ID, "coordinator")]: [ok(approved)] });

      await userEvent.click(screen.getByRole("button", { name: IepReportText.APPROVE }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(sent(fetch, "POST")).toEqual({ command: "APPROVE", expected_version: 2, expected_report_version_id: REPORT_VERSION_ID });
      expect(await screen.findByText("Approved by the coordinator")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: IepReportText.APPROVE })).toBeNull();
    });

    it("approves as the director at the director endpoint", async () => {
      vi.spyOn(confirm, "ask").mockResolvedValue(true);
      const fetch = await open(waiting(IepReportStatus.DIRECTOR_REVIEW), DIRECTOR, { [iepReportDecisionPath(REPORT_ID, "director")]: [ok(report({ status: IepReportStatus.APPROVED, can_review: false }))] });

      await userEvent.click(screen.getByRole("button", { name: IepReportText.APPROVE }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(String(calls(fetch, "POST")[0]![0])).toContain("director-decision");
    });

    it("sends nothing when the answer is no", async () => {
      vi.spyOn(confirm, "ask").mockResolvedValue(false);
      const fetch = await open(waiting(), COORDINATOR);

      await userEvent.click(screen.getByRole("button", { name: IepReportText.APPROVE }));

      expect(calls(fetch, "POST")).toHaveLength(0);
    });

    it("asks for a revision with a comment that is required and limited", async () => {
      const revised = report({ status: IepReportStatus.REVISION_REQUESTED, version: 3, can_review: false, can_submit: true, reviews: [reviewed(IepReviewDecision.COORDINATOR_REVISION_REQUESTED, { comment: "Add the home connection" })] });
      const fetch = await open(waiting(), COORDINATOR, { [iepReportDecisionPath(REPORT_ID, "coordinator")]: [ok(revised)] });

      await userEvent.click(screen.getByRole("button", { name: IepReportText.REQUEST_REVISION }));
      const dialog = screen.getByRole("dialog", { name: IepReportFormText.REVISION_TITLE });
      expect(within(dialog).getByLabelText(IepReportFormText.COMMENT_LABEL)).toHaveAttribute("maxlength", "2000");
      expect(within(dialog).getByRole("button", { name: IepReportFormText.REVISION_CONFIRM })).toBeDisabled();
      expect(calls(fetch, "POST")).toHaveLength(0);

      await fireEvent.input(within(dialog).getByLabelText(IepReportFormText.COMMENT_LABEL), { target: { value: "  Add the home connection  " } });
      await userEvent.click(within(dialog).getByRole("button", { name: IepReportFormText.REVISION_CONFIRM }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(sent(fetch, "POST")).toEqual({ command: "REQUEST_REVISION", comment: "Add the home connection", expected_version: 2, expected_report_version_id: REPORT_VERSION_ID });
      expect(await screen.findByText("Add the home connection")).toBeInTheDocument();
      expect(toast.items.map((item) => item.message)).toContain(IepReportText.REVISION_DONE);
    });

    it("reloads the report and says so when someone decided first", async () => {
      vi.spyOn(confirm, "ask").mockResolvedValue(true);
      const fetch = await open(waiting(), COORDINATOR, { [iepReportDecisionPath(REPORT_ID, "coordinator")]: [{ status: 409, body: { errors: "The report was generated again. Reload and try again." } }] });

      await userEvent.click(screen.getByRole("button", { name: IepReportText.APPROVE }));

      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain("The report was generated again. Reload and try again."));
      expect(fetch.mock.calls.filter(([input]) => String(input).endsWith(REPORT)).length).toBeGreaterThan(1);
    });

    it("shows the review trail with the comment of a revision", async () => {
      await open(report({ status: IepReportStatus.REVISION_REQUESTED, can_submit: true, reviews: [reviewed(IepReviewDecision.SUBMITTED), reviewed(IepReviewDecision.COORDINATOR_REVISION_REQUESTED, { id: "f6a30000-0000-4000-8000-000000000002", comment: "Too short" })] }));

      expect(screen.getByText("Sent for review")).toBeInTheDocument();
      expect(screen.getByText("Revision requested by the coordinator")).toBeInTheDocument();
      expect(screen.getByText("Too short")).toBeInTheDocument();
    });
  });

  it("says the report cannot be opened for a student out of reach, and tries again after a failure", async () => {
    pageState.params = { id: IEP_STUDENT_ID, reportId: REPORT_ID };
    mockApi({ [REPORT]: [{ status: 403, body: { errors: "x" } }] });
    as(READER);
    render(ReportPage);
    expect(await screen.findByText(IepReportText.FAILED_TITLE)).toBeInTheDocument();
    cleanup();

    mockApi({ [REPORT]: [{ status: 500, body: {} }, ok(report())] });
    render(ReportPage);
    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));
    expect(await screen.findByText(IepReportText.GENERATED_BY, { exact: false })).toBeInTheDocument();
  });

  it("sends someone with no part in the IEP home", async () => {
    pageState.params = { id: IEP_STUDENT_ID, reportId: REPORT_ID };
    const fetch = mockApi({});
    as([Permission.USE]);
    render(ReportPage);

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true }));
    expect(fetch).not.toHaveBeenCalled();
  });
});


describe("/iep/reports/[id] (sharing with guardians)", () => {
  const PUBLISH = iepReportPublishPath(REPORT_ID);
  const PUBLICATIONS = iepReportPublicationsPath(REPORT_ID);
  const approved = (over: Record<string, unknown> = {}) => report({ status: IepReportStatus.APPROVED, version: 4, can_generate: false, can_submit: false, can_review: false, ...over });
  const shared = (over: Record<string, unknown> = {}) => ({ number: 1, report_version: 1, published_at: "2026-09-22T03:00:00.000Z", published_by: "coord@millennia21.id", guardian_count: 2, acknowledged_count: 1, ...over });
  const publications = (guardians = [
    { id: "f1000000-0000-4000-8000-000000000001", full_name: "Siti Ibu", relationship: "MOTHER", acknowledged_at: "2026-09-23T03:00:00.000Z" },
    { id: "f1000000-0000-4000-8000-000000000002", full_name: "Joko Ayah", relationship: "FATHER", acknowledged_at: null },
  ]) => ({ items: [{ id: "f2000000-0000-4000-8000-000000000001", number: 1, status: "PUBLISHED", report_version: 1, published_at: "2026-09-22T03:00:00.000Z", published_by: "coord@millennia21.id", guardians }] });
  const open = async (data = approved(), permissions: string[] = COORDINATOR, routes: Record<string, ReturnType<typeof ok>[]> = {}) => {
    pageState.params = { id: IEP_STUDENT_ID, reportId: REPORT_ID };
    const fetch = mockApi({ [REPORT]: [ok(data)], ...routes });
    as(permissions);
    render(ReportPage);
    await screen.findByText(IepReportText.GENERATED_BY, { exact: false });
    return fetch;
  };

  it("offers Publish to Guardians on an approved report, asks first, then shows who has read it", async () => {
    const ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    const fetch = await open(approved({ can_publish: true }), COORDINATOR, {
      [PUBLISH]: [ok(approved({ publication: shared(), can_publish: false }))],
      [PUBLICATIONS]: [ok(publications())],
    });
    expect(screen.getByText(IepPublishText.NOT_SHARED)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: IepPublishText.PUBLISH }));

    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: IepPublishText.CONFIRM_TITLE }));
    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ expected_version: 4, expected_report_version_id: REPORT_VERSION_ID });
    expect(await screen.findByText("1 / 2 guardians have read it")).toBeInTheDocument();
    expect(screen.getByText("Siti Ibu")).toBeInTheDocument();
    expect(screen.getByText(IepPublishText.NOT_READ)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepPublishText.PUBLISH })).toBeNull();
  });

  it("does not publish when the coordinator says no", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(false);
    const fetch = await open(approved({ can_publish: true }));

    await userEvent.click(screen.getByRole("button", { name: IepPublishText.PUBLISH }));

    expect(calls(fetch, "POST")).toHaveLength(0);
  });

  it("offers Publish Again when a newer version is approved, and says so", async () => {
    await open(approved({ can_publish: true, publication: shared({ report_version: 1 }), current: { ...report().current, version_number: 2 } }), COORDINATOR, { [PUBLICATIONS]: [ok(publications())] });

    expect(screen.getByRole("button", { name: IepPublishText.PUBLISH_AGAIN })).toBeInTheDocument();
    expect(screen.getByText(IepPublishText.NEWER_NOT_SHARED)).toBeInTheDocument();
  });

  it("shows readers who the report was shared with, but no button", async () => {
    await open(approved({ publication: shared() }), READER, { [PUBLICATIONS]: [ok(publications())] });

    expect(await screen.findByText("Siti Ibu")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepPublishText.PUBLISH })).toBeNull();
    expect(screen.queryByRole("button", { name: IepPublishText.PUBLISH_AGAIN })).toBeNull();
  });

  it("shows nothing about sharing for a report that cannot be shared and was not", async () => {
    await open(report(), WRITER);

    expect(screen.queryByText(IepPublishText.TITLE)).toBeNull();
  });
});

describe("/iep/reports (the review queue)", () => {
  const open = async (permissions: string[], routes: Record<string, ReturnType<typeof ok>[]> = {}) => {
    const fetch = mockApi({ [queuePath()]: [ok(reportList([reportItem({ status: IepReportStatus.COORDINATOR_REVIEW }), reportItem({ id: SECOND_REPORT_ID, student: { id: IEP_STUDENT_ID, full_name: "Budi Santoso" }, report_type: IepReportType.MONTHLY, period_start: "2026-09-01", period_end: "2026-09-30", status: IepReportStatus.COORDINATOR_REVIEW })]))], ...routes });
    as(permissions);
    render(QueuePage);
    await screen.findByRole("table", { name: IepReportText.QUEUE_CAPTION });
    return fetch;
  };

  it("lists what waits for review, the student first, one value in each cell", async () => {
    await open(COORDINATOR);

    expect(cellsOf(rowsOf()[0]!).slice(0, 6)).toEqual(["Alya Putri", "Weekly", "14 Sept to 20 Sept 2026", "Coordinator Review", "Not shared", "1"]);
    expect(cellsOf(rowsOf()[1]!)[0]).toBe("Budi Santoso");
    expect(screen.getByRole("link", { name: "1 Sept to 30 Sept 2026" })).toHaveAttribute("href", iepReportRoute(IEP_STUDENT_ID, SECOND_REPORT_ID));
  });

  it("asks for the coordinator's queue, and has no stage choice for someone who is only a coordinator", async () => {
    const fetch = await open(COORDINATOR);

    expect(String(fetch.mock.calls.at(-1)![0])).toContain("stage=COORDINATOR");
    expect(screen.queryByRole("button", { name: new RegExp(`^${IepReportText.STAGE_LABEL}`) })).toBeNull();
  });

  it("asks for the director's queue for a director", async () => {
    const fetch = mockApi({ [queuePath({ stage: "DIRECTOR" })]: [ok(reportList([]))] });
    as(DIRECTOR);
    render(QueuePage);

    expect(await screen.findByText(IepReportText.QUEUE_EMPTY)).toBeInTheDocument();
    expect(String(fetch.mock.calls.at(-1)![0])).toContain("stage=DIRECTOR");
  });

  it("lets someone who is both choose the stage", async () => {
    const fetch = await open(BOTH, { [queuePath({ stage: "DIRECTOR" })]: [ok(reportList([]))] });

    await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${IepReportText.STAGE_LABEL}`) }));
    expect(screen.getAllByRole("option").map((option) => option.textContent?.trim())).toEqual([IepReportStageLabel.COORDINATOR, IepReportStageLabel.DIRECTOR]);
    await userEvent.click(screen.getByRole("option", { name: IepReportStageLabel.DIRECTOR }));

    expect(await screen.findByText(IepReportText.QUEUE_EMPTY)).toBeInTheDocument();
    expect(String(fetch.mock.calls.at(-1)![0])).toContain("stage=DIRECTOR");
  });

  it("filters by the state and by the type, from the first page", async () => {
    const fetch = await open(COORDINATOR, {
      [queuePath({ queue: "APPROVED" })]: [ok(reportList([]))],
      [queuePath({ queue: "APPROVED", report_type: "MONTHLY" })]: [ok(reportList([]))],
    });

    await userEvent.click(screen.getByRole("button", { name: new RegExp(IepReportText.QUEUE_LABEL) }));
    await userEvent.click(screen.getByRole("option", { name: IepReportQueueLabel.APPROVED }));
    await userEvent.click(await screen.findByRole("button", { name: new RegExp(IepReportText.TYPE_LABEL) }));
    await userEvent.click(screen.getByRole("option", { name: "Monthly" }));

    await vi.waitFor(() => expect(String(fetch.mock.calls.at(-1)![0])).toContain("report_type=MONTHLY"));
    expect(String(fetch.mock.calls.at(-1)![0])).toContain("queue=APPROVED");
    expect(String(fetch.mock.calls.at(-1)![0])).toContain("page=1");
  });

  it("tries again after a failure", async () => {
    mockApi({ [queuePath()]: [{ status: 500, body: {} }, ok(reportList([]))] });
    as(COORDINATOR);
    render(QueuePage);

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByText(IepReportText.QUEUE_EMPTY)).toBeInTheDocument();
  });

  it("sends someone who reviews nothing back to the students, and asks the server for nothing", async () => {
    const fetch = mockApi({});
    as(WRITER);
    render(QueuePage);

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.IEP, { replaceState: true }));
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("the IEP sections", () => {
  const children = createRawSnippet(() => ({ render: () => "<p>Content</p>" }));
  const tabs = () => screen.queryByRole("navigation", { name: IepReportTabLabel.NAVIGATION });

  it("shows the Report Reviews tab only to a coordinator or a director", () => {
    pageState.url = new URL("http://app.test/iep");
    as(READER);
    render(OverviewLayout, { children });
    expect(tabs()).toBeNull();
    expect(screen.getByText("Content")).toBeInTheDocument();
    cleanup();

    as(COORDINATOR);
    render(OverviewLayout, { children });
    expect(within(tabs()!).getAllByRole("link").map((link) => link.textContent)).toEqual([IepReportTabLabel.STUDENTS, IepReportTabLabel.REVIEWS]);
    expect(within(tabs()!).getByRole("link", { name: IepReportTabLabel.STUDENTS })).toHaveAttribute("aria-current", "page");
    cleanup();

    as(DIRECTOR);
    render(OverviewLayout, { children });
    expect(tabs()).not.toBeNull();
  });
});
