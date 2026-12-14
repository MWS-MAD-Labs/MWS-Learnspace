import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import NarrativeRevisionNotice from "#lib/components/class-narrative/NarrativeRevisionNotice.svelte";
import { NarrativeRevisionStatus } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const SCIENCE = "5a000000-0000-4000-8000-000000000001";
const editor = () => {
  const state = new ClassNarrativeState("class", "2026-12");
  state.narrative = { status: "EDITOR_REVIEW", version: 2, summary: null, subjects: [], can_decide: true } as unknown as ClassNarrative;
  state.reviews = [];
  state.revisionItems = [{ target: { scope: "SUBJECT", subject_id: SCIENCE }, comment: "Name the plants." }, { target: { scope: "GENERAL" }, comment: "Shorter sentences." }];
  return state;
};

afterEach(() => localStorage.clear());

describe("a saved revision point before any revision was sent", () => {
  it("shows as a card at its own point only, and can be removed", async () => {
    const state = editor();
    render(NarrativeRevisionNotice, { narrativeState: state, subjectId: SCIENCE });

    expect(screen.getByText("Name the plants.")).toBeInTheDocument();
    expect(screen.queryByText("Shorter sentences.")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Remove Revision Point" }));
    expect(state.revisionItems.map((item) => item.comment)).toEqual(["Shorter sentences."]);
  });
});

describe("a point the writer found unclear", () => {
  it("shows the writer's question apart from the editor's words, and asks nothing more of the writer", () => {
    const state = new ClassNarrativeState("class", "2026-12");
    state.narrative = { status: "REVISION_REQUESTED", version: 3, summary: null, subjects: [], can_decide: false } as unknown as ClassNarrative;
    state.reviews = [{ id: "r1", decision: "REVISION_REQUESTED", comment: "WDYM?", phase: 0, actor_name: "Editor", created_at: "2026-12-14T03:00:00.000Z", items: [
      { id: "r1:0", target: { scope: "SUBJECT", subject_id: SCIENCE }, comment: "WDYM?", status: NarrativeRevisionStatus.UNCLEAR, question: { text: "Hah?", by: "Guru TK Rina", at: "" } },
    ] }];
    render(NarrativeRevisionNotice, { narrativeState: state, subjectId: SCIENCE, canResolve: true });

    expect(screen.getByText("Editor · What Should Change")).toBeInTheDocument();
    expect(screen.getByText("WDYM?")).toBeInTheDocument();
    expect(screen.getByText("Question · Guru TK Rina")).toBeInTheDocument();
    expect(screen.getByText("Hah?")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Mark addressed/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Mark unclear/i })).toBeNull();
  });
});

describe("an unclear point in the card at the text, for the editor", () => {
  it("is answered there too: Close then Reply at the right, and Reply opens the dialog on the same words", async () => {
    const state = new ClassNarrativeState("class", "2026-12");
    state.narrative = { status: "EDITOR_REVIEW", version: 4, summary: null, subjects: [], can_decide: true } as unknown as ClassNarrative;
    state.reviews = [{ id: "r1", decision: "REVISION_REQUESTED", comment: "WDYM?", phase: 0, actor_name: "Editor", created_at: "2026-12-14T03:00:00.000Z", items: [
      { id: "r1:0", target: { scope: "SUBJECT", subject_id: SCIENCE }, comment: "Fine.", status: NarrativeRevisionStatus.RESOLVED },
      { id: "r1:1", target: { scope: "SUBJECT", subject_id: SCIENCE, selected_text: "In October" }, comment: "WDYM?", status: NarrativeRevisionStatus.UNCLEAR, question: { text: "Hah?", by: "Rina", at: "" } },
    ] }];
    render(NarrativeRevisionNotice, { narrativeState: state, subjectId: SCIENCE });

    const buttons = screen.getAllByRole("button", { name: /^(Close|Reply)$/ });
    expect(buttons.map((button) => button.textContent?.trim())).toEqual(["Close", "Reply"]);
    await userEvent.click(screen.getByRole("button", { name: "Reply" }));
    expect(state.asking).toBe(true);
    expect(state.revisionTarget).toEqual({ scope: "SUBJECT", subject_id: SCIENCE });
    expect(state.revisionSelectedText).toBe("In October");
    expect(state.revisionReplyTo).toEqual({ review_id: "r1", item_index: 1 });
  });

  it("offers the writer no Reply nor Close", () => {
    const state = new ClassNarrativeState("class", "2026-12");
    state.narrative = { status: "EDITOR_REVIEW", version: 4, summary: null, subjects: [], can_decide: false } as unknown as ClassNarrative;
    state.reviews = [{ id: "r1", decision: "REVISION_REQUESTED", comment: "WDYM?", phase: 0, actor_name: "Editor", created_at: "", items: [{ id: "r1:0", target: { scope: "SUBJECT", subject_id: SCIENCE }, comment: "WDYM?", status: NarrativeRevisionStatus.UNCLEAR, question: { text: "Hah?", by: "Rina", at: "" } }] }];
    render(NarrativeRevisionNotice, { narrativeState: state, subjectId: SCIENCE, canResolve: true });
    expect(screen.queryByRole("button", { name: "Reply" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });
});

