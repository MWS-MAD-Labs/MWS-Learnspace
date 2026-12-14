import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativeReviewPanel from "#lib/components/class-narrative/NarrativeReviewPanel.svelte";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const stateOf = (status: string, pending: { key: string; name: string; writers: string[] }[]) => {
  const state = new ClassNarrativeState("class", "2026-12");
  state.narrative = { status, version: 1, summary: null, sees_all: false, progress: { done: 5, total: 5 + pending.length, pending }, subjects: [], can_decide: false, review: { phases: [], phase: null }, delivery: null } as unknown as ClassNarrative;
  return state;
};

describe("the review panel of a narrative", () => {
  it("starts with the progress, then who it waits for and the auto-send note, then what happens next once", () => {
    render(NarrativeReviewPanel, { state: stateOf("DRAFT", [{ key: "english", name: "English", writers: ["Guru Mapel TK Ayu"] }]) });

    const panel = screen.getByRole("complementary");
    expect(panel.firstElementChild).toHaveTextContent("5 of 6 Required Sections Done");
    expect(screen.getByText("Waiting for English · Guru Mapel TK Ayu")).toBeInTheDocument();
    expect(screen.getByText("The narrative will be sent automatically when every required section is Done.")).toBeInTheDocument();
    expect(screen.getAllByText("What Happens Next")).toHaveLength(1);
    expect(screen.getByText("Review Trail")).toBeInTheDocument();
  });

  it("drops the auto-send note once the narrative is in review", () => {
    render(NarrativeReviewPanel, { state: stateOf("EDITOR_REVIEW", []) });

    expect(screen.getByText("5 of 5 Required Sections Done")).toBeInTheDocument();
    expect(screen.queryByText(/sent automatically/)).toBeNull();
  });

  it("keeps several waiting sections behind a compact list", async () => {
    render(NarrativeReviewPanel, { state: stateOf("DRAFT", [{ key: "english", name: "English", writers: ["Ayu"] }, { key: "science", name: "Science", writers: ["Rina", "Dian"] }]) });

    await userEvent.click(screen.getByRole("button", { name: "2 Sections" }));
    const dialog = screen.getByRole("dialog", { name: "Required Sections Still Waiting" });
    expect(dialog).toHaveTextContent("Science");
    expect(dialog).toHaveTextContent("Rina, Dian");
  });
});
