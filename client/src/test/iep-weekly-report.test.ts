import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepReportDecisionPath, iepReportPath, iepReportSubmitPath } from "#lib/constants/api.ts";
import { IepWeeklyText } from "#lib/constants/copy.ts";
import { IepPlanStatus, IepReportStatus } from "#lib/constants/iep.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { IEP_STUDENT_ID, PLAN_ID, iepDesign, iepPlanInfo } from "./iep-fixtures.ts";
import { REPORT_ID, report, person } from "./iep-report-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: Harness } = await import("./harness/IepStudentReadyHarness.svelte");
const { default: Weekly } = await import("./harness/IepWeeklyReportHarness.svelte");

const PLAN = iepPlanInfo({ id: PLAN_ID });
const item = (reportItem: { id: string; status: string } | null) => ({ ...PLAN, plan_status: IepPlanStatus.READY, goal_count: 1, evidence_state: "SUBMITTED" as never, report: reportItem, units: [{ week_starting: PLAN.period_start, week_number: 1, evidence_state: "SUBMITTED" as never, report: reportItem }] });
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);

const open = (reportItem: { id: string; status: string } | null, routes: Parameters<typeof mockApi>[0] = {}) => {
  const fetch = mockApi(routes);
  render(Harness, { component: Weekly as never, design: iepDesign({ plan: PLAN, plan_status: IepPlanStatus.READY }), plans: [item(reportItem)] });
  return fetch;
};

afterEach(() => toast.clear());

describe("the weekly report on the page of the week", () => {
  it("says why a week has no report yet", () => {
    open(null);

    expect(screen.getByText(IepWeeklyText.NO_REPORT)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepWeeklyText.SEND })).toBeNull();
  });

  it("has the way to the report first and alone, and sends it to the coordinator with the versions it was read at", async () => {
    const sent = report({ status: "COORDINATOR_REVIEW" as never, can_submit: false, version: 2 });
    const fetch = open({ id: REPORT_ID, status: "GENERATED" }, { [iepReportPath(REPORT_ID)]: [ok(report({ can_submit: true })), ok(sent)], [iepReportSubmitPath(REPORT_ID)]: [ok(sent)] });

    expect(screen.getByRole("link", { name: IepWeeklyText.OPEN })).toHaveAttribute("href", `/iep/students/${IEP_STUDENT_ID}/reports/${REPORT_ID}`);
    // One way only: the sheet for print is opened from the page of the report, and the way to the report comes before the status.
    expect(screen.queryByRole("link", { name: /PDF/ })).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    await userEvent.click(await screen.findByRole("button", { name: IepWeeklyText.SEND }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(JSON.parse(String((calls(fetch, "POST")[0]![1] as RequestInit).body))).toEqual({ expected_version: 1, expected_report_version_id: report().current.id });
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: IepWeeklyText.SEND })).toBeNull());
  });

  it("offers no Send for a report that cannot be sent: already with the coordinator, or approved", async () => {
    open({ id: REPORT_ID, status: "COORDINATOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: "COORDINATOR_REVIEW" as never, can_submit: false }))] });

    expect(await screen.findByText("Coordinator Review")).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole("button", { name: IepWeeklyText.SEND })).toBeNull();
  });

  it("tells where the report stands: when it was made, sent and approved, and that the guardians have not got it yet", async () => {
    const approved = report({
      status: "APPROVED" as never,
      can_submit: false,
      publication: null,
      reviews: [
        { id: "d1d10000-0000-4000-8000-000000000001", report_version: 1, decision: "SUBMITTED" as never, comment: null, actor: person(), created_at: "2026-11-25T03:00:00.000Z" },
        { id: "d1d10000-0000-4000-8000-000000000002", report_version: 1, decision: "COORDINATOR_APPROVED" as never, comment: null, actor: person("budi@millennia21.id", ["learnspace.iep.manage"], "SE Coordinator"), created_at: "2026-11-25T05:00:00.000Z" },
      ],
    });
    open({ id: REPORT_ID, status: "APPROVED" }, { [iepReportPath(REPORT_ID)]: [ok(approved)] });

    const steps = within(await screen.findByRole("list", { name: "Steps of the report" }));
    expect(steps.getAllByRole("listitem").map((row) => row.querySelector(".title")?.textContent)).toEqual(["Report made", "Sent for review", "Approved by the coordinator", "Not sent to guardians yet"]);
  });

  it("gives the coordinator Approve and Request Revision where the report is told, and approves with the version it was read at", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    const waiting = report({ status: IepReportStatus.COORDINATOR_REVIEW, can_review: true, can_submit: false });
    const approved = report({ status: IepReportStatus.APPROVED, can_review: false, can_submit: false, version: 3 });
    const fetch = open({ id: REPORT_ID, status: "COORDINATOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(waiting), ok(approved)], [iepReportDecisionPath(REPORT_ID, "coordinator")]: [ok(approved)] });

    const approve = await screen.findByRole("button", { name: "Approve" });
    expect(screen.getByRole("button", { name: "Request Revision" })).toBeInTheDocument();
    await userEvent.click(approve);

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(JSON.parse(String((calls(fetch, "POST")[0]![1] as RequestInit).body))).toMatchObject({ command: "APPROVE", expected_version: waiting.version, expected_report_version_id: waiting.current.id });
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Approve" })).toBeNull());
  });

  it("tells the SE teacher that the report waits for the coordinator, with nothing to press", async () => {
    open({ id: REPORT_ID, status: "COORDINATOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.COORDINATOR_REVIEW, can_review: false, can_submit: false }))] });

    expect(await screen.findByText(IepWeeklyText.WAITING)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.queryByRole("button", { name: IepWeeklyText.SEND })).toBeNull();
  });
});
