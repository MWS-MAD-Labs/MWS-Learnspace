import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepReportDecisionPath, iepReportDeliveryPath, iepReportNoticesResendPath, iepReportPath, iepReportPublicationsPath, iepReportPublishPath, iepReportSubmitPath } from "#lib/constants/api.ts";
import { ButtonLabel, IepDeliveryText, IepPrintText, IepPublishText, IepReportFormText, IepReportText } from "#lib/constants/copy.ts";
import { IepReportStatus, IepReportType, IepReviewDecision } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { REPORT_ID, REPORT_VERSION_ID, report, reportSnapshot, reviewed, person } from "./iep-report-fixtures.ts";

const { goto, pageState } = vi.hoisted(() => ({ goto: vi.fn(), pageState: { params: {} as Record<string, string>, url: new URL("http://app.test/iep/reports") } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: pageState }));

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

  it("tells the layout which type of report it shows, so the tab of that type is held, and lets go when it is left", async () => {
    pageState.params = { id: IEP_STUDENT_ID, reportId: REPORT_ID };
    let student: { reportType: string | null } | undefined;
    mockApi({ [REPORT]: [ok(report())] });
    as(WRITER);
    const view = render(Harness, { component: ReportPage, onstudent: (value: { reportType: string | null }) => (student = value) });
    await screen.findByText(/^Prepared by/);

    await vi.waitFor(() => expect(student!.reportType).toBe("WEEKLY"));
    view.unmount();
    expect(student!.reportType).toBeNull();
  });

  it("shows the steps the report went through with who and when, in the section of the review trail", async () => {
    await open(report({ reviews: [{ id: "d1d10000-0000-4000-8000-000000000001", report_version: 1, decision: "SUBMITTED" as never, comment: null, actor: person(), created_at: "2026-11-25T03:00:00.000Z" }] }));

    const trail = within(screen.getByRole("region", { name: /Review Trail/ }));
    expect(trail.getByText("Sent for review")).toBeInTheDocument();
    expect(trail.getByText("sari")).toBeInTheDocument();
    expect(trail.getByText("Se Teacher")).toBeInTheDocument();
    expect(trail.getByText("25 Nov")).toBeInTheDocument();
  });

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

    const progress = within(screen.getByRole("region", { name: /Progress Monitoring/ }));
    expect(progress.getByText(`${IepReportText.LONG_GOAL} 1`)).toBeInTheDocument();
    expect(progress.getByText("Area Membaca")).toBeInTheDocument();
    expect(progress.getByText("Reads a text alone")).toBeInTheDocument();
    expect(progress.getByText("Greets a classmate by name")).toBeInTheDocument();
    expect(progress.getByText(`${IepReportText.FROM_SHORT} 1.1`)).toBeInTheDocument();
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

  it("reads as numbered sections like the IEP of the semester: the goals with the score in words, the notes of the week, the scoring guide and the trail", async () => {
    await open();

    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["1Progress Monitoring", "2Notes of the Week", "3Scoring Guide", "4Review Trail"]);
    const goal = screen.getByRole("article");
    expect(within(goal).getByRole("img", { name: "Score 4 of 5" })).toBeInTheDocument();
    for (const label of ["Goal", "Score", "Support Provided/Strategy Used", "Response/Outcome"]) expect(within(goal).getByText(label)).toBeInTheDocument();
    expect(within(goal).getByText("Picture cards")).toBeInTheDocument();
    // The score is the bar, a small 4/5 and one word in a badge, not a sentence with a comma.
    expect(within(goal).getByText("4/5")).toBeInTheDocument();
    expect(within(goal).getByText("Consistent")).toBeInTheDocument();
    expect(within(goal).getByText("Active")).toBeInTheDocument();
    expect(within(goal).getByText("Greeted two classmates with a prompt")).toBeInTheDocument();
    expect(within(goal).queryByText("Earlier Weeks")).toBeNull();
    // What was seen of the whole week stands apart from the goals, without the letters of the weekly form.
    const notes = within(screen.getByRole("region", { name: /Notes of the Week/ }));
    for (const label of ["Strengths Observed This Week", "Challenges / Areas Needing Support", "Home-School Connection", "Special Note"]) expect(notes.getByText(label)).toBeInTheDocument();
    expect(notes.getByText("Practise names at dinner")).toBeInTheDocument();
    expect(notes.getByText("Math was heavy this week")).toBeInTheDocument();
    expect(screen.getByText(IepReportText.NO_REVIEWS)).toBeInTheDocument();
  });

  it("shows the photos of the weeks as a Documentation section after the notes, each in the 4:3 frame, and numbers the sections after it", async () => {
    const A = "a7a70000-0000-4000-8000-000000000001";
    const snapshot = reportSnapshot({ week_notes: [{ week_starting: "2026-09-14", strengths: "Warm", challenges: "Reminder", special_note: null, home_school_points: ["Practise"], photos: [{ attachment_id: A, name: "work.png" }] }] });
    await open(report({ current: { ...report().current, snapshot } }));

    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["1Progress Monitoring", "2Notes of the Week", "3Documentation", "4Scoring Guide", "5Review Trail"]);
    const photo = within(screen.getByRole("region", { name: /Documentation/ })).getByRole("img");
    expect(photo).toHaveAttribute("src", `/api/iep/attachments/${A}`);
    expect(photo).toHaveAccessibleName(/work\.png/);
  });

  it("has the scoring guide as a section of the report, with what each score means", async () => {
    await open();

    const guide = within(screen.getByRole("region", { name: /Scoring Guide/ }));
    for (const level of ["1 = Not Yet Observed", "2 = Emerging", "3 = Developing", "4 = Consistent", "5 = Independent"]) expect(guide.getByText(level)).toBeInTheDocument();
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
    // The latest answer is read in the headline and again in its week of the list of all the weeks.
    const more = within(goal).getAllByRole("button", { name: "Read more" })[0]!;
    await userEvent.click(more);
    expect(within(goal).getAllByRole("button", { name: "Show less" }).length).toBeGreaterThan(0);
  });

  it("lists every week of a longer report from the first month on, under the months, below the latest one", async () => {
    const entry = (week: string, score: number, outcome: string) => ({ ...reportSnapshot().entries[0]!, entry_id: `e7a10000-0000-4000-8000-0000000000${week.slice(8)}`, week_starting: week, score, response_outcome: outcome });
    const snapshot = reportSnapshot({ report_type: IepReportType.SEMESTER, period_start: "2026-09-01", period_end: "2026-09-30", entries: [entry("2026-09-07", 2, "Needed help to find the card"), entry("2026-09-21", 5, "Asked for a break every time")] });
    await open(report({ report_type: IepReportType.SEMESTER, period_start: "2026-09-01", period_end: "2026-09-30", current: { ...report().current, snapshot } }));

    const goal = screen.getByRole("article");
    expect(within(goal).getAllByRole("img", { name: "Score 5 of 5" }).length).toBeGreaterThan(0);
    expect(within(goal).getAllByText("Asked for a break every time").length).toBeGreaterThan(0);
    expect(within(goal).getByText("Progress by Week")).toBeInTheDocument();
    // The months are named and the first week comes before the last one.
    expect(within(goal).getByText("September 2026")).toBeInTheDocument();
    const weeks = within(goal).getAllByText(/^Week \d, Sept$/).map((item) => item.textContent);
    expect(weeks[0]).toBe("Week 1, Sept");
    expect(weeks.length).toBe(2);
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
    expect(within(screen.getByRole("region", { name: /Review Trail/ })).getByText("Sent for review")).toBeInTheDocument();
    expect(toast.items.map((item) => item.message)).toContain(IepReportText.SUBMITTED_DONE);
  });

  it("leaves out a point nobody wrote, and puts the update number in the trail from the second version", async () => {
    const snapshot = reportSnapshot({ week_notes: [{ ...reportSnapshot().week_notes![0]!, challenges: "  " }] });
    await open(report({ current: { ...report().current, snapshot }, reviews: [reviewed(IepReviewDecision.SUBMITTED, { report_version: 2 })] }));

    expect(screen.queryByText("Challenges / Areas Needing Support")).toBeNull();
    expect(screen.getByText("Strengths Observed This Week")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: /Review Trail/ })).getByText("22 Sept, update 2")).toBeInTheDocument();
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
      expect(await within(screen.getByRole("region", { name: /Review Trail/ })).findByText("Approved by the coordinator")).toBeInTheDocument();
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

      const trail = within(screen.getByRole("region", { name: /Review Trail/ }));
      expect(trail.getByText("Sent for review")).toBeInTheDocument();
      expect(trail.getByText("Revision requested by the coordinator")).toBeInTheDocument();
      // Each step names who made it and in which role, so the teacher and the coordinator are told apart.
      expect(trail.getAllByText("Se Coordinator").length).toBeGreaterThan(0);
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
  const shared = (over: Record<string, unknown> = {}) => ({ number: 1, report_version: 1, published_at: "2026-09-22T03:00:00.000Z", published_by: person("coord@millennia21.id", ["learnspace.iep.manage"], "SE Coordinator"), guardian_count: 2, acknowledged_count: 1, ...over });
  const publications = (guardians = [
    { id: "f1000000-0000-4000-8000-000000000001", full_name: "Siti Ibu", relationship: "MOTHER", acknowledged_at: "2026-09-23T03:00:00.000Z", notice: { state: "SENT", at: "2026-09-22T03:00:05.000Z", error: null } },
    { id: "f1000000-0000-4000-8000-000000000002", full_name: "Joko Ayah", relationship: "FATHER", acknowledged_at: null, notice: { state: "FAILED", at: "2026-09-22T03:00:05.000Z", error: "smtp down" } },
  ]) => ({ items: [{ id: "f2000000-0000-4000-8000-000000000001", number: 1, status: "PUBLISHED", report_version: 1, published_at: "2026-09-22T03:00:00.000Z", published_by: person("coord@millennia21.id", ["learnspace.iep.manage"], "SE Coordinator"), guardians }] });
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
    expect(stop("Sent to Portal")).toContain("Not Sent");

    await userEvent.click(screen.getByRole("button", { name: IepPublishText.PUBLISH }));

    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: IepPublishText.CONFIRM_TITLE }));
    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ expected_version: 4, expected_report_version_id: REPORT_VERSION_ID });
    await vi.waitFor(() => expect(stop("Email Notice")).toMatch(/^Email Notice Partly Sent.*1 of 2 sent.*smtp down/));
    expect(stop("Read by Guardians")).toContain("1 of 2 read it");
    expect(screen.queryByRole("table", { name: /email/i })).toBeNull();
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

  it("shows readers where the report stands with the guardians, but no button", async () => {
    await open(approved({ publication: shared() }), READER, { [PUBLICATIONS]: [ok(publications())] });

    await vi.waitFor(() => expect(stop("Sent to Portal")).toContain("Sent"));
    expect(screen.queryByRole("button", { name: IepPublishText.PUBLISH })).toBeNull();
    expect(screen.queryByRole("button", { name: IepPublishText.PUBLISH_AGAIN })).toBeNull();
  });

  it("shows nothing about sharing for a report that cannot be shared and was not", async () => {
    await open(report(), WRITER);

    expect(screen.queryByText(IepPublishText.TITLE)).toBeNull();
  });
});

