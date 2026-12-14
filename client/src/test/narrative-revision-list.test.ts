import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativeRevisionList from "#lib/components/class-narrative/NarrativeRevisionList.svelte";
import { NarrativePart } from "#lib/constants/class-narrative.ts";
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
        { id: "r1:0", target: { scope: "SUMMARY" }, comment: "WDYM", status: "OPEN" },
        { id: "r1:1", target: { scope: "SUMMARY_PART", level: 2, part: NarrativePart.HIGHLIGHTS, selected_text: LONG }, comment: "WDMY again", status: "OPEN" },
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
});
