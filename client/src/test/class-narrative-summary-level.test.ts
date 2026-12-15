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
  it("shows a completed level as the family text in the main space and changes the student being read", async () => {
    const state = new ClassNarrativeState("class", "2026-12");
    state.narrative = { status: "DRAFT", version: 1, summary: { version: 1, focus_general: "", done: true, can_reopen: true, has_writer: true, writers: [], can_write: true, groups: [] }, subjects: [], can_decide: false, review: { phases: [], phase: null }, delivery: null } as unknown as ClassNarrative;
    state.students = [{ id: "a", full_name: "Ana Lestari" }, { id: "b", full_name: "Budi Santoso" }];
    state.drafts = { [SUMMARY_KEY]: { focus: "", objectives: [], groups: [{ level: 3, is_rest: false, student_ids: ["a", "b"], texts: { ...texts(), highlights: "#N led the plan. {student_name} smiled." } }] } };
    render(NarrativeSummaryLevel, { state, group: state.draft(SUMMARY_KEY).groups[0]!, disabled: true, reader: false, done: true, missing: [] });
    const user = userEvent.setup();

    expect(screen.getByRole("tab", { name: "Highlights" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Ana led the plan. Ana Lestari smiled.")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("button", { name: "2 students" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Read as Ana Lestari" }));
    await user.click(screen.getByRole("option", { name: "Budi Santoso" }));
    expect(screen.getByText("Budi led the plan. Budi Santoso smiled.")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /Areas of Growth/ }));
    expect(screen.getByRole("tab", { name: /Areas of Growth/ }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Nothing written yet")).toBeTruthy();
    expect(screen.getByText("This is how this section will appear in the family report.")).toBeTruthy();
  });

  it("is read as it stands by who does not write it: no student to pick, the words that change for each student marked", () => {
    const state = new ClassNarrativeState("class", "2026-12");
    state.students = [{ id: "a", full_name: "Ana Lestari" }];
    const group = { level: 3, is_rest: false, student_ids: ["a"], texts: { ...texts(), highlights: "{student_name} led the plan.\n\nThe group followed." } };
    render(NarrativeSummaryLevel, { state, group, disabled: true, reader: true, missing: [] });
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByText("{student_name}")).toHaveAttribute("title", "Full Name");
    expect(screen.getByText("The group followed.")).toBeTruthy();
    expect(screen.getByText("Selected Students")).toBeTruthy();
  });

  it("gives the writer the whole width, switches between Everyone and Selected Students, and only the selected mode shows the chooser", async () => {
    const state = new ClassNarrativeState("class", "2026-12");
    state.narrative = { status: "DRAFT", version: 1, summary: { version: 1, focus_general: "", done: false, can_reopen: false, has_writer: true, writers: [], can_write: true, groups: [] }, subjects: [], can_decide: false, review: { phases: [], phase: null }, delivery: null } as unknown as ClassNarrative;
    state.students = [{ id: "a", full_name: "Ana Lestari" }];
    state.drafts = { [SUMMARY_KEY]: { focus: "", objectives: [], groups: [1, 2, 3].map((level) => ({ level, is_rest: false, student_ids: [], texts: texts() })) } };
    render(NarrativeSummaryLevel, { state, group: state.draft(SUMMARY_KEY).groups[2]!, disabled: false, reader: false, missing: [] });
    const user = userEvent.setup();

    expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.getByRole("radio", { name: "Selected Students" })).toBeChecked();
    expect(screen.getByRole("button", { name: /Choose students/ })).toBeTruthy();
    expect(screen.getByText("Choose at least one student for this level before saving.")).toBeTruthy();
    expect(state.summaryLevelProblem(3)).toBe("Choose at least one student for this level before saving.");
    await user.click(screen.getByRole("radio", { name: "Everyone" }));
    expect(screen.queryByRole("button", { name: /Choose students/ })).toBeNull();
    expect(state.draft(SUMMARY_KEY).groups.map((group) => group.is_rest)).toEqual([false, false, true]);
    expect(screen.getByText("1 student currently falls into this level")).toBeTruthy();
    expect(state.summaryLevelProblem(3)).toBeNull();
  });

  it("offers every student with the current level as context", () => {
    const state = new ClassNarrativeState("class", "2026-12");
    state.narrative = { status: "DRAFT", version: 1, summary: { version: 1, focus_general: "", done: false, can_reopen: false, has_writer: true, writers: [], can_write: true, groups: [] }, subjects: [], can_decide: false, review: { phases: [], phase: null }, delivery: null } as unknown as ClassNarrative;
    state.students = [{ id: "a", full_name: "Ana Lestari" }, { id: "b", full_name: "Budi Santoso" }];
    state.drafts = { [SUMMARY_KEY]: { focus: "", objectives: [], groups: [{ level: 1, is_rest: false, student_ids: ["a"], texts: texts() }, { level: 2, is_rest: false, student_ids: [], texts: texts() }, { level: 3, is_rest: true, student_ids: [], texts: texts() }] } };
    render(NarrativeSummaryLevel, { state, group: state.draft(SUMMARY_KEY).groups[1]!, disabled: false, reader: false, missing: [] });

    expect(state.summaryStudentOptions(2)).toEqual([
      { value: "a", label: "Ana Lestari", hint: "Level 1" },
      { value: "b", label: "Budi Santoso", hint: "Level 3" },
    ]);
  });

  it("shows an unused state instead of narrative fields until students are assigned", () => {
    const state = new ClassNarrativeState("class", "2026-12");
    state.narrative = { status: "DRAFT", version: 1, summary: { version: 1, focus_general: "", done: false, can_reopen: false, has_writer: true, writers: [], can_write: true, groups: [] }, subjects: [], can_decide: false, review: { phases: [], phase: null }, delivery: null } as unknown as ClassNarrative;
    state.students = [{ id: "a", full_name: "Ana Lestari" }];
    state.drafts = { [SUMMARY_KEY]: { focus: "", objectives: [], groups: [1, 2, 3].map((level) => ({ level, is_rest: level === 3, student_ids: [], texts: texts() })) } };
    render(NarrativeSummaryLevel, { state, group: state.draft(SUMMARY_KEY).groups[0]!, disabled: false, reader: false, missing: [] });

    expect(screen.getByText("Not Used")).toBeTruthy();
    expect(screen.queryByText("No student currently uses this level.")).toBeNull();
    expect(screen.queryByRole("tab", { name: /Highlights/ })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Highlights" })).toBeNull();
  });
});