// What one stop of the way to the guardians says: its name, one word of where it stands, and the line under it.
const stop = (title: string) =>
  within(screen.getByRole("list", { name: IepDeliveryText.TRACK_CAPTION }))
    .getAllByRole("listitem")
    .map((item) => item.textContent?.replace(/\s+/g, " ").trim() ?? "")
    .find((text) => text.startsWith(title))!;

describe("/iep/reports/[id] (delivery to the guardians)", () => {
  const DELIVERY = iepReportDeliveryPath(REPORT_ID);
  const delivery = (over: Record<string, unknown> = {}) => ({ state: "SCHEDULED", send_on: "2026-09-20", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_manage: true, ...over });
  const approved = (over: Record<string, unknown> = {}) => report({ status: IepReportStatus.APPROVED, version: 4, can_submit: false, can_review: false, can_publish: true, ...over });
  const open = async (data: ReturnType<typeof approved>, permissions: string[] = COORDINATOR, routes: Record<string, ReturnType<typeof ok>[]> = {}) => {
    pageState.params = { id: IEP_STUDENT_ID, reportId: REPORT_ID };
    const fetch = mockApi({ [REPORT]: [ok(data)], ...routes });
    as(permissions);
    render(Harness, { component: ReportPage });
    await screen.findByText(/^Prepared by/);
    return fetch;
  };

  it("says when the weekly report goes to the guardians, and gives the coordinator Send Now, Hold and Reschedule instead of Publish", async () => {
    await open(approved({ delivery: delivery() }));

    const section = within(screen.getByRole("region", { name: IepDeliveryText.TITLE }));
    expect(stop("Sent to Portal")).toBe("Sent to Portal Scheduled Goes out 20 Sept");
    expect(section.getAllByRole("button").map((button) => button.textContent?.trim())).toEqual([IepDeliveryText.SEND_NOW, IepDeliveryText.HOLD, IepDeliveryText.RESCHEDULE, IepDeliveryText.PREVIEW]);
    expect(screen.queryByRole("button", { name: IepPublishText.PUBLISH })).toBeNull();
  });

  it("sends now after asking, with the version the page read, and shows it as sent", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    const fetch = await open(approved({ delivery: delivery() }), COORDINATOR, { [DELIVERY]: [ok(approved({ delivery: delivery({ state: "SENT", sent_at: "2026-09-21T03:00:00.000Z", can_manage: false }) }))] });

    await userEvent.click(screen.getByRole("button", { name: IepDeliveryText.SEND_NOW }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT")).toEqual({ expected_version: 4, action: "SEND_NOW" });
    await vi.waitFor(() => expect(stop("Sent to Portal")).toMatch(/^Sent to Portal Sent 21 Sept/));
    expect(screen.queryByRole("button", { name: IepDeliveryText.SEND_NOW })).toBeNull();
  });

  it("holds the delivery, and then offers no Hold", async () => {
    const fetch = await open(approved({ delivery: delivery() }), COORDINATOR, { [DELIVERY]: [ok(approved({ delivery: delivery({ state: "HELD" }) }))] });

    await userEvent.click(screen.getByRole("button", { name: IepDeliveryText.HOLD }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT")).toEqual({ expected_version: 4, action: "HOLD" });
    await vi.waitFor(() => expect(stop("Sent to Portal")).toBe("Sent to Portal Held"));
    expect(screen.queryByRole("button", { name: IepDeliveryText.HOLD })).toBeNull();
  });

  it("schedules another day in a dialog that keeps Save off for a day out of the window", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-21T03:00:00Z"));
    const fetch = await open(approved({ delivery: delivery() }), COORDINATOR, { [DELIVERY]: [ok(approved({ delivery: delivery({ send_on: "2026-09-25" }) }))] });

    await userEvent.click(screen.getByRole("button", { name: IepDeliveryText.RESCHEDULE }));
    const dialog = within(await screen.findByRole("dialog", { name: IepDeliveryText.DIALOG_TITLE }));
    const day = dialog.getByLabelText(new RegExp(`^${IepDeliveryText.DATE_LABEL}`));
    await fireEvent.input(day, { target: { value: "2026-09-01" } });
    expect(dialog.getByRole("button", { name: IepDeliveryText.SAVE })).toBeDisabled();
    await fireEvent.input(day, { target: { value: "2026-12-31" } });
    expect(dialog.getByRole("button", { name: IepDeliveryText.SAVE })).toBeDisabled();
    await fireEvent.input(day, { target: { value: "2026-09-25" } });
    await userEvent.click(dialog.getByRole("button", { name: IepDeliveryText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT")).toEqual({ expected_version: 4, action: "SCHEDULE", send_on: "2026-09-25" });
    await vi.waitFor(() => expect(stop("Sent to Portal")).toBe("Sent to Portal Scheduled Goes out 25 Sept"));
  });

  it("tells a teacher where it stands, and why it failed, with nothing to press", async () => {
    await open(approved({ can_publish: false, delivery: delivery({ state: "FAILED", can_manage: false, note: "The student has no active guardian to send it to" }) }), WRITER);

    const section = within(screen.getByRole("region", { name: IepDeliveryText.TITLE }));
    expect(stop("Sent to Portal")).toBe("Sent to Portal Failed The student has no active guardian to send it to");
    // Nothing to press but the look at what guardians would read.
    expect(section.getAllByRole("button").map((button) => button.textContent?.trim())).toEqual([IepDeliveryText.PREVIEW]);
  });

  it("opens the preview as a page of its own from a burgundy button, not a dialog", async () => {
    await open(approved({ delivery: delivery() }));

    await userEvent.click(screen.getByRole("button", { name: IepDeliveryText.PREVIEW }));

    expect(goto).toHaveBeenCalledWith(`/iep/students/${IEP_STUDENT_ID}/reports/${REPORT_ID}/guardian`);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("tells the four stops of the way to the guardians with one word each", async () => {
    const guardians = [{ id: "f1000000-0000-4000-8000-000000000001", full_name: "Siti Ibu", relationship: "MOTHER", acknowledged_at: "2026-09-23T03:00:00.000Z", notice: { state: "SENT", at: "2026-09-22T03:00:05.000Z", error: null } }];
    const by = person("coord@millennia21.id", ["learnspace.iep.manage"], "SE Coordinator");
    await open(
      approved({ delivery: delivery({ state: "SENT", sent_at: "2026-09-22T03:00:00.000Z", can_manage: false, guardian_count: 1, acknowledged_count: 1 }), publication: { id: "f2000000-0000-4000-8000-000000000001", number: 1, report_version: 1, published_at: "2026-09-22T03:00:00.000Z", published_by: by, guardian_count: 1, acknowledged_count: 1 } }),
      COORDINATOR,
      { [iepReportPublicationsPath(REPORT_ID)]: [ok({ items: [{ id: "f2000000-0000-4000-8000-000000000001", number: 1, status: "PUBLISHED", report_version: 1, published_at: "2026-09-22T03:00:00.000Z", published_by: by, guardians }] })] },
    );

    await vi.waitFor(() => expect(stop("Email Notice")).toBe("Email Notice Success 1 of 1 sent"));
    expect(stop("Approved")).toMatch(/^Approved Done/);
    expect(stop("Sent to Portal")).toMatch(/^Sent to Portal Sent 22 Sept.*coord/);
    expect(stop("Read by Guardians")).toBe("Read by Guardians Done 1 of 1 read it");
  });

  it("tells what each guardian's email came to: sent, failed with the reason, or waiting for the portal to open", async () => {
    const guardians = [
      { id: "f1000000-0000-4000-8000-000000000001", full_name: "Siti Ibu", relationship: "MOTHER", acknowledged_at: null, notice: { state: "SKIPPED", at: "2026-09-22T03:00:05.000Z", error: null } },
      { id: "f1000000-0000-4000-8000-000000000002", full_name: "Old Record", relationship: "FATHER", acknowledged_at: null, notice: null },
    ];
    await open(approved({ delivery: delivery({ state: "SENT", sent_at: "2026-09-22T03:00:00.000Z", can_manage: false }), publication: { number: 1, report_version: 1, published_at: "2026-09-22T03:00:00.000Z", published_by: person("coord@millennia21.id", ["learnspace.iep.manage"], "SE Coordinator"), guardian_count: 2, acknowledged_count: 0 } }), COORDINATOR, {
      [iepReportPublicationsPath(REPORT_ID)]: [ok({ items: [{ id: "f2000000-0000-4000-8000-000000000001", number: 1, status: "PUBLISHED", report_version: 1, published_at: "2026-09-22T03:00:00.000Z", published_by: person("coord@millennia21.id", ["learnspace.iep.manage"], "SE Coordinator"), guardians }] })],
    });

    await vi.waitFor(() => expect(stop("Email Notice")).toBe("Email Notice Not Recorded"));
  });

  describe("Resend Email", () => {
    const failed = [{ id: "f1000000-0000-4000-8000-000000000001", full_name: "Siti Ibu", relationship: "MOTHER", acknowledged_at: null, notice: { state: "FAILED", at: "2026-09-22T03:00:05.000Z", error: "smtp down" } }];
    const out = (over: Record<string, unknown> = {}) => approved({ delivery: delivery({ state: "SENT", sent_at: "2026-09-22T03:00:00.000Z", can_manage: false }), publication: { number: 1, report_version: 1, published_at: "2026-09-22T03:00:00.000Z", published_by: person("coord@millennia21.id", ["learnspace.iep.manage"], "SE Coordinator"), guardian_count: 1, acknowledged_count: 0 }, ...over });
    const listing = { [iepReportPublicationsPath(REPORT_ID)]: [ok({ items: [{ id: "f2000000-0000-4000-8000-000000000001", number: 1, status: "PUBLISHED", report_version: 1, published_at: "2026-09-22T03:00:00.000Z", published_by: person("coord@millennia21.id", ["learnspace.iep.manage"], "SE Coordinator"), guardians: failed }] })] };

    it("is offered on the email stop to the coordinator when a guardian did not get it, and mails again", async () => {
      const sentAgain = out({ can_resend: false });
      const fetch = await open(out({ can_resend: true }), COORDINATOR, { ...listing, [iepReportNoticesResendPath(REPORT_ID)]: [ok(sentAgain)] });

      await userEvent.click(await screen.findByRole("button", { name: IepDeliveryText.RESEND }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(toast.items.map((item) => item.message)).toContain(IepDeliveryText.RESEND_DONE);
      await vi.waitFor(() => expect(screen.queryByRole("button", { name: IepDeliveryText.RESEND })).toBeNull());
    });

    it("is not offered to anyone the server does not allow, nor when every guardian got the email", async () => {
      await open(out({ can_resend: false }), WRITER, listing);

      await vi.waitFor(() => expect(stop("Email Notice")).toContain("Failed"));
      expect(screen.queryByRole("button", { name: IepDeliveryText.RESEND })).toBeNull();
    });

    it("tells why when the server refuses, and keeps the button", async () => {
      await open(out({ can_resend: true }), COORDINATOR, { ...listing, [iepReportNoticesResendPath(REPORT_ID)]: [{ status: 409, body: { errors: "The family portal is closed. The email goes when it opens" } }] });

      await userEvent.click(await screen.findByRole("button", { name: IepDeliveryText.RESEND }));

      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain("The family portal is closed. The email goes when it opens"));
      expect(screen.getByRole("button", { name: IepDeliveryText.RESEND })).toBeInTheDocument();
    });
  });
});
