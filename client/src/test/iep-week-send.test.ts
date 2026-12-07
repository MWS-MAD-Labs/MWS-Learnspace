import { render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepEvidenceWeekPath, iepEvidenceWeeksPath, iepWeekReviewDecisionPath, iepWeekReviewPath, iepWeekSendPath } from "#lib/constants/api.ts";
import { canSendWeek, countOf, sendStatus } from "#lib/utils/iep-week-send.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { IepAttachmentType } from "#lib/constants/iep.ts";
import { evidenceWeek, evidenceWeeks } from "./iep-evidence-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { default: Send } = await import("#lib/components/iep/IepWeekSend.svelte");
const { confirm } = await import("#lib/stores/confirm.svelte.ts");

const A = "7f000000-0000-4000-8000-000000000001";
const P = "7f000000-0000-4000-8000-0000000000b1";
const week = "2026-12-07";
const row = (over: Record<string, unknown> = {}) => ({ student: { id: A, full_name: "Alya Putri" }, plan_id: P, goals: 2, scored: 2, written: 2, notes_ready: true, documents: 1, submitted: false, ready: true, review_status: null, review_note: null, ...over });

describe("the state of the week", () => {
  it("says ready, not ready or sent, and sends only when someone is ready", () => {
    expect(sendStatus({ ready: true, submitted: false, review_status: null }).label).toBe("Ready");
    expect(sendStatus({ ready: false, submitted: false, review_status: null }).label).toBe("Not Ready");
    expect(sendStatus({ ready: false, submitted: true, review_status: null }).label).toBe("Sent");
    expect(canSendWeek([{ ready: false }], false)).toBe(false);
    expect(canSendWeek([{ ready: true }], true)).toBe(false);
    expect(canSendWeek([{ ready: true }], false)).toBe(true);
    expect(countOf(1, 2)).toBe("1/2");
  });
});

describe("the review of the week by the coordinator", () => {
  afterEach(() => vi.unstubAllGlobals());
  const sent = (over: Record<string, unknown> = {}) => row({ submitted: true, ready: false, review_status: "IN_REVIEW", ...over });

  it("says where the review stands in each row", () => {
    expect(sendStatus({ ready: false, submitted: true, review_status: "IN_REVIEW" }).label).toBe("In Review");
    expect(sendStatus({ ready: false, submitted: false, review_status: "REVISION_REQUESTED" }).label).toBe("Revision Requested");
    expect(sendStatus({ ready: false, submitted: true, review_status: "APPROVED" }).label).toBe("Approved");
  });

  it("approves the weeks in review after asking, and reads the week again", async () => {
    const fetchMock = mockApi({
      [iepWeekReviewPath(week)]: [ok({ week_starting: week, items: [sent()] }), ok({ week_starting: week, items: [sent({ review_status: "APPROVED" })] })],
      [iepWeekReviewDecisionPath()]: [{ status: 200, body: { data: { done: [A], skipped: [] } } }],
    });
    render(Send, { week, review: true });

    expect(screen.queryByRole("button", { name: "Send Week" })).toBeNull();
    await userEvent.click(await screen.findByRole("button", { name: "Approve All Weeks" }));
    await waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);

    expect(await screen.findByText("Approved")).toBeInTheDocument();
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(JSON.parse(String(calls.find(([, init]) => init?.method === "POST")![1].body))).toEqual({ week_starting: week, student_ids: [A], decision: "APPROVE" });
  });

  it("sends a week back only with a reason", async () => {
    const fetchMock = mockApi({
      [iepWeekReviewPath(week)]: [ok({ week_starting: week, items: [sent()] }), ok({ week_starting: week, items: [sent({ review_status: "REVISION_REQUESTED", submitted: false, review_note: "Add the photo" })] })],
      [iepWeekReviewDecisionPath()]: [{ status: 200, body: { data: { done: [A], skipped: [] } } }],
    });
    render(Send, { week, review: true });

    await userEvent.click(await screen.findByRole("button", { name: /^Actions: Alya Putri/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Request Revision" }));
    const sendBack = await screen.findByRole("button", { name: "Send Back" });
    expect(sendBack).toBeDisabled();
    await userEvent.type(screen.getByLabelText("What to change"), "Add the photo");
    await userEvent.click(sendBack);

    expect(await screen.findByText("Add the photo")).toBeInTheDocument();
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(JSON.parse(String(calls.find(([, init]) => init?.method === "POST")![1].body))).toEqual({ week_starting: week, student_ids: [A], decision: "REVISE", note: "Add the photo" });
  });
});

describe("the photos of the week", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("says Missing where a student has no photo", async () => {
    mockApi({ [iepWeekSendPath(week)]: [ok({ week_starting: week, items: [row({ documents: 0, ready: false })] })] });
    render(Send, { week });

    expect(await screen.findByText("Missing")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Documentation of Alya Putri" })).toBeNull();
  });

  it("opens the photos of a student from the count to look at, with nothing to add or take away", async () => {
    const photo = { id: "a7a70000-0000-4000-8000-000000000001", name: "work.png", content_type: IepAttachmentType.PNG, size_bytes: 2048, created_at: "2026-12-08T02:00:00.000Z", uploaded_by: "sari@millennia21.id", can_delete: true };
    mockApi({
      [iepWeekSendPath(week)]: [ok({ week_starting: week, items: [row({ documents: 1 })] })],
      [iepEvidenceWeeksPath(P)]: [ok(evidenceWeeks([{ week_starting: week, state: "NOT_STARTED" as never, version: 0, entry_count: 0, submitted_at: null }]))],
      [iepEvidenceWeekPath(P, week)]: [ok(evidenceWeek({ attachments: [photo] as never, week_starting: week }))],
    });
    render(Send, { week });

    await userEvent.click(await screen.findByRole("button", { name: "Documentation of Alya Putri" }));

    expect(await screen.findByText("work.png")).toBeInTheDocument();
    expect(screen.queryByLabelText("Choose Photo")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Remove Photo/ })).toBeNull();
  });
});

describe("sending the week", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks first, sends the week and reads it again", async () => {
    const fetchMock = mockApi({
      [iepWeekSendPath(week)]: [ok({ week_starting: week, items: [row()] }), ok({ week_starting: week, items: [row({ submitted: true, ready: false })] })],
      [iepWeekSendPath()]: [{ status: 200, body: { data: { submitted: [A], skipped: [] } } }],
    });
    render(Send, { week });

    await userEvent.click(await screen.findByRole("button", { name: "Send Week" }));
    await waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);

    expect(await screen.findByText("Sent")).toBeInTheDocument();
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(JSON.parse(String(calls.find(([, init]) => init?.method === "POST")![1].body))).toEqual({ week_starting: week });
  });

  it("keeps Send Week off when nobody is ready", async () => {
    mockApi({ [iepWeekSendPath(week)]: [ok({ week_starting: week, items: [row({ ready: false, scored: 0 })] })] });
    render(Send, { week });

    expect(await screen.findByRole("button", { name: "Send Week" })).toBeDisabled();
  });
});
