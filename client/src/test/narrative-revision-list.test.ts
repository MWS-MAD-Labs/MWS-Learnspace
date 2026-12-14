import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativeRevisionList from "#lib/components/class-narrative/NarrativeRevisionList.svelte";
import { NarrativePart, NarrativeRevisionStatus } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import type { ClassNarrative, NarrativeReview } from "#lib/validation/class-narrative.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const LONG = "Students explored shapes around the school and compared them with the shapes they drew at home, then sorted them by sides and corners. ".repeat(4).trim();

const stateWith = (reviews: NarrativeReview[]) => {
  const state = new ClassNarrativeState("class", "2026-12");
  state.narrative = { status: "REVISION_REQUESTED", version: 3, summary: null, subjects: [], can_decide: false, review: { phases: [], phase: null } } as unknown as ClassNarrative;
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
  });

  it("offers no Reply to the writer", () => {
    render(NarrativeRevisionList, { state: stateWith([{ id: "r1", decision: "REVISION_REQUESTED", comment: "WDYM?", phase: 0, actor_name: "Editor", created_at: "2026-12-14T03:00:00.000Z", items: [{ id: "r1:0", target: { scope: "SUMMARY" }, comment: "WDYM?", status: NarrativeRevisionStatus.UNCLEAR, question: { text: "Hah?", by: "Rina", at: "" } }] }]) });
    expect(screen.queryByRole("button", { name: "Reply" })).toBeNull();
  });
});

