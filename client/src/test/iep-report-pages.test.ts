import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepReportDecisionPath, iepReportPath, iepReportPublicationsPath, iepReportPublishPath, iepReportSubmitPath, iepStudentReportsPath } from "#lib/constants/api.ts";
import { ButtonLabel, IepPrintText, IepPublishText, IepReportFormText, IepPeriodText, IepReportText } from "#lib/constants/copy.ts";
import { IepReportStatus, IepReportType, IepReviewDecision } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { iepReportRoute, Route } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { REPORT_ID, REPORT_VERSION_ID, SECOND_REPORT_ID, report, reportItem, reportList, reportSnapshot, reviewed } from "./iep-report-fixtures.ts";

const { goto, pageState } = vi.hoisted(() => ({ goto: vi.fn(), pageState: { params: {} as Record<string, string>, url: new URL("http://app.test/iep/reports") } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: StudentReportsRoute } = await import("../routes/(app)/iep/students/[id]/reports/+page.svelte");
const { default: Harness } = await import("./harness/IepStudentContextHarness.svelte");
const { default: ReportPage } = await import("../routes/(app)/iep/students/[id]/reports/[reportId]/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const READER = [Permission.USE, Permission.IEP_READ];
const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const COORDINATOR = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
const DIRECTOR = [Permission.USE, Permission.IEP_READ, Permission.IEP_APPROVE];

const as = (permissions: string[]) => {
  session.user = validMe({ permissions });
};
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const sent = (fetch: ReturnType<typeof vi.fn>, method: string, index = 0) => JSON.parse(String((calls(fetch, method)[index]![1] as RequestInit).body));
const rowsOf = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const cellsOf = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());

const LIST = iepStudentReportsPath(IEP_STUDENT_ID, { page: "1", size: "10" });
const REPORT = iepReportPath(REPORT_ID);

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

describe("/iep/students/[id]/reports", () => {
  const open = async (permissions: string[] = WRITER, routes: Record<string, ReturnType<typeof ok>[]> = {}, list = reportList()) => {
    pageState.params = { id: IEP_STUDENT_ID };
    const fetch = mockApi({ [LIST]: [ok(list)], ...routes });
    as(permissions);
    render(Harness, { component: StudentReportsRoute });
    await vi.waitFor(() => expect(screen.queryByText(IepReportText.LOADING)).toBeNull());
    return fetch;
  };
  const pick = async (label: string, option: string) => {
    await userEvent.click(screen.getByRole("button", { name: new RegExp(label) }));
    await userEvent.click(await screen.findByRole("option", { name: option }));
  };

  it("lists the reports of every type with one value in each cell, and the period links to the report", async () => {
    await open(WRITER, {}, reportList([reportItem({ is_stale: true, version_number: 2 })]));

    await screen.findByRole("table", { name: IepReportText.CAPTION });

    expect(cellsOf(rowsOf()[0]!).slice(0, 6)).toEqual(["Weekly", "14 Sept to 20 Sept 2026", "Generated", "Not shared", "Needs update", "21 Sept"]);
    expect(screen.getByRole("link", { name: "14 Sept to 20 Sept 2026" })).toHaveAttribute("href", iepReportRoute(IEP_STUDENT_ID, REPORT_ID));
  });

  it("shows when a report was shared with guardians, or that it was not", async () => {
    await open(WRITER, {}, reportList([reportItem({ published_at: "2026-09-22T03:00:00.000Z" }), reportItem({ id: SECOND_REPORT_ID })]));

    await screen.findByRole("table", { name: IepReportText.CAPTION });

    expect(cellsOf(rowsOf()[0]!)[3]).toContain("22 Sept 2026");
    expect(cellsOf(rowsOf()[1]!)[3]).toBe(IepPublishText.NOT_SHARED_CELL);
  });

  it("says there is nothing yet, and tries again after a failure", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    mockApi({ [LIST]: [{ status: 500, body: {} }, ok(reportList([]))] });
    as(WRITER);
    render(Harness, { component: StudentReportsRoute });

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByText(IepReportText.EMPTY)).toBeInTheDocument();
  });

  it("has no button to generate: reports are made from the weekly evidence and the monthly and semester tabs", async () => {
    await open(WRITER);
    await screen.findByRole("table", { name: IepReportText.CAPTION });

    expect(screen.queryByRole("button", { name: IepReportText.GENERATE })).toBeNull();
  });

  it("filters by type, and the type goes to the server", async () => {
    const SEMESTER = iepStudentReportsPath(IEP_STUDENT_ID, { report_type: "SEMESTER", page: "1", size: "10" });
    const fetch = await open(WRITER, { [SEMESTER]: [ok(reportList([reportItem({ report_type: IepReportType.SEMESTER, period_start: "2026-09-01", period_end: "2026-09-30" })]))] });
    await screen.findByRole("table", { name: IepReportText.CAPTION });

    await pick(IepReportText.TYPE_LABEL, "Semester");

    await vi.waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url).includes("report_type=SEMESTER"))).toBe(true));
    expect(await screen.findByText("1 Sept to 30 Sept 2026")).toBeInTheDocument();
  });

  it("filters by status, and the status goes to the server", async () => {
    const REVIEW = iepStudentReportsPath(IEP_STUDENT_ID, { status: "COORDINATOR_REVIEW", page: "1", size: "10" });
    const fetch = await open(WRITER, { [REVIEW]: [ok(reportList([]))] });
    await screen.findByRole("table", { name: IepReportText.CAPTION });

    await pick(IepPeriodText.STATUS_LABEL, "Coordinator Review");

    await vi.waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url).includes("status=COORDINATOR_REVIEW"))).toBe(true));
    expect(await screen.findByText(IepReportText.EMPTY)).toBeInTheDocument();
  });

  it("opens on the type a link asked for, and on every type when the address names none that exists", async () => {
    pageState.url = new URL("http://app.test/iep/students/x/reports?report_type=SEMESTER");
    await open(WRITER, { [iepStudentReportsPath(IEP_STUDENT_ID, { report_type: "SEMESTER", page: "1", size: "10" })]: [ok(reportList([]))] });
    expect(screen.getByRole("button", { name: new RegExp(IepReportText.TYPE_LABEL) })).toHaveTextContent("Semester");
    cleanup();

    pageState.url = new URL("http://app.test/iep/students/x/reports?report_type=NOPE");
    await open(WRITER);
    expect(screen.getByRole("button", { name: new RegExp(IepReportText.TYPE_LABEL) })).toHaveTextContent(IepReportText.ALL_TYPES);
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
    render(Harness, { component: ReportPage });
    await screen.findByText(/^Prepared by/);
    return fetch;
  };

  it("titles the report briefly, and says who prepared it without a version while it is the first", async () => {
    await open();

    expect(screen.getByRole("heading", { level: 1, name: /Weekly Report/ })).toBeInTheDocument();
    expect(screen.getByText("14 Sept to 20 Sept 2026")).toBeInTheDocument();
    expect(screen.getByText("Generated")).toBeInTheDocument();
    expect(screen.getByText("Prepared by sari, 21 Sept")).toBeInTheDocument();
    expect(screen.queryByText(/Version|Generated By/)).toBeNull();
  });

  it("groups the goals under the long term goal they follow, with the short term goal each follows", async () => {
    const snapshot = reportSnapshot();
    const goal = { ...snapshot.goals[0]!, short_goal: { id: "e4d40000-0000-4000-8000-000000000001", number: "1.1" }, long_goal: { id: "e3c30000-0000-4000-8000-000000000001", number: "1", area: "Area Membaca", statement: "Reads a text alone" } };
    await open(report({ current: { ...report().current, snapshot: { ...snapshot, goals: [goal] } } }));

    const group = within(screen.getByRole("region", { name: `${IepReportText.LONG_GOAL} 1` }));
    expect(group.getByText("Area Membaca")).toBeInTheDocument();
    expect(group.getByText("Reads a text alone")).toBeInTheDocument();
    expect(group.getByText("Greets a classmate by name")).toBeInTheDocument();
    expect(group.getByText(`${IepReportText.FROM_SHORT} 1.1`)).toBeInTheDocument();
  });

  it("shows a report made before the goals followed the IEP as one list with no long term goal heading", async () => {
    await open();

    expect(screen.queryByRole("region", { name: new RegExp(IepReportText.LONG_GOAL) })).toBeNull();
    expect(screen.getByText("Greets a classmate by name")).toBeInTheDocument();
  });

  it("offers Print to anyone who reads the report, and it opens the sheet of that report", async () => {
    await open(report(), READER);

    await userEvent.click(screen.getByRole("button", { name: IepPrintText.PRINT }));

    expect(goto).toHaveBeenLastCalledWith(`/iep/students/${IEP_STUDENT_ID}/reports/${REPORT_ID}/print`);
  });

  it("adds the update number from the second version on", async () => {
    await open(report({ version: 2, current: { ...report().current, version_number: 2 } }));

    expect(screen.getByText("Prepared by sari, 21 Sept, update 2")).toBeInTheDocument();
  });

  it("reads like a report: the student, a section for each goal with the score in words, and no table of fields", async () => {
    await open();

    expect(screen.queryByRole("heading", { name: "Alya Putri" })).toBeNull();
    expect(screen.getByText("1 goal, 1 week of notes")).toBeInTheDocument();
    const goal = screen.getByRole("article", { name: "Greets a classmate by name" });
    expect(within(goal).getByRole("img", { name: "Score 4 of 5" })).toBeInTheDocument();
    for (const label of ["Score", "Support Provided/Strategy Used", "Response/Outcome"]) expect(within(goal).getByText(label)).toBeInTheDocument();
    expect(within(goal).getByText("Picture cards")).toBeInTheDocument();
    // The score is the bar, a small 4/5 and one word in a badge, not a sentence with a comma.
    expect(within(goal).getByText("4/5")).toBeInTheDocument();
    expect(within(goal).getByText("Consistent")).toBeInTheDocument();
    expect(within(goal).getByText("Goal 1")).toBeInTheDocument();
    expect(within(goal).getByText("Active")).toBeInTheDocument();
    expect(within(goal).getByText("Greeted two classmates with a prompt")).toBeInTheDocument();
    // What was seen of the whole week stands apart from the goals.
    const notes = screen.getByRole("article", { name: IepReportText.WEEK_NOTES_TITLE });
    for (const label of ["B. Strengths Observed This Week", "C. Challenges / Areas Needing Support", "D. Home-School Connection", "Special Note"]) expect(within(notes).getByText(label)).toBeInTheDocument();
    expect(within(notes).getByText("Practise names at dinner")).toBeInTheDocument();
    expect(within(notes).getByText("Math was heavy this week")).toBeInTheDocument();
    expect(within(goal).queryByText("Earlier Weeks")).toBeNull();
    expect(screen.queryByText(/Latest Score|Weeks of Evidence/)).toBeNull();
    expect(screen.getByText(IepReportText.NO_REVIEWS)).toBeInTheDocument();
  });

  it("has the scoring guide at the end of the report, folded, with what each score means", async () => {
    await open();

    const guide = screen.getByText(IepReportText.SCORING_GUIDE).closest("details")!;
    expect(guide).not.toHaveAttribute("open");
    for (const level of ["1 = Not Yet Observed", "2 = Emerging", "3 = Developing", "4 = Consistent", "5 = Independent"]) expect(within(guide).getByText(level)).toBeInTheDocument();
  });

  it("draws the scores of a goal over its weeks only when there is more than one week, and cuts a long answer with a way to read it all", async () => {
    await open();
    expect(screen.queryByRole("img", { name: /Scores by week/ })).toBeNull();
    cleanup();

    const long = "Ananda menunjukkan kemampuan secara konsisten dalam sebagian besar situasi. ".repeat(4);
    const entry = (week: string, score: number, outcome: string) => ({ ...reportSnapshot().entries[0]!, entry_id: `e7a10000-0000-4000-8000-0000000000${week.slice(8)}`, week_starting: week, score, response_outcome: outcome });
    const snapshot = reportSnapshot({ report_type: IepReportType.SEMESTER, period_start: "2026-09-01", period_end: "2026-09-30", entries: [entry("2026-09-07", 2, "Early"), entry("2026-09-21", 5, long)] });
    await open(report({ report_type: IepReportType.SEMESTER, period_start: "2026-09-01", period_end: "2026-09-30", current: { ...report().current, snapshot } }));

    const goal = screen.getByRole("article", { name: "Greets a classmate by name" });
    expect(within(goal).getByRole("img", { name: /Scores by week: .*2 Emerging.*5 Independent/ })).toBeInTheDocument();
    const more = within(goal).getByRole("button", { name: "Read more" });
    await userEvent.click(more);
    expect(within(goal).getByRole("button", { name: "Show less" })).toBeInTheDocument();
  });

  it("keeps the earlier weeks of a longer report apart, under the latest one", async () => {
    const entry = (week: string, score: number, outcome: string) => ({ ...reportSnapshot().entries[0]!, entry_id: `e7a10000-0000-4000-8000-0000000000${week.slice(8)}`, week_starting: week, score, response_outcome: outcome });
    const snapshot = reportSnapshot({ report_type: IepReportType.SEMESTER, period_start: "2026-09-01", period_end: "2026-09-30", entries: [entry("2026-09-07", 2, "Needed help to find the card"), entry("2026-09-21", 5, "Asked for a break every time")] });
    await open(report({ report_type: IepReportType.SEMESTER, period_start: "2026-09-01", period_end: "2026-09-30", current: { ...report().current, snapshot } }));

    const goal = screen.getByRole("article", { name: "Greets a classmate by name" });
    expect(within(goal).getByRole("img", { name: "Score 5 of 5" })).toBeInTheDocument();
    expect(within(goal).getByText("Asked for a break every time")).toBeInTheDocument();
    expect(screen.getByText("1 goal, 2 weeks of notes")).toBeInTheDocument();
    await userEvent.click(within(goal).getByText("Earlier Weeks"));
    expect(within(goal).getByText("Week 1, Sept")).toBeInTheDocument();
    expect(within(goal).getByRole("img", { name: "Score 2 of 5" })).toBeInTheDocument();
    expect(within(goal).getByText("Needed help to find the card")).toBeInTheDocument();
  });

  it("goes back to the list of the type of the report", async () => {
    await open(report({ report_type: IepReportType.SEMESTER, period_start: "2026-09-01", period_end: "2026-09-30" }));

    expect(screen.queryByRole("link", { name: /^Back/ })).toBeNull();
  });

  it("warns when the evidence changed after the report was generated", async () => {
    await open(report({ is_stale: true, can_submit: false }));
    expect(screen.getByText(IepReportText.STALE_REPORT)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepReportText.SUBMIT })).toBeNull();
  });

  it("shows a reader the report without any button", async () => {
    await open(report({ can_submit: false, can_review: false }), READER);
    for (const name of [IepReportText.SUBMIT, IepReportText.APPROVE, IepReportText.REQUEST_REVISION]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("sends the report for review with the versions it was read at, and shows the new state", async () => {
    const inReview = report({ status: IepReportStatus.COORDINATOR_REVIEW, version: 2, can_submit: false, reviews: [reviewed(IepReviewDecision.SUBMITTED)] });
    const fetch = await open(report({ version: 1 }), WRITER, { [SUBMIT]: [ok(inReview)] });

    await userEvent.click(screen.getByRole("button", { name: IepReportText.SUBMIT }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ expected_version: 1, expected_report_version_id: REPORT_VERSION_ID });
    expect(await screen.findByText("Coordinator Review")).toBeInTheDocument();
    expect(screen.getByText(/^Sent for review, /)).toBeInTheDocument();
    expect(toast.items.map((item) => item.message)).toContain(IepReportText.SUBMITTED_DONE);
  });

  it("leaves out a point nobody wrote, and puts the update number in the trail from the second version", async () => {
    const snapshot = reportSnapshot({ week_notes: [{ ...reportSnapshot().week_notes![0]!, challenges: "  " }] });
    await open(report({ current: { ...report().current, snapshot }, reviews: [reviewed(IepReviewDecision.SUBMITTED, { report_version: 2 })] }));

    expect(screen.queryByText("C. Challenges / Areas Needing Support")).toBeNull();
    expect(screen.getByText("B. Strengths Observed This Week")).toBeInTheDocument();
    expect(screen.getByText("Sent for review, ratih, 22 Sept, update 2")).toBeInTheDocument();
  });

  it("has no button to build the report: the system keeps it up", async () => {
    await open(report({ is_stale: true }), WRITER);

    expect(screen.queryByRole("button", { name: /Generate/ })).toBeNull();
  });

  describe("reviewing", () => {
    const waiting = (status = IepReportStatus.COORDINATOR_REVIEW) => report({ status, version: 2, can_submit: false, can_review: true });

    it("approves as the coordinator after asking, at the coordinator endpoint", async () => {
      vi.spyOn(confirm, "ask").mockResolvedValue(true);
      const approved = report({ status: IepReportStatus.APPROVED, version: 3, can_review: false, reviews: [reviewed(IepReviewDecision.COORDINATOR_APPROVED)] });
      const fetch = await open(waiting(), COORDINATOR, { [iepReportDecisionPath(REPORT_ID, "coordinator")]: [ok(approved)] });

      await userEvent.click(screen.getByRole("button", { name: IepReportText.APPROVE }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(sent(fetch, "POST")).toEqual({ command: "APPROVE", expected_version: 2, expected_report_version_id: REPORT_VERSION_ID });
      expect(await screen.findByText(/^Approved by the coordinator, /)).toBeInTheDocument();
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

      expect(screen.getByText("Sent for review, ratih, 22 Sept")).toBeInTheDocument();
      expect(screen.getByText(/^Revision requested by the coordinator, ratih, 22 Sept/)).toBeInTheDocument();
      expect(screen.queryByText(/@|Version/)).toBeNull();
      expect(screen.getByText("Too short")).toBeInTheDocument();
    });
  });

  it("says the report cannot be opened for a student out of reach, and tries again after a failure", async () => {
    pageState.params = { id: IEP_STUDENT_ID, reportId: REPORT_ID };
    mockApi({ [REPORT]: [{ status: 403, body: { errors: "x" } }] });
    as(READER);
    render(Harness, { component: ReportPage });
    expect(await screen.findByText(IepReportText.FAILED_TITLE)).toBeInTheDocument();
    cleanup();

    mockApi({ [REPORT]: [{ status: 500, body: {} }, ok(report())] });
    render(Harness, { component: ReportPage });
    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));
    expect(await screen.findByText(/^Prepared by/)).toBeInTheDocument();
  });

  it("sends someone with no part in the IEP home", async () => {
    pageState.params = { id: IEP_STUDENT_ID, reportId: REPORT_ID };
    const fetch = mockApi({});
    as([Permission.USE]);
    render(Harness, { component: ReportPage });

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true }));
    expect(fetch).not.toHaveBeenCalled();
  });
});


