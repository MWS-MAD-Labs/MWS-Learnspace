import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { schoolYear } from "#lib/stores/school-year.svelte.ts";
import { classNarrativePath, classReportDecisionPath, classReportOverviewPath, classReportPath, classReportPublicationsPath, classReportStudentPath, classReportSubmitPath } from "#lib/constants/api.ts";
import { canReviewReports, reportTrail, reviewerStages } from "#lib/utils/class-report-review.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { ClassReportDecision } from "#lib/constants/class-report.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { validMe } from "./auth-fixtures.ts";
import { CLASS_ID, mockApi, ok } from "./academic-fixtures.ts";

const pageState = vi.hoisted(() => ({ url: new URL("http://app.test/") }));

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({
  page: {
    params: { id: "7c1e0000-0000-4000-8000-000000000001", studentId: "a0000000-0000-4000-8000-000000000001" },
    get url() {
      return pageState.url;
    },
  },
}));

const { default: Harness } = await import("../routes/(app)/classes/[id]/monthly-report/+page.svelte");

const MONTH = "2026-11";
const ANA = "a0000000-0000-4000-8000-000000000001";
const overview = { month: MONTH, status: "DRAFT", subjects: [], students: [] };
const student = { student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", gender: "FEMALE" }, month: MONTH, status: "DRAFT", areas_of_growth: "", goals_next_month: "", classroom_support: "", parental_support: "", closing: "", version: 0, can_write: false, subjects: [], photos: [] };
// What the page of a student reads besides the report: the student, the overview, and what the guardians were given.
const around = { [classReportOverviewPath(CLASS_ID, MONTH)]: [ok(overview)], [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok(student)], [classReportPublicationsPath(CLASS_ID, MONTH, ANA)]: [ok({ items: [] })] };
const base = { id: "d0000000-0000-4000-8000-000000000001", month: MONTH, version: 3, subjects: [], not_ready_students: 0, reviews: [], delivery: null, can_resend: false };
const report = (overrides: Record<string, unknown>) => ({ ...base, status: "DRAFT", can_send: false, can_submit: false, can_review: false, ...overrides });
const posted = (fetchMock: ReturnType<typeof mockApi>) => {
  const call = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "POST")!;
  return { url: String(call[0]), body: JSON.parse(String(call[1]!.body)) };
};


// The months of the school year are known: the page opens the month asked for.
beforeEach(() => {
  schoolYear.loaded = true;
  schoolYear.periodMonths = [];
});

