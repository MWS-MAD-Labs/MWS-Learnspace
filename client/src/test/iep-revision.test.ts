import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepEvidenceWeekPath, iepReportDecisionPath, iepRevisionItemPath } from "#lib/constants/api.ts";
import { IepRevisionText } from "#lib/constants/copy.ts";
import { IepReportStatus, IepReviewDecision, IepRevisionTarget } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
import { IepRevisionDraftState } from "#lib/stores/iep-revision-draft.svelte.ts";
import { revisionFieldLabel } from "#lib/utils/iep-revision.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { evidenceWeek } from "./iep-evidence-fixtures.ts";
import { PLAN_ID } from "./iep-fixtures.ts";
import { REPORT_ID, report, reviewed } from "./iep-report-fixtures.ts";
import Harness from "./harness/RevisionMarkHarness.svelte";
import Trail from "#lib/components/iep/IepReportTrail.svelte";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const GOAL = "7b3f0000-0000-4000-8000-000000000001";
const ITEM = "a1a10000-0000-4000-8000-000000000001";
const item = (over: Record<string, unknown> = {}) => ({ id: ITEM, target: IepRevisionTarget.STRENGTHS, ref: null, comment: "Say more about the week", resolved: false, ...over });
const revision = (items = [item()]) => ({ review_id: "b1b10000-0000-4000-8000-000000000001", requested_at: "2026-09-22T03:00:00.000Z", requested_by: "ratih", note: null, items });
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const reviewer = () => {
  const state = new IepReportState(REPORT_ID);
  state.report = report({ status: IepReportStatus.COORDINATOR_REVIEW, can_review: true, can_submit: false });
  return state;
};

describe("the flags of a review, kept as a revision", () => {
  it("sends only once something is flagged or said, and every flagged field says what to put right", () => {
    const draft = new IepRevisionDraftState(() => reviewer());
    expect(draft.canSend).toBe(false);

    draft.flag(IepRevisionTarget.STRENGTHS, null);
    expect(draft.canSend).toBe(false);
    draft.setComment(IepRevisionTarget.STRENGTHS, null, "  Say more  ");
    expect(draft.canSend).toBe(true);
    draft.unflag(IepRevisionTarget.STRENGTHS, null);
    expect(draft.canSend).toBe(false);
    draft.setNote("Look at it again");
    expect(draft.canSend).toBe(true);
  });

  it("keeps a flag for each field apart, even the fields of the same kind, and limits what is said", () => {
    const draft = new IepRevisionDraftState(() => reviewer());

    draft.flag(IepRevisionTarget.HOME_POINT, "0");
    draft.flag(IepRevisionTarget.HOME_POINT, "1");
    draft.flag(IepRevisionTarget.SCORE, GOAL);
    draft.setComment(IepRevisionTarget.HOME_POINT, "1", "x".repeat(LIMITS.IEP_REVISION_ITEM_MAX + 50));

    expect(draft.count).toBe(3);
    expect(draft.has(IepRevisionTarget.HOME_POINT, "0")).toBe(true);
    expect(draft.has(IepRevisionTarget.SCORE, "elsewhere")).toBe(false);
    expect(draft.commentOf(IepRevisionTarget.HOME_POINT, "1")).toHaveLength(LIMITS.IEP_REVISION_ITEM_MAX);
  });

  it("sends the revision with its points and the general note, and starts again", async () => {
    const decided = report({ status: IepReportStatus.REVISION_REQUESTED, can_review: false });
    const fetch = mockApi({ [iepReportDecisionPath(REPORT_ID, "coordinator")]: [ok(decided)] });
    const draft = new IepRevisionDraftState(() => reviewer());
    draft.flag(IepRevisionTarget.SCORE, GOAL);
    draft.setComment(IepRevisionTarget.SCORE, GOAL, " Is it a 4? ");
    draft.flag(IepRevisionTarget.STRENGTHS, null);
    draft.setComment(IepRevisionTarget.STRENGTHS, null, "Say more");
    draft.setNote(" See the notes ");

    expect(await draft.send()).toBe(true);

    const body = JSON.parse(String((calls(fetch, "POST")[0]![1] as RequestInit).body));
    expect(body).toMatchObject({ command: "REQUEST_REVISION", comment: "See the notes", items: [{ target: "SCORE", ref: GOAL, comment: "Is it a 4?" }, { target: "STRENGTHS", comment: "Say more" }] });
    expect(body.items[1]).not.toHaveProperty("ref");
    expect(draft.count).toBe(0);
    expect(draft.note).toBe("");
  });

  it("does not send for someone who may not decide the report", async () => {
    const state = new IepReportState(REPORT_ID);
    state.report = report({ can_review: false });
    const draft = new IepRevisionDraftState(() => state);
    draft.setNote("Look again");

    expect(draft.canSend).toBe(false);
    expect(await draft.send()).toBe(false);
  });
});