describe("/iep/reports/[id] (sharing with guardians)", () => {
  const PUBLISH = iepReportPublishPath(REPORT_ID);
  const PUBLICATIONS = iepReportPublicationsPath(REPORT_ID);
  const approved = (over: Record<string, unknown> = {}) => report({ status: IepReportStatus.APPROVED, version: 4, can_submit: false, can_review: false, ...over });
  const shared = (over: Record<string, unknown> = {}) => ({ number: 1, report_version: 1, published_at: "2026-09-22T03:00:00.000Z", published_by: "coord@millennia21.id", guardian_count: 2, acknowledged_count: 1, ...over });
  const publications = (guardians = [
    { id: "f1000000-0000-4000-8000-000000000001", full_name: "Siti Ibu", relationship: "MOTHER", acknowledged_at: "2026-09-23T03:00:00.000Z" },
    { id: "f1000000-0000-4000-8000-000000000002", full_name: "Joko Ayah", relationship: "FATHER", acknowledged_at: null },
  ]) => ({ items: [{ id: "f2000000-0000-4000-8000-000000000001", number: 1, status: "PUBLISHED", report_version: 1, published_at: "2026-09-22T03:00:00.000Z", published_by: "coord@millennia21.id", guardians }] });
  const open = async (data = approved(), permissions: string[] = COORDINATOR, routes: Record<string, ReturnType<typeof ok>[]> = {}) => {
    pageState.params = { id: IEP_STUDENT_ID, reportId: REPORT_ID };
    const fetch = mockApi({ [REPORT]: [ok(data)], ...routes });
    as(permissions);
    render(Harness, { component: ReportPage });
    await screen.findByText(/^Prepared by/);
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
