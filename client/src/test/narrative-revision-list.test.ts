import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativeRevisionList from "#lib/components/class-narrative/NarrativeRevisionList.svelte";
import { NarrativePart, NarrativeRevisionStatus } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { ClassNarrative, NarrativeReview } from "#lib/validation/class-narrative.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));
const closeCall = vi.hoisted(() => vi.fn());
vi.mock("#lib/api/class-narrative-api.ts", async (actual) => ({ ...(await actual<object>()), closeNarrativeRevision: closeCall }));

const LONG = "Students explored shapes around the school and compared them with the shapes they drew at home, then sorted them by sides and corners. ".repeat(4).trim();

const stateWith = (reviews: NarrativeReview[]) => {
  const state = new ClassNarrativeState("class", "2026-12");
  state.narrative = { status: "REVISION_REQUESTED", version: 3, summary: null, sees_all: true, sections: [], subjects: [], can_decide: false, review: { phases: [], phase: null } } as unknown as ClassNarrative;
  state.reviews = reviews;
  return state;
};

describe("the targeted revisions in the review panel", () => {
  it("shows each point with its own words under its request, and opens a long one whole", async () => {
    render(NarrativeRevisionList, { state: stateWith([
      { id: "r1", decision: "REVISION_REQUESTED", comment: "WDYM\nWDMY again", phase: 0, actor_name: "Editor", created_at: "2026-12-14T03:00:00.000Z", items: [
        { id: "r1:0", target: { scope: "SUMMARY" }, comment: "WDYM", status: NarrativeRevisionStatus.OPEN },
        { id: "r1:1", target: { scope: "SUMMARY_PART", level: 2, part: NarrativePart.HIGHLIGHTS, selected_text: LONG }, comment: "WDMY again", status: NarrativeRevisionStatus.OPEN },
      ] },
    ]) });

    expect(screen.getByText("Targeted Revisions")).toBeInTheDocument();
    expect(screen.getByText(/Revision 1/)).toBeInTheDocument();
    const focus = screen.getByRole("button", { name: /Learning Focus/ });
    expect(focus).toHaveTextContent("WDYM");
    expect(focus).not.toHaveTextContent("WDMY again");

    await userEvent.click(screen.getByRole("button", { name: /Level 2 · Highlights/ }));
    const dialog = screen.getByRole("dialog", { name: "Level 2 · Highlights" });
    expect(within(dialog).getByText(LONG)).toBeInTheDocument();
    expect(within(dialog).getByText("WDMY again")).toBeInTheDocument();
  });

  it("shows nothing before any revision was requested", () => {
    render(NarrativeRevisionList, { state: stateWith([]) });
    expect(screen.queryByText("Targeted Revisions")).toBeNull();
  });

  it("keeps the editor's words apart from the writer's question, and lets the editor answer an unclear point on the same words", async () => {
    const state = stateWith([
      { id: "r1", decision: "REVISION_REQUESTED", comment: "WDYM?", phase: 0, actor_name: "Editor", created_at: "2026-12-14T03:00:00.000Z", items: [
        { id: "r1:0", target: { scope: "SUMMARY_PART", level: 3, part: NarrativePart.HIGHLIGHTS, selected_text: "Alesha is becoming." }, comment: "WDYM?", status: NarrativeRevisionStatus.UNCLEAR, question: { text: "Hah?", by: "Guru TK Rina", at: "2026-12-14T04:00:00.000Z" } },
        { id: "r1:1", target: { scope: "SUMMARY" }, comment: "Shorter.", status: NarrativeRevisionStatus.RESOLVED },
      ] },
    ]);
    state.narrative = { ...state.narrative!, status: "EDITOR_REVIEW", can_decide: true } as ClassNarrative;
    render(NarrativeRevisionList, { state });

    const unclear = screen.getByRole("button", { name: /Level 3 · Highlights/ });
    expect(unclear).toHaveTextContent("Unclear");
    expect(unclear).toHaveTextContent("Editor");
    expect(unclear).toHaveTextContent("WDYM?");
    expect(unclear).toHaveTextContent("Question · Guru TK Rina");
    expect(unclear).toHaveTextContent("Hah?");
    expect(screen.getByRole("button", { name: /Learning Focus/ })).toHaveTextContent("Addressed");

    expect(screen.getAllByRole("button", { name: "Reply" })).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Reply" }));
    expect(state.asking).toBe(true);
    expect(state.revisionTarget).toEqual({ scope: "SUMMARY_PART", level: 3, part: NarrativePart.HIGHLIGHTS });
    expect(state.revisionSelectedText).toBe("Alesha is becoming.");
    expect(state.unclearLeft).toBe(1);

    // Saved, the reply names the point it answers, which then waits for nothing more.
    state.setComment("The first sentence.");
    state.saveRevisionDraft();
    expect(state.revisionItems[0]!.reply_to).toEqual({ review_id: "r1", item_index: 0 });
    expect(state.unclearLeft).toBe(0);
    expect(state.revisionsNeedYou).toBe(false);
    expect(await screen.findByText("Reply Saved")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reply" })).toBeNull();
  });

  it("lets the editor close an unclear point after asking, and holds Approve until then", async () => {
    const state = stateWith([{ id: "r1", decision: "REVISION_REQUESTED", comment: "WDYM?", phase: 0, actor_name: "Editor", created_at: "2026-12-14T03:00:00.000Z", items: [{ id: "r1:0", target: { scope: "SUMMARY" }, comment: "WDYM?", status: NarrativeRevisionStatus.UNCLEAR, question: { text: "Hah?", by: "Rina", at: "" } }] }]);
    state.narrative = { ...state.narrative!, status: "EDITOR_REVIEW", can_decide: true } as ClassNarrative;
    expect(state.decisionHint).toBe("1 unclear point needs a Reply or Close");
    expect(state.revisionsNeedYou).toBe(true);
    render(NarrativeRevisionList, { state });
    // Only a dot on the tab says it waits; no words here.
    expect(screen.queryByText("1 unclear point needs a Reply or Close")).toBeNull();
    const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    closeCall.mockResolvedValue({ status: LoadStatus.OK, data: true });
    vi.spyOn(state, "load").mockResolvedValue();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(closeCall).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: "Close This Point?" }));
    expect(closeCall).toHaveBeenCalledWith("class", expect.any(String), "r1", 0, expect.anything());
  });

  it("says how each unclear point was answered", () => {
    render(NarrativeRevisionList, { state: stateWith([
      { id: "r2", decision: "REVISION_REQUESTED", comment: "Clearer.", phase: 0, actor_name: "Editor", created_at: "2026-12-15T03:00:00.000Z", items: [{ id: "r2:0", target: { scope: "SUMMARY" }, comment: "Clearer.", status: NarrativeRevisionStatus.CLOSED, closed: { by: "Super Admin", at: "" } }] },
      { id: "r1", decision: "REVISION_REQUESTED", comment: "WDYM?", phase: 0, actor_name: "Editor", created_at: "2026-12-14T03:00:00.000Z", items: [{ id: "r1:0", target: { scope: "SUMMARY" }, comment: "WDYM?", status: NarrativeRevisionStatus.REPLIED, replied_in: "r2" }] },
    ]) });
    expect(screen.getByText("Closed · Super Admin")).toBeInTheDocument();
    expect(screen.getByText("Replied in Revision 2")).toBeInTheDocument();
  });

  it("offers no Reply to the writer", () => {
    render(NarrativeRevisionList, { state: stateWith([{ id: "r1", decision: "REVISION_REQUESTED", comment: "WDYM?", phase: 0, actor_name: "Editor", created_at: "2026-12-14T03:00:00.000Z", items: [{ id: "r1:0", target: { scope: "SUMMARY" }, comment: "WDYM?", status: NarrativeRevisionStatus.UNCLEAR, question: { text: "Hah?", by: "Rina", at: "" } }] }]) });
    expect(screen.queryByRole("button", { name: "Reply" })).toBeNull();
  });

  it("marks Revisions for the writer while a point in a section they write is open, and not once it is answered", () => {
    const state = stateWith([{ id: "r1", decision: "REVISION_REQUESTED", comment: "x", phase: 0, actor_name: "Editor", created_at: "2026-12-14T03:00:00.000Z", items: [{ id: "r1:0", target: { scope: "SUBJECT", subject_id: "s1" }, comment: "x", status: NarrativeRevisionStatus.OPEN }] }]);
    state.narrative = { ...state.narrative!, subjects: [{ subject_id: "s1", subject_name: "Math", can_write: true }] } as unknown as ClassNarrative;
    expect(state.revisionsNeedYou).toBe(true);
    state.narrative = { ...state.narrative!, subjects: [{ subject_id: "s1", subject_name: "Math", can_write: false }] } as unknown as ClassNarrative;
    expect(state.revisionsNeedYou).toBe(false);
    state.narrative = { ...state.narrative!, subjects: [{ subject_id: "s1", subject_name: "Math", can_write: true }] } as unknown as ClassNarrative;
    state.reviews = [{ ...state.reviews[0]!, items: [{ ...state.reviews[0]!.items![0]!, status: NarrativeRevisionStatus.UNCLEAR }] }];
    expect(state.revisionsNeedYou).toBe(false);
  });
});