describe("a field of the week in a revision", () => {
  it("lets the coordinator flag it in a review, say what to put right with a counter, and take the flag away", async () => {
    const draft = new IepRevisionDraftState(() => reviewer());
    draft.active = true;
    render(Harness, { draft, field: IepRevisionTarget.STRENGTHS, label: "Strengths" });

    await userEvent.click(screen.getByRole("button", { name: "Flag: Strengths" }));
    const box = screen.getByRole("textbox", { name: /What to put right: Strengths/ });
    await userEvent.type(box, "Say more");

    expect(draft.commentOf(IepRevisionTarget.STRENGTHS, null)).toBe("Say more");
    expect(screen.getByText(`8/${LIMITS.IEP_REVISION_ITEM_MAX}`)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: IepRevisionText.UNFLAG }));
    expect(draft.count).toBe(0);
    expect(screen.getByRole("button", { name: "Flag: Strengths" })).toBeInTheDocument();
  });

  it("shows nothing to anyone but the coordinator in a review and the teacher of a revised week", () => {
    const ws = new IepEvidenceWeekState(PLAN_ID, () => "2026-09-14");
    ws.evidence = evidenceWeek({ revision: null });
    render(Harness, { ws, field: IepRevisionTarget.STRENGTHS, label: "Strengths" });

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("tells the teacher what the coordinator said under the field, and marks it fixed or open again", async () => {
    const ws = new IepEvidenceWeekState(PLAN_ID, () => "2026-09-14");
    ws.week = "2026-09-14";
    ws.evidence = evidenceWeek({ revision: revision(), can_write: true });
    const fetch = mockApi({
      [iepRevisionItemPath(ITEM)]: [ok({ resolved: true }), ok({ resolved: false })],
      [iepEvidenceWeekPath(PLAN_ID, "2026-09-14")]: [ok(evidenceWeek({ revision: revision([item({ resolved: true })]), can_write: true })), ok(evidenceWeek({ revision: revision(), can_write: true }))],
    });
    render(Harness, { ws, field: IepRevisionTarget.STRENGTHS, label: "Strengths" });

    const note = screen.getByRole("note", { name: "Revision: Strengths" });
    expect(within(note).getByText("Say more about the week")).toBeInTheDocument();
    expect(ws.openRevisionCount).toBe(1);
    expect(ws.canSubmit).toBe(false);
    await userEvent.click(within(note).getByRole("button", { name: IepRevisionText.MARK_FIXED }));

    await vi.waitFor(() => expect(ws.openRevisionCount).toBe(0));
    expect(JSON.parse(String((calls(fetch, "PUT")[0]![1] as RequestInit).body))).toEqual({ resolved: true });
    expect(within(screen.getByRole("note")).getByText(IepRevisionText.FIXED)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: IepRevisionText.UNDO }));
    await vi.waitFor(() => expect(ws.openRevisionCount).toBe(1));
  });

  it("offers no way to mark a point fixed to a week that cannot be written", () => {
    const ws = new IepEvidenceWeekState(PLAN_ID, () => "2026-09-14");
    ws.evidence = evidenceWeek({ revision: revision(), can_write: false });
    render(Harness, { ws, field: IepRevisionTarget.STRENGTHS, label: "Strengths" });

    expect(screen.getByRole("note")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("the points of a revision in the trail", () => {
  it("names each field, says what to put right, and whether it was fixed", () => {
    const review = { ...reviewed(IepReviewDecision.COORDINATOR_REVISION_REQUESTED), comment: "Look again", items: [item(), item({ id: "a1a10000-0000-4000-8000-000000000002", target: IepRevisionTarget.HOME_POINT, ref: "1", comment: "Too short", resolved: true })] };

    render(Trail, { reviews: [review] });

    const list = within(screen.getByRole("list", { name: IepRevisionText.CALLOUT }));
    expect(list.getAllByRole("listitem").map((row) => row.textContent?.replace(/\s+/g, " ").trim())).toEqual(["Strengths Say more about the week Open", "Home-School Point 2 Too short Fixed"]);
    expect(revisionFieldLabel({ target: IepRevisionTarget.SCORE, ref: GOAL })).toBe("Score");
  });
});