describe("the review of the monthly report on the page of the class", () => {
  beforeEach(() => {
    session.user = validMe();
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report?month=${MONTH}&view=report`);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("opens the Narrative look of the tab while the narrative is not approved, and switches to the Report look", async () => {
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report?month=${MONTH}`);
    const { goto } = await import("$app/navigation");
    mockApi({ [classReportPath(CLASS_ID, MONTH)]: [ok(report({}))], [classNarrativePath(CLASS_ID, MONTH)]: [{ status: 404, body: {} }], ...around });
    render(Harness);

    const views = await screen.findByRole("group", { name: "View" });
    expect(within(views).getByRole("radio", { name: "Narrative" })).toBeChecked();
    await userEvent.click(within(views).getByRole("radio", { name: "Report" }));
    expect(goto).toHaveBeenLastCalledWith(`/classes/${CLASS_ID}/monthly-report?month=${MONTH}&view=report`, { replaceState: true });
  });

  it("keeps the Report look the address asks for", async () => {
    mockApi({ [classReportPath(CLASS_ID, MONTH)]: [ok(report({}))], ...around });
    render(Harness);

    expect(within(await screen.findByRole("group", { name: "View" })).getByRole("radio", { name: "Report" })).toBeChecked();
  });

  it("shows where the report stands in the bar and nothing to do to someone with no part in it", async () => {
    mockApi({ [classReportPath(CLASS_ID, MONTH)]: [ok(report({ status: "COORDINATOR_REVIEW" }))], ...around });
    render(Harness);

    expect(await screen.findByText("Coordinator Review")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  it("offers the homeroom teacher Send, with no sentence about why on the page: the hover words say how many are not done", async () => {
    mockApi({ [classReportPath(CLASS_ID, MONTH)]: [ok(report({ can_send: true, not_ready_students: 3 }))], ...around });
    render(Harness);

    const send = await screen.findByRole("button", { name: "Send" });
    expect(send).toBeEnabled();
    expect(screen.queryByText(/not done yet/)).toBeNull();
    expect(send).toHaveAttribute("title", "3 students are not done yet. Click to see what is missing.");
  });

  it("says the same for one student", async () => {
    mockApi({ [classReportPath(CLASS_ID, MONTH)]: [ok(report({ can_send: true, not_ready_students: 1 }))], ...around });
    render(Harness);
    expect(await screen.findByRole("button", { name: "Send" })).toHaveAttribute("title", "1 student is not done yet. Click to see what is missing.");
  });

  it("says only where Send goes when it is on", async () => {
    mockApi({ [classReportPath(CLASS_ID, MONTH)]: [ok(report({ can_send: true, can_submit: true }))], ...around });
    render(Harness);
    expect(await screen.findByRole("button", { name: "Send" })).toHaveAttribute("title", "Send to Coordinator");
  });

  it("opens the list of what is missing when the report is not ready, with a way to each student, and sends nothing", async () => {
    const MATH = "5a000000-0000-4000-8000-000000000001";
    const ART = "5a000000-0000-4000-8000-000000000002";
    const BUDI = "a0000000-0000-4000-8000-000000000002";
    const filled = { homeroom: "DONE", subjects: { [MATH]: "DONE", [ART]: "DONE" } };
    const notReady = {
      month: MONTH,
      status: "DRAFT",
      subjects: [{ id: ART, name: "Art" }, { id: MATH, name: "Mathematics" }],
      students: [
        { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", ...filled },
        { id: BUDI, full_name: "Budi Santoso", nick_name: "Budi", homeroom: "PARTIAL", subjects: { [MATH]: "PARTIAL", [ART]: "DONE" } },
      ],
    };
    const fetchMock = mockApi({ ...around, [classReportOverviewPath(CLASS_ID, MONTH)]: [ok(notReady)], [classReportPath(CLASS_ID, MONTH)]: [ok(report({ can_send: true, not_ready_students: 1 }))] });
    render(Harness);

    await userEvent.click(await screen.findByRole("button", { name: "Send" }));

    const dialog = within(await screen.findByRole("dialog", { name: "Not Ready Yet" }));
    expect(dialog.getByRole("link", { name: "Budi Santoso" })).toHaveAttribute("href", `/classes/${CLASS_ID}/monthly-report/students/${BUDI}?month=${MONTH}`);
    expect(dialog.getByText("Mathematics, Homeroom Parts")).toBeInTheDocument();
    expect(dialog.queryByText("Ana Lestari")).toBeNull();
    expect((fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).some(([, init]) => init?.method === "POST")).toBe(false);
  });

  it("sends the report after the homeroom teacher confirms, and the status follows", async () => {
    const fetchMock = mockApi({
      ...around,
      [classReportPath(CLASS_ID, MONTH)]: [ok(report({ can_send: true, can_submit: true }))],
      [classReportSubmitPath(CLASS_ID, MONTH)]: [ok(report({ status: "COORDINATOR_REVIEW", version: 4 }))],
    });
    render(Harness);
    const send = await screen.findByRole("button", { name: "Send" });
    expect(send).toBeEnabled();

    const clicked = userEvent.click(send);
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);
    await clicked;

    expect(await screen.findByText("Coordinator Review")).toBeInTheDocument();
    expect(posted(fetchMock)).toEqual({ url: classReportSubmitPath(CLASS_ID, MONTH), body: { expected_version: 3 } });
  });

  it("gives the reviewer Approve and Request Revision at their stage, and approving asks first", async () => {
    const fetchMock = mockApi({
      ...around,
      [classReportPath(CLASS_ID, MONTH)]: [ok(report({ status: "COORDINATOR_REVIEW", can_review: true }))],
      [classReportDecisionPath(CLASS_ID, MONTH, "coordinator")]: [ok(report({ status: "DIRECTOR_REVIEW", version: 4 }))],
    });
    render(Harness);
    expect(await screen.findByRole("button", { name: "Revise" })).toBeInTheDocument();

    const clicked = userEvent.click(screen.getByRole("button", { name: "Approve" }));
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);
    await clicked;

    expect(await screen.findByText("Principal Review")).toBeInTheDocument();
    expect(posted(fetchMock)).toEqual({ url: classReportDecisionPath(CLASS_ID, MONTH, "coordinator"), body: { command: "APPROVE", comment: "", expected_version: 3 } });
  });

  it("sends the report back only with a reason, asked for in a dialog", async () => {
    const fetchMock = mockApi({
      ...around,
      [classReportPath(CLASS_ID, MONTH)]: [ok(report({ status: "DIRECTOR_REVIEW", can_review: true }))],
      [classReportDecisionPath(CLASS_ID, MONTH, "director")]: [ok(report({ status: "REVISION_REQUESTED", version: 4 }))],
    });
    render(Harness);
    await userEvent.click(await screen.findByRole("button", { name: "Revise" }));
    const send = await screen.findByRole("button", { name: "Send Back" });
    expect(send).toBeDisabled();

    await userEvent.type(screen.getByLabelText(/What should change/), "Add more to Parental Support.");
    await userEvent.click(send);

    expect(await screen.findByText("Revision Requested")).toBeInTheDocument();
    expect(posted(fetchMock)).toEqual({ url: classReportDecisionPath(CLASS_ID, MONTH, "director"), body: { command: "REQUEST_REVISION", comment: "Add more to Parental Support.", expected_version: 3 } });
  });
});

describe("who reviews and how the trail reads", () => {
  it("gives each stage to the permission that holds it", () => {
    expect(reviewerStages([Permission.USE])).toEqual([]);
    expect(reviewerStages([Permission.REPORT_MANAGE])).toEqual(["coordinator"]);
    expect(reviewerStages([Permission.REPORT_MANAGE, Permission.REPORT_APPROVE])).toEqual(["coordinator", "director"]);
    expect(canReviewReports([Permission.REPORT_WRITE])).toBe(false);
  });

  it("reads each step with what was decided, by whom and the reason", () => {
    const steps = reportTrail([
      { decision: ClassReportDecision.COORDINATOR_REVISION_REQUESTED, comment: "Add more.", actor_name: "Koordinator SE", created_at: "2026-11-27T04:00:00.000Z" },
      { decision: ClassReportDecision.SUBMITTED, comment: "", actor_name: "Wali Kelas", created_at: "2026-11-26T04:00:00.000Z" },
    ]);
    expect(steps.map((step) => [step.what, step.who, step.comment])).toEqual([
      ["Sent back by the coordinator", "Koordinator SE", "Add more."],
      ["Sent to the coordinator", "Wali Kelas", ""],
    ]);
    expect(steps[0]!.when).toContain("2026");
  });
});
