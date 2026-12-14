import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import NarrativeRevisionNotice from "#lib/components/class-narrative/NarrativeRevisionNotice.svelte";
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
