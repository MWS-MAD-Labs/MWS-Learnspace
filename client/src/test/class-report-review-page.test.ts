import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classReportDecisionPath, classReportOverviewPath, classReportPath, classReportSubmitPath } from "#lib/constants/api.ts";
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
    params: { id: "7c1e0000-0000-4000-8000-000000000001" },
    get url() {
      return pageState.url;
    },
  },
}));

const { default: Harness } = await import("./harness/ReportBarHarness.svelte");

const MONTH = "2026-11";
const overview = { month: MONTH, status: "DRAFT", subjects: [], students: [] };
const base = { id: "d0000000-0000-4000-8000-000000000001", month: MONTH, version: 3, subjects: [], not_ready_students: 0, reviews: [], delivery: null, can_resend: false };
const report = (overrides: Record<string, unknown>) => ({ ...base, status: "DRAFT", can_send: false, can_submit: false, can_review: false, ...overrides });
const posted = (fetchMock: ReturnType<typeof mockApi>) => {
  const call = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "POST")!;
  return { url: String(call[0]), body: JSON.parse(String(call[1]!.body)) };
};

describe("the review of the monthly report in the row of tabs", () => {
  beforeEach(() => {
    session.user = validMe();
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report?month=${MONTH}`);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows where the report stands in the bar and nothing to do to someone with no part in it", async () => {
    mockApi({ [classReportPath(CLASS_ID, MONTH)]: [ok(report({ status: "COORDINATOR_REVIEW" }))], [classReportOverviewPath(CLASS_ID, MONTH)]: [ok(overview)] });
    render(Harness);

    expect(await screen.findByText("Coordinator Review")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send to Coordinator" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  it("offers the homeroom teacher Send, off while the report is not ready, with no sentence about why: the table says it", async () => {
    mockApi({ [classReportPath(CLASS_ID, MONTH)]: [ok(report({ can_send: true, not_ready_students: 3 }))], [classReportOverviewPath(CLASS_ID, MONTH)]: [ok(overview)] });
    render(Harness);

    expect(await screen.findByRole("button", { name: "Send to Coordinator" })).toBeDisabled();
    expect(screen.queryByText(/not done yet/)).toBeNull();
  });

  it("sends the report after the homeroom teacher confirms, and the status follows", async () => {
    const fetchMock = mockApi({
      [classReportOverviewPath(CLASS_ID, MONTH)]: [ok(overview)],
      [classReportPath(CLASS_ID, MONTH)]: [ok(report({ can_send: true, can_submit: true }))],
      [classReportSubmitPath(CLASS_ID, MONTH)]: [ok(report({ status: "COORDINATOR_REVIEW", version: 4 }))],
    });
    render(Harness);
    const send = await screen.findByRole("button", { name: "Send to Coordinator" });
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
      [classReportOverviewPath(CLASS_ID, MONTH)]: [ok(overview)],
      [classReportPath(CLASS_ID, MONTH)]: [ok(report({ status: "COORDINATOR_REVIEW", can_review: true }))],
      [classReportDecisionPath(CLASS_ID, MONTH, "coordinator")]: [ok(report({ status: "DIRECTOR_REVIEW", version: 4 }))],
    });
    render(Harness);
    expect(await screen.findByRole("button", { name: "Request Revision" })).toBeInTheDocument();

    const clicked = userEvent.click(screen.getByRole("button", { name: "Approve" }));
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);
    await clicked;

    expect(await screen.findByText("Principal Review")).toBeInTheDocument();
    expect(posted(fetchMock)).toEqual({ url: classReportDecisionPath(CLASS_ID, MONTH, "coordinator"), body: { command: "APPROVE", comment: "", expected_version: 3 } });
  });

  it("sends the report back only with a reason, asked for in a dialog", async () => {
    const fetchMock = mockApi({
      [classReportOverviewPath(CLASS_ID, MONTH)]: [ok(overview)],
      [classReportPath(CLASS_ID, MONTH)]: [ok(report({ status: "DIRECTOR_REVIEW", can_review: true }))],
      [classReportDecisionPath(CLASS_ID, MONTH, "director")]: [ok(report({ status: "REVISION_REQUESTED", version: 4 }))],
    });
    render(Harness);
    await userEvent.click(await screen.findByRole("button", { name: "Request Revision" }));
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
