import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepReportPath, iepReportPublicationsPath } from "#lib/constants/api.ts";
import { IepDeliveryText, IepReportText, IepViewText, IepWeeklyText } from "#lib/constants/copy.ts";
import { IepDeliveryState, IepPlanStatus, IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { IEP_STUDENT_ID, PLAN_ID, iepDesign, iepPlanInfo } from "./iep-fixtures.ts";
import { REPORT_ID, report } from "./iep-report-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: Harness } = await import("./harness/IepStudentReadyHarness.svelte");
const { default: Panel } = await import("./harness/IepReportPanelHarness.svelte");
const { panelProps } = await import("./harness/iep-report-panel-props.ts");

const PLAN = iepPlanInfo({ id: PLAN_ID });
const item = (reportItem: { id: string; status: string } | null) => ({ ...PLAN, plan_status: IepPlanStatus.READY, goal_count: 1, evidence_state: "SUBMITTED" as never, report: reportItem, units: [{ week_starting: PLAN.period_start, week_number: 1, evidence_state: "SUBMITTED" as never, report: reportItem }] });
const PUBLICATIONS = { [iepReportPublicationsPath(REPORT_ID)]: [ok({ items: [] })] };

const open = (reportItem: { id: string; status: string } | null, routes: Parameters<typeof mockApi>[0] = {}, props: { given?: { id: string; status: string } | null; withNarrative?: boolean } = {}) => {
  const fetch = mockApi({ ...PUBLICATIONS, ...routes });
  panelProps.given = props.given;
  panelProps.withNarrative = props.withNarrative ?? false;
  render(Harness, { component: Panel as never, design: iepDesign({ plan: PLAN, plan_status: IepPlanStatus.READY }), plans: [item(reportItem)] });
  return fetch;
};

afterEach(() => {
  toast.clear();
  goto.mockClear();
  vi.restoreAllMocks();
  cleanup();
});

describe("the report on the page of its period", () => {
  it("says why a week has no report yet, with nothing to press", () => {
    open(null);

    expect(screen.getByText(IepWeeklyText.NO_REPORT)).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("puts View first for everyone, and it opens the page of view of the report", async () => {
    open({ id: REPORT_ID, status: "EDITOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.EDITOR_REVIEW }))] });

    const preview = await screen.findByRole("button", { name: IepViewText.VIEW });
    expect(screen.getAllByRole("button")[0]).toBe(preview);
    await userEvent.click(preview);

    expect(goto).toHaveBeenCalledWith(`/iep/students/${IEP_STUDENT_ID}/reports/${REPORT_ID}/view`);
  });

  it("tells that the report waits for the reviewers, with the trail and nothing to decide or send, since that is done on the Narrative tab", async () => {
    open({ id: REPORT_ID, status: "EDITOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.EDITOR_REVIEW }))] });

    expect(await screen.findByText(IepWeeklyText.WAITING)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: IepReportText.REVIEW_TRAIL })).toBeInTheDocument();
    for (const name of ["Approve", "Revision", IepWeeklyText.SEND]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("leads to the Narrative tab of the report", async () => {
    open({ id: REPORT_ID, status: "GENERATED" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.GENERATED }))] });

    await userEvent.click(await screen.findByRole("button", { name: IepReportText.NARRATIVE_TITLE }));

    expect(goto).toHaveBeenCalledWith(`/iep/narrative/${REPORT_ID}`);
  });

  it("holds the delivery to the guardians of an approved report, and shows the way from the start for one that is still in review", async () => {
    open({ id: REPORT_ID, status: "EDITOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.EDITOR_REVIEW }))] });
    await screen.findByText(IepWeeklyText.WAITING);
    // A report that goes to the guardians by itself shows the way from the start, and its first stop is not reached yet.
    const track = within(screen.getByRole("list", { name: /on its way to the guardians/i }));
    expect(track.getByText(new RegExp(IepDeliveryText.TRACK_FOR_REVIEWERS))).toBeInTheDocument();
    cleanup();

    const delivery = { state: IepDeliveryState.SCHEDULED, send_on: "2026-09-30", sent_at: null, guardian_count: 1, acknowledged_count: 0, note: null, can_send: false };
    open({ id: REPORT_ID, status: "APPROVED" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.APPROVED, delivery }))] });

    expect(await screen.findByRole("region", { name: /Delivery to Guardians/ })).toBeInTheDocument();
  });

  it("shows the narrative of a semester as it was written, with no way to write it here", async () => {
    const snapshot = { ...report().current.snapshot, report_type: IepReportType.SEMESTER, narrative: "Grew in greeting others." };
    open({ id: REPORT_ID, status: "EDITOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(report({ report_type: IepReportType.SEMESTER, status: IepReportStatus.EDITOR_REVIEW, current: { ...report().current, snapshot } }))] }, { given: { id: REPORT_ID, status: "EDITOR_REVIEW" }, withNarrative: true });

    expect(await screen.findByText("Grew in greeting others.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Narrative" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("puts the delivery to the guardians before the review trail, which is the last of the panel", async () => {
    const delivery = { state: IepDeliveryState.SCHEDULED, send_on: "2026-09-30", sent_at: null, guardian_count: 1, acknowledged_count: 0, note: null, can_send: false };
    open({ id: REPORT_ID, status: "APPROVED" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.APPROVED, delivery }))] });

    const trail = await screen.findByRole("region", { name: IepReportText.REVIEW_TRAIL });
    const deliveryCard = screen.getByRole("region", { name: /Delivery to Guardians/ });
    expect(deliveryCard.compareDocumentPosition(trail) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(trail.nextElementSibling).toBeNull();
  });
});
