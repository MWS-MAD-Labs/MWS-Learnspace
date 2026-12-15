import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativeSummarySheet from "#lib/components/class-narrative/NarrativeSummarySheet.svelte";
import { SUMMARY_KEY } from "#lib/constants/class-narrative.ts";
import { IepTokenLabel } from "#lib/constants/copy.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const summary = { version: 1, focus_general: "This month.", done: false, revision_parts: [], revision_levels: [], can_reopen: false, has_writer: true, writers: [{ person_id: "p", name: "Guru TK Rina" }], can_write: true, groups: [] };
const stateOf = (pending: { key: string; name: string; writers: string[] }[]) => {
  const state = new ClassNarrativeState("class", "2026-12");
  state.narrative = { status: "DRAFT", version: 1, summary, sees_all: false, progress: { done: 5, total: 5 + pending.length, pending }, subjects: [], can_decide: false, review: { phases: [], phase: null }, delivery: null } as unknown as ClassNarrative;
  state.students = [];
  state.drafts = { [SUMMARY_KEY]: { focus: "This month.", objectives: [], groups: [1, 2, 3].map((level) => ({ level, is_rest: level === 3, student_ids: [], texts: {} as never })) } };
  return state;
};

describe("the learning focus sheet", () => {
  it("gives the text the whole width while writing, and leaves the progress and what happens next to the review panel", () => {
    render(NarrativeSummarySheet, { state: stateOf([{ key: "english", name: "English", writers: ["Ayu"] }]), summary, level: null });

    expect(screen.getByLabelText(/What the class learned this month/)).toBeInTheDocument();
    expect(screen.queryByText("Subjects Named in the Text")).toBeNull();
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.queryByText(/Required Sections Done/)).toBeNull();
    expect(screen.queryByText("What Happens Next")).toBeNull();
  });

  it("offers Insert Word on the learning focus, as on the parts of a level, and adds the word chosen at the end", async () => {
    const state = stateOf([]);
    render(NarrativeSummarySheet, { state, summary, level: null });

    await userEvent.click(screen.getByRole("button", { name: /Insert Word/ }));
    await userEvent.click(screen.getByRole("menuitem", { name: IepTokenLabel.STUDENT_NAME }));
    expect(state.draft(SUMMARY_KEY).focus).toBe("This month.{student_name}");
  });

  it("has no Insert Word for a reader", () => {
    render(NarrativeSummarySheet, { state: stateOf([]), summary: { ...summary, can_write: false, done: true }, level: null });
    expect(screen.queryByRole("button", { name: /Insert Word/ })).toBeNull();
  });

  it("gives a reader the paragraph alone, with no panel beside it", () => {
    const read = { ...summary, can_write: false, done: true };
    render(NarrativeSummarySheet, { state: stateOf([]), summary: read, level: null });

    expect(screen.getByText("This month.")).toBeInTheDocument();
    expect(screen.queryByRole("complementary")).toBeNull();
  });
});
