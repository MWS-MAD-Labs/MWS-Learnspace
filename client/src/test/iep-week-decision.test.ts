import { render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepEvidenceWeekPath, iepEvidenceWeeksPath, iepWeekReviewDecisionPath } from "#lib/constants/api.ts";
import { IepEvidenceState } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import type { Evidence } from "#lib/validation/iep-evidence.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { THIS_WEEK, evidenceWeek, evidenceWeeks } from "./iep-evidence-fixtures.ts";
import { IEP_STUDENT_ID, PLAN_ID } from "./iep-fixtures.ts";

vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: Document } = await import("#lib/components/iep/IepWeekDocument.svelte");
const { default: Harness } = await import("./harness/IepStudentContextHarness.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const waiting = (over: Partial<Evidence> = {}) => evidenceWeek({ state: IepEvidenceState.SUBMITTED, review_status: "IN_REVIEW", can_write: false, ...over });

async function open(week: Evidence, after: Evidence = week) {
  const fetchMock = mockApi({
    [iepEvidenceWeekPath(PLAN_ID, THIS_WEEK)]: [ok(week), ok(after)],
    [iepEvidenceWeeksPath(PLAN_ID)]: [ok(evidenceWeeks([{ week_starting: THIS_WEEK, state: week.state, version: 1, entry_count: 1, submitted_at: null }]))],
    [iepWeekReviewDecisionPath()]: [ok({ done: [IEP_STUDENT_ID], skipped: [] })],
  });
  session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE] });
  render(Harness, { component: Document });
  await screen.findByRole("heading", { name: "IEP Weekly" });
  return () => {
    const call = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "POST");
    return call ? JSON.parse(String(call[1]!.body)) : null;
  };
}

afterEach(() => {
  session.user = null;
  vi.restoreAllMocks();
});

describe("the decision on a week in review", () => {
  it("is shown only to whoever reviews the week, not to every coordinator", async () => {
    await open(waiting());
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Request Revision" })).toBeNull();
  });

  it("says when nobody set can approve the week", async () => {
    await open(waiting({ review_blocked: true }));
    expect(screen.getByRole("note")).toHaveTextContent("Nobody set to review this week can approve it");
  });

  it("approves after asking, and reads the week again", async () => {
    const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValue(true);
    const sent = await open(waiting({ can_review: true }), waiting({ review_status: "APPROVED" }));

    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(ask).toHaveBeenCalledTimes(1);
    expect(sent()).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));

    expect(await screen.findByText("Approved")).toBeInTheDocument();
    expect(sent()).toEqual({ week_starting: THIS_WEEK, student_ids: [IEP_STUDENT_ID], decision: "APPROVE" });
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  it("sends the week back only with a reason", async () => {
    const sent = await open(waiting({ can_review: true }), waiting({ review_status: "REVISION_REQUESTED", review_note: "Say more." }));

    await userEvent.click(screen.getByRole("button", { name: "Request Revision" }));
    expect(screen.getByRole("button", { name: "Send Back" })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: /What to change/ }), "Say more.");
    await userEvent.click(screen.getByRole("button", { name: "Send Back" }));

    await waitFor(() => expect(sent()).toMatchObject({ decision: "REVISE", note: "Say more." }));
    expect(await screen.findByText(/Say more\./)).toBeInTheDocument();
  });
});
