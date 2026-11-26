import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepReportDecisionPath, iepReportPath, iepReportPublicationsPath, iepReportSubmitPath, iepReportNarrativePath } from "#lib/constants/api.ts";
import { IepDeliveryText, IepReportText, IepViewText, IepWeeklyText } from "#lib/constants/copy.ts";
import { IepDeliveryState, IepPlanStatus, IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { IEP_STUDENT_ID, PLAN_ID, iepDesign, iepPlanInfo } from "./iep-fixtures.ts";
import { REPORT_ID, report, person } from "./iep-report-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: Harness } = await import("./harness/IepStudentReadyHarness.svelte");
const { default: Panel } = await import("./harness/IepReportPanelHarness.svelte");
const { panelProps } = await import("./harness/iep-report-panel-props.ts");

const PLAN = iepPlanInfo({ id: PLAN_ID });
const item = (reportItem: { id: string; status: string } | null) => ({ ...PLAN, plan_status: IepPlanStatus.READY, goal_count: 1, evidence_state: "SUBMITTED" as never, report: reportItem, units: [{ week_starting: PLAN.period_start, week_number: 1, evidence_state: "SUBMITTED" as never, report: reportItem }] });
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const body = (fetch: ReturnType<typeof vi.fn>, method: string) => JSON.parse(String((calls(fetch, method)[0]![1] as RequestInit).body));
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
    open({ id: REPORT_ID, status: "COORDINATOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.COORDINATOR_REVIEW, can_review: false, can_submit: false }))] });

    const preview = await screen.findByRole("button", { name: IepViewText.VIEW });
    expect(screen.getAllByRole("button")[0]).toBe(preview);
    await userEvent.click(preview);

    expect(goto).toHaveBeenCalledWith(`/iep/students/${IEP_STUDENT_ID}/reports/${REPORT_ID}/view`);
  });

  it("tells the SE teacher that the report waits for the coordinator, with the trail and nothing to decide or send", async () => {
    open({ id: REPORT_ID, status: "COORDINATOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.COORDINATOR_REVIEW, can_review: false, can_submit: false, reviews: [{ id: "f6a30000-0000-4000-8000-000000000001", report_version: 1, decision: "SUBMITTED" as never, comment: null, actor: person(), created_at: "2026-09-21T03:00:00.000Z" }] }))] });

    expect(await screen.findByText(IepWeeklyText.WAITING)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: IepReportText.REVIEW_TRAIL })).getByText("Sent for review")).toBeInTheDocument();
    for (const name of ["Approve", "Request Revision", IepWeeklyText.SEND]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("tells who a report waits for at the stage of the director, to the ones who cannot decide it", async () => {
    open({ id: REPORT_ID, status: "DIRECTOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.DIRECTOR_REVIEW, can_review: false, can_submit: false }))] });

    expect(await screen.findByText(IepWeeklyText.WAITING_DIRECTOR)).toBeInTheDocument();
  });

  it("gives the coordinator Approve and Request Revision, and approves with the version the report was read at", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    const waiting = report({ status: IepReportStatus.COORDINATOR_REVIEW, can_review: true, can_submit: false });
    const approved = report({ status: IepReportStatus.APPROVED, can_review: false, can_submit: false, version: 3 });
    const fetch = open({ id: REPORT_ID, status: "COORDINATOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(waiting)], [iepReportDecisionPath(REPORT_ID, "coordinator")]: [ok(approved)] });

    const approve = await screen.findByRole("button", { name: "Approve" });
    expect(screen.getByRole("button", { name: "Request Revision" })).toBeInTheDocument();
    await userEvent.click(approve);

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(body(fetch, "POST")).toMatchObject({ command: "APPROVE", expected_version: waiting.version, expected_report_version_id: waiting.current.id });
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Approve" })).toBeNull());
  });

  it("asks the coordinator for the reason before it sends a revision back", async () => {
    const waiting = report({ status: IepReportStatus.COORDINATOR_REVIEW, can_review: true, can_submit: false });
    const sent = report({ status: IepReportStatus.REVISION_REQUESTED, can_review: false, can_submit: false, version: 3 });
    const fetch = open({ id: REPORT_ID, status: "COORDINATOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(waiting)], [iepReportDecisionPath(REPORT_ID, "coordinator")]: [ok(sent)] });

    await userEvent.click(await screen.findByRole("button", { name: "Request Revision" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("button", { name: /Request Revision|Send Back/i })).toBeDisabled();
    await userEvent.type(dialog.getByRole("textbox"), "Add a score");
    await userEvent.click(dialog.getByRole("button", { name: /Request Revision|Send Back/i }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(body(fetch, "POST")).toMatchObject({ command: "REQUEST_REVISION", comment: "Add a score" });
  });

  it("keeps Send to Coordinator only as the way out for a weekly report that was not sent with its week, and sends it with the versions it was read at", async () => {
    const built = report({ status: IepReportStatus.GENERATED, can_submit: true });
    const sent = report({ status: IepReportStatus.COORDINATOR_REVIEW, can_submit: false, version: 2 });
    const fetch = open({ id: REPORT_ID, status: "GENERATED" }, { [iepReportPath(REPORT_ID)]: [ok(built)], [iepReportSubmitPath(REPORT_ID)]: [ok(sent)] });

    await userEvent.click(await screen.findByRole("button", { name: IepWeeklyText.SEND }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(body(fetch, "POST")).toEqual({ expected_version: built.version, expected_report_version_id: built.current.id });
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: IepWeeklyText.SEND })).toBeNull());
  });

  it("holds the delivery to the guardians of an approved report, and nothing of it for a report that is not approved", async () => {
    open({ id: REPORT_ID, status: "COORDINATOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.COORDINATOR_REVIEW, can_review: false, can_submit: false }))] });
    await screen.findByText(IepWeeklyText.WAITING);
    // A report that goes to the guardians by itself shows the way from the start, and its first stop is not reached yet.
    const track = within(screen.getByRole("list", { name: /on its way to the guardians/i }));
    expect(track.getByText(IepDeliveryText.TRACK_FOR_COORDINATOR)).toBeInTheDocument();
    cleanup();

    // One that is sent by hand has nothing of it until it is approved.
    open({ id: REPORT_ID, status: "COORDINATOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(report({ report_type: IepReportType.MID_SEMESTER, status: IepReportStatus.COORDINATOR_REVIEW, can_review: false, can_submit: false }))] });
    await screen.findByText(IepWeeklyText.WAITING);
    expect(screen.queryByRole("list", { name: /on its way to the guardians/i })).toBeNull();
    cleanup();

    const delivery = { state: IepDeliveryState.SCHEDULED, send_on: "2026-09-30", sent_at: null, guardian_count: 1, acknowledged_count: 0, note: null, can_manage: false };
    open({ id: REPORT_ID, status: "APPROVED" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.APPROVED, can_review: false, can_submit: false, delivery }))] });

    expect(await screen.findByRole("region", { name: /Delivery to Guardians/ })).toBeInTheDocument();
  });

  it("holds the narrative of a semester, written by the SE teacher while it can be, and read by the others", async () => {
    const snapshot = { ...report().current.snapshot, report_type: IepReportType.SEMESTER, narrative: "Grew in greeting others." };
    const semester = report({ report_type: IepReportType.SEMESTER, status: IepReportStatus.GENERATED, can_edit_narrative: true, current: { ...report().current, snapshot } });
    const edited = report({ report_type: IepReportType.SEMESTER, status: IepReportStatus.GENERATED, can_edit_narrative: true, version: 2, current: { ...report().current, snapshot: { ...snapshot, narrative: "Grew a lot." } } });
    const fetch = open({ id: REPORT_ID, status: "GENERATED" }, { [iepReportPath(REPORT_ID)]: [ok(semester)], [iepReportNarrativePath(REPORT_ID)]: [ok(edited)] }, { given: { id: REPORT_ID, status: "GENERATED" }, withNarrative: true });

    expect(await screen.findByText("Grew in greeting others.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit Narrative" }));
    const text = screen.getByRole("textbox");
    await userEvent.clear(text);
    await userEvent.type(text, "Grew a lot.");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(body(fetch, "PUT")).toEqual({ expected_version: semester.version, narrative: "Grew a lot." });
  });

  it("shows the narrative of a semester to a reader without a way to write it", async () => {
    const snapshot = { ...report().current.snapshot, report_type: IepReportType.SEMESTER, narrative: "Grew in greeting others." };
    open({ id: REPORT_ID, status: "COORDINATOR_REVIEW" }, { [iepReportPath(REPORT_ID)]: [ok(report({ report_type: IepReportType.SEMESTER, status: IepReportStatus.COORDINATOR_REVIEW, can_edit_narrative: false, can_review: false, current: { ...report().current, snapshot } }))] }, { given: { id: REPORT_ID, status: "COORDINATOR_REVIEW" }, withNarrative: true });

    expect(await screen.findByText("Grew in greeting others.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Narrative" })).toBeNull();
  });

  it("puts the delivery to the guardians before the review trail, which is the last of the panel", async () => {
    const delivery = { state: IepDeliveryState.SCHEDULED, send_on: "2026-09-30", sent_at: null, guardian_count: 1, acknowledged_count: 0, note: null, can_manage: false };
    open({ id: REPORT_ID, status: "APPROVED" }, { [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.APPROVED, can_review: false, can_submit: false, delivery }))] });

    const trail = await screen.findByRole("region", { name: IepReportText.REVIEW_TRAIL });
    const deliveryCard = screen.getByRole("region", { name: /Delivery to Guardians/ });
    expect(deliveryCard.compareDocumentPosition(trail) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Nothing follows it but the dialog of the revision, which is closed.
    expect([...trail.parentElement!.children].slice([...trail.parentElement!.children].indexOf(trail) + 1).every((next) => next.tagName === "DIALOG")).toBe(true);
  });
});
