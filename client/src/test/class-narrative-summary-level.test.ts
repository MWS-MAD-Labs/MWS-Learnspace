import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativeSummaryLevel from "#lib/components/class-narrative/NarrativeSummaryLevel.svelte";
import { NarrativePart, SUMMARY_KEY } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const texts = () => Object.fromEntries(Object.values(NarrativePart).map((part) => [part, ""])) as Record<NarrativePart, string>;

describe("a level of the homeroom summary", () => {
  it("shows one part at a time in tabs, and reads the text for one of its students in the preview beside", async () => {
    const state = new ClassNarrativeState("class", "2026-12");
    state.narrative = { status: "DRAFT", version: 1, summary: { version: 1, focus_general: "", done: false, can_reopen: false, has_writer: true, writers: [], can_write: true, groups: [] }, subjects: [], can_decide: false, review: { phases: [], phase: null }, delivery: null } as unknown as ClassNarrative;
    state.students = [{ id: "a", full_name: "Ana Lestari" }, { id: "b", full_name: "Budi Santoso" }];
    state.drafts = { [SUMMARY_KEY]: { focus: "", objectives: [], groups: [{ level: 3, is_rest: false, student_ids: ["a", "b"], texts: { ...texts(), highlights: "#N led the plan. {student_name} smiled." } }] } };
    render(NarrativeSummaryLevel, { state, group: state.draft(SUMMARY_KEY).groups[0]!, disabled: false, reader: false, missing: [], onremove: () => undefined });
    const user = userEvent.setup();

    expect(screen.getByRole("tab", { name: "Highlights" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Ana led the plan. Ana Lestari smiled.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "2 students" })).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /Areas of Growth/ }));
    expect(screen.getByRole("tab", { name: /Areas of Growth/ }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Nothing written yet")).toBeTruthy();
  });

  it("is read as it stands by who does not write it: no student to pick, the words that change for each student marked", () => {
    const state = new ClassNarrativeState("class", "2026-12");
    state.students = [{ id: "a", full_name: "Ana Lestari" }];
    const group = { level: 3, is_rest: false, student_ids: ["a"], texts: { ...texts(), highlights: "{student_name} led the plan.\n\nThe group followed." } };
    render(NarrativeSummaryLevel, { state, group, disabled: true, reader: true, missing: [], onremove: () => undefined });
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByText("Full Name")).toHaveAttribute("title", "{student_name}");
    expect(screen.getByText("The group followed.")).toBeTruthy();
    expect(screen.getByText("Everyone not named: No")).toBeTruthy();
  });
});
