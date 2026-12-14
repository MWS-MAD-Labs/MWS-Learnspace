import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativeSummarySheet from "#lib/components/class-narrative/NarrativeSummarySheet.svelte";
import { SUMMARY_KEY } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const summary = { version: 1, focus_general: "This month.", done: false, can_reopen: false, has_writer: true, writers: [{ person_id: "p", name: "Guru TK Rina" }], can_write: true, groups: [] };
const stateOf = (pending: { key: string; name: string; writers: string[] }[]) => {
  const state = new ClassNarrativeState("class", "2026-12");
  state.narrative = { status: "DRAFT", version: 1, summary, sees_all: false, progress: { done: 5, total: 5 + pending.length, pending }, subjects: [], can_decide: false, review: { phases: [], phase: null }, delivery: null } as unknown as ClassNarrative;
  state.students = [];
  state.drafts = { [SUMMARY_KEY]: { focus: "This month.", objectives: [], groups: [1, 2, 3].map((level) => ({ level, is_rest: level === 3, student_ids: [], texts: {} as never })) } };
  return state;
};

describe("the workflow beside the learning focus", () => {
  it("shows one waiting section and the auto-send note directly", () => {
    const state = stateOf([{ key: "english", name: "English", writers: ["Guru Mapel TK Ayu"] }]);
    render(NarrativeSummarySheet, { state, summary, level: null });

    expect(screen.getByText("5 of 6 Required Sections Done")).toBeInTheDocument();
    expect(screen.getByText("Waiting for English · Guru Mapel TK Ayu")).toBeInTheDocument();
    expect(screen.getByText("The narrative will be sent automatically when every required section is Done.")).toBeInTheDocument();
  });

  it("keeps several waiting sections behind a compact list", async () => {
    const state = stateOf([{ key: "english", name: "English", writers: ["Ayu"] }, { key: "science", name: "Science", writers: ["Rina", "Dian"] }]);
    render(NarrativeSummarySheet, { state, summary, level: null });

    await userEvent.click(screen.getByRole("button", { name: "2 Sections" }));
    const dialog = screen.getByRole("dialog", { name: "Required Sections Still Waiting" });
    expect(dialog).toHaveTextContent("English");
    expect(dialog).toHaveTextContent("Ayu");
    expect(dialog).toHaveTextContent("Science");
    expect(dialog).toHaveTextContent("Rina, Dian");
  });

  it("leaves the workflow, and the panel of a reader, to the review beside the sheet", () => {
    const state = stateOf([]);
    const read = { ...summary, can_write: false, done: true };
    render(NarrativeSummarySheet, { state, summary: read, level: null, workflow: false });

    expect(screen.queryByText(/Required Sections Done/)).toBeNull();
    expect(screen.queryByText("What Happens Next")).toBeNull();
    expect(screen.queryByRole("complementary")).toBeNull();
  });
});
