import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepReportDecisionPath, iepReportDeliveryPath, iepReportNoticesResendPath, iepReportPath, iepReportPublicationsPath, iepReportPublishPath } from "#lib/constants/api.ts";
import { IepDeliveryText, IepPublishText, IepReportFormText, IepReportText } from "#lib/constants/copy.ts";
import { IepPlanStatus, IepReportStatus, IepReviewDecision } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { IEP_STUDENT_ID, PLAN_ID, iepDesign, iepPlanInfo } from "./iep-fixtures.ts";
import { REPORT_ID, REPORT_VERSION_ID, report, reviewed, person } from "./iep-report-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: Harness } = await import("./harness/IepStudentReadyHarness.svelte");
const { default: Panel } = await import("./harness/IepReportPanelHarness.svelte");
const { panelProps } = await import("./harness/iep-report-panel-props.ts");

// The decision, the sending and the delivery to the guardians of a report, on the panel of its period, as each person who has a part in it sees them.
const COORDINATOR = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
const DIRECTOR = [Permission.USE, Permission.IEP_READ, Permission.IEP_APPROVE];
const READER = [Permission.USE, Permission.IEP_READ];
const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];

const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const sent = (fetch: ReturnType<typeof vi.fn>, method: string, index = 0) => JSON.parse(String((calls(fetch, method)[index]![1] as RequestInit).body));

const REPORT = iepReportPath(REPORT_ID);
const PLAN = iepPlanInfo({ id: PLAN_ID });

// The panel of the report as the page of its period puts it: the report is given, and what each person may press comes from the report.
async function show(data: { status: string }, routes: Record<string, ReturnType<typeof ok>[]>) {
  const fetch = mockApi({ [REPORT]: [ok(data)], ...routes });
  panelProps.given = { id: REPORT_ID, status: data.status };
  panelProps.withNarrative = false;
  render(Harness, { component: Panel as never, design: iepDesign({ plan: PLAN, plan_status: IepPlanStatus.READY }), plans: [] });
  await screen.findByRole("button", { name: IepReportText.PREVIEW_PDF });
  return fetch;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-05T03:00:00Z"));
});

afterEach(() => {
  toast.clear();
  goto.mockClear();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  cleanup();
});

describe("the report on the panel of its period", () => {
  const open = async (data = report(), _permissions: string[] = WRITER, routes: Record<string, ReturnType<typeof ok>[]> = {}) => show(data, routes);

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
  const open = async (data = approved(), _permissions: string[] = COORDINATOR, routes: Record<string, ReturnType<typeof ok>[]> = {}) => {
    return show(data, routes);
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
  const open = async (data: ReturnType<typeof approved>, _permissions: string[] = COORDINATOR, routes: Record<string, ReturnType<typeof ok>[]> = {}) => {
    return show(data, routes);
  };

  it("says when the weekly report goes to the guardians, and gives the coordinator Send Now, Hold and Reschedule instead of Publish", async () => {
    await open(approved({ delivery: delivery() }));

    const section = within(screen.getByRole("region", { name: IepDeliveryText.TITLE }));
    expect(stop("Sent to Portal")).toBe("Sent to Portal Scheduled Goes out 20 Sept");
    expect(section.getAllByRole("button").map((button) => button.textContent?.trim())).toEqual([IepDeliveryText.SEND_NOW, IepDeliveryText.HOLD, IepDeliveryText.RESCHEDULE]);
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
    expect(section.queryAllByRole("button")).toEqual([]);
  });

  it("opens the preview as a page of its own from the top of the panel, beside Preview PDF and not in the delivery card, and not as a dialog", async () => {
    await open(approved({ delivery: delivery() }));

    const buttons = screen.getAllByRole("button").map((button) => button.textContent?.trim());
    expect(buttons.indexOf(IepDeliveryText.PREVIEW)).toBe(buttons.indexOf(IepReportText.PREVIEW_PDF) + 1);
    expect(within(screen.getByRole("region", { name: IepDeliveryText.TITLE })).queryByRole("button", { name: IepDeliveryText.PREVIEW })).toBeNull();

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
