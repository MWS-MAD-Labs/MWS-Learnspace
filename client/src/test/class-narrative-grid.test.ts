import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativeObjectiveLevels from "#lib/components/class-narrative/NarrativeObjectiveLevels.svelte";
import NarrativeObjectiveList from "#lib/components/class-narrative/NarrativeObjectiveList.svelte";
import { ObjectiveView } from "#lib/constants/class-narrative.ts";
import { ReportScale } from "#lib/constants/class-report.ts";
import { ObjectiveGridState } from "#lib/stores/class-narrative-grid.svelte.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { cellLabel, cellLegend, cellOptions, levelOfKey, markedStudents, moveCell, objectiveCode, placedCount, setStudentLevel, tallyOf } from "#lib/utils/class-narrative-grid.ts";
import type { SubjectDraft } from "#lib/utils/class-narrative.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const ANA = { id: "a", full_name: "Ana Lestari" };
const BUDI = { id: "b", full_name: "Budi Santoso" };
const CITRA = { id: "c", full_name: "Citra Ayu" };
const draft = (): SubjectDraft => ({ focus: "", groups: [], objectives: [{ id: "o1", text: "Count to 20", levels: { a: 3, b: 1 } }, { id: "o2", text: "Name shapes", levels: {} }] });

describe("the grid of a monthly subject", () => {
  it("reads the keys of the levels and moves like a spreadsheet, within the edges", () => {
    expect(["1", "2", "3", "0", "4", "a"].map((key) => levelOfKey(key, 3))).toEqual([1, 2, 3, null, null, null]);
    // A scale of five levels takes 4 and 5, and no more.
    expect(["4", "5", "6"].map((key) => levelOfKey(key, 5))).toEqual([4, 5, null]);
    expect(moveCell({ row: 0, col: 0 }, "ArrowUp", 3, 2)).toEqual({ row: 0, col: 0 });
    expect(moveCell({ row: 0, col: 0 }, "Enter", 3, 2)).toEqual({ row: 1, col: 0 });
    expect(moveCell({ row: 2, col: 1 }, "ArrowRight", 3, 2)).toEqual({ row: 2, col: 1 });
    expect(moveCell({ row: 2, col: 1 }, "ArrowLeft", 3, 2)).toEqual({ row: 2, col: 0 });
    expect(moveCell({ row: 0, col: 0 }, "x", 3, 2)).toBeNull();
    expect(objectiveCode(0)).toBe("O1");
  });

  it("sets and clears one cell, names it by the scale of the subject, and counts what is placed", () => {
    const set = setStudentLevel(draft(), "o2", "a", 2);
    expect(set.objectives[1]!.levels).toEqual({ a: 2 });
    expect(setStudentLevel(set, "o2", "a", null).objectives[1]!.levels).toEqual({});
    expect(cellLabel(3, ["Exploring", "Emerging", "Thriving"], "No level")).toBe("Thriving");
    expect(cellLabel(1, ["Beginner", "Developing", "Achieved"], "No level")).toBe("Beginner");
    expect(cellLabel(undefined, ["Beginner", "Developing", "Achieved"], "No level")).toBe("No level");
    expect(tallyOf(draft().objectives[0]!, [ANA, BUDI, CITRA], 3)).toEqual({ levels: [1, 0, 1], missing: 1 });
    expect(placedCount(draft(), [ANA, BUDI, CITRA])).toEqual({ placed: 2, total: 6 });
    // An objective with no text yet is not counted.
    expect(placedCount({ ...draft(), objectives: [...draft().objectives, { id: "o3", text: " ", levels: {} }] }, [ANA, BUDI, CITRA]).total).toBe(6);
  });
});

const narrativeState = (canWrite = true) => {
  const state = new ClassNarrativeState("class", "2026-12");
  state.narrative = { status: "DRAFT", version: 1, summary: null, sees_all: false, progress: null, can_decide: false, review: { phases: [], phase: null }, delivery: null, subjects: [{ subject_id: "s", subject_name: "Mathematics", homeroom_held: false, scale: ReportScale.EXPLORING, writers: [], focus: "", objectives: [], objective_levels: {}, version: 1, done: false, can_reopen: false, has_writer: true, can_write: canWrite, groups: [] }] } as unknown as ClassNarrative;
  state.students = [ANA, BUDI, CITRA];
  state.drafts = { s: draft() };
  return state;
};

describe("the selection in the grid", () => {
  it("puts the level typed in the chosen cell and goes to the next student, clears with Delete, and moves with the arrows", () => {
    const state = narrativeState();
    const grid = new ObjectiveGridState(state, "s");
    grid.select({ row: 0, col: 1 });
    expect(grid.key("2", false)).toBe(true);
    expect(state.draft("s").objectives[1]!.levels).toEqual({ a: 2 });
    expect(grid.cell).toEqual({ row: 1, col: 1 });
    grid.key("ArrowUp", false);
    expect(grid.key("Delete", false)).toBe(true);
    expect(state.draft("s").objectives[1]!.levels).toEqual({});
    // Read only, the arrows still move but nothing is typed.
    expect(grid.key("3", true)).toBe(false);
    expect(grid.key("ArrowDown", true)).toBe(true);
    expect(grid.key("q", false)).toBe(false);
  });

  it("adds an objective and chooses it, sets everyone to a level, and removes it after confirmation", async () => {
    const state = narrativeState();
    const grid = new ObjectiveGridState(state, "s");
    grid.addObjective();
    expect(grid.cell.col).toBe(2);
    grid.setText("Measure with hands");
    grid.setEveryoneAt(grid.cell.col, 1);
    expect(grid.objective).toMatchObject({ text: "Measure with hands", levels: { a: 1, b: 1, c: 1 } });
    const removing = grid.removeObjective();
    expect(confirm.request?.title).toBe("Remove this objective?");
    confirm.answer(true);
    await removing;
    expect(state.draft("s").objectives).toHaveLength(2);
    expect(grid.cell.col).toBe(1);
  });

  it("is filled from the keyboard in the Levels tab: a student, then a number, then the next one has the focus; left and right change the objective", async () => {
    const state = narrativeState();
    const grid = new ObjectiveGridState(state, "s");
    render(NarrativeObjectiveLevels, { grid, disabled: false });
    const user = userEvent.setup();
    // One objective at a time: O1 first, its full text as the heading. The arrows replace the old objective rail.
    expect(screen.getByRole("heading", { name: /Count to 20/ })).toBeInTheDocument();
    expect(screen.queryByRole("listbox", { name: "Objectives" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Next Objective" }));
    expect(screen.getByRole("heading", { name: /Name shapes/ })).toBeInTheDocument();
    screen.getByRole("radiogroup", { name: "Ana Lestari, O2: No level" }).focus();
    await user.keyboard("3");
    expect(screen.getByRole("radiogroup", { name: "Ana Lestari, O2: Thriving" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("radiogroup", { name: "Budi Santoso, O2: No level" }));
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(screen.getByRole("radiogroup", { name: "Budi Santoso, O1: Exploring" }));
    expect(screen.getByText("2 of 3 marked")).toBeInTheDocument();
  });

  it("puts a level with the buttons of a student, clears it with the same button, and sets everyone to a level from the menu", async () => {
    const state = narrativeState();
    const grid = new ObjectiveGridState(state, "s");
    render(NarrativeObjectiveLevels, { grid, disabled: false });
    const user = userEvent.setup();
    const cell = () => screen.getAllByRole("radiogroup")[2]!;
    await user.click(within(cell()).getByRole("radio", { name: "Emerging" }));
    expect(grid.levelAt(2, 0)).toBe(2);
    expect(within(cell()).getByRole("radio", { name: "Emerging" })).toHaveAttribute("aria-checked", "true");
    await user.click(within(cell()).getByRole("radio", { name: "Emerging" }));
    expect(grid.levelAt(2, 0)).toBeUndefined();
    // Three levels only: no button for not assessed.
    expect(within(cell()).getAllByRole("radio").map((radio) => radio.textContent?.trim())).toEqual(["Exploring", "Emerging", "Thriving"]);
    // Everyone goes to the level chosen, also who had another one.
    await user.click(screen.getByRole("button", { name: "Set Everyone for O1" }));
    await user.click(screen.getByRole("menuitem", { name: "Everyone to Emerging" }));
    expect([0, 1, 2].map((row) => grid.levelAt(row, 0))).toEqual([2, 2, 2]);
  });

  it("shows the students ten at a time, and the page follows the student chosen from the keyboard", async () => {
    const state = narrativeState();
    state.students = Array.from({ length: 12 }, (_, index) => ({ id: `s${index}`, full_name: `Student ${index + 1}` }));
    const grid = new ObjectiveGridState(state, "s");
    render(NarrativeObjectiveLevels, { grid, disabled: false });
    const user = userEvent.setup();
    expect(screen.getAllByRole("radiogroup")).toHaveLength(10);
    expect(screen.getByText("1 to 10 of 12")).toBeInTheDocument();
    screen.getByRole("radiogroup", { name: /Student 10,/ }).focus();
    await user.keyboard("2");
    expect(screen.getAllByRole("radiogroup")).toHaveLength(2);
    expect(document.activeElement).toBe(screen.getByRole("radiogroup", { name: /Student 11,/ }));
    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByRole("radiogroup", { name: "Student 10, O1: Emerging" })).toBeInTheDocument();
  });

  it("writes the objectives in their own tab, with room for long text, and opens there while none is written", async () => {
    const state = narrativeState();
    state.drafts = { s: { focus: "", groups: [], objectives: [] } };
    const grid = new ObjectiveGridState(state, "s");
    expect(grid.view).toBe(ObjectiveView.OBJECTIVES);
    expect(new ObjectiveGridState(narrativeState(), "s").view).toBe(ObjectiveView.LEVELS);
    render(NarrativeObjectiveList, { grid, disabled: false });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Add Objective" }));
    const box = screen.getByRole("textbox", { name: "Objective O1" });
    expect(box.tagName).toBe("TEXTAREA");
    await user.type(box, "Count to 20");
    expect(state.draft("s").objectives[0]!.text).toBe("Count to 20");
    expect(screen.getByText(/1 of 20 at most/)).toBeInTheDocument();
    // A written objective is removed only once that is confirmed.
    const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await user.click(screen.getByRole("button", { name: "Remove Objective O1" }));
    expect(state.draft("s").objectives).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Remove Objective O1" }));
    expect(state.draft("s").objectives).toHaveLength(0);
    expect(ask).toHaveBeenCalledTimes(2);
    ask.mockRestore();
  });

  it("starts the Levels tab at the first objective after objectives are added", () => {
    const state = narrativeState();
    const grid = new ObjectiveGridState(state, "s");
    grid.setView(ObjectiveView.OBJECTIVES);
    grid.addObjective();
    expect(grid.cell.col).toBe(2);
    grid.setView(ObjectiveView.LEVELS);
    expect(grid.cell.col).toBe(0);
    expect(grid.objective?.text).toBe("Count to 20");
  });

  it("names the buttons of a cell, the line that says what they mean, and counts the students marked at every objective", () => {
    expect(cellOptions(["Exploring", "Emerging", "Thriving"]).map((option) => option.text)).toEqual(["Exploring", "Emerging", "Thriving"]);
    expect(cellLegend(["Exploring", "Emerging", "Thriving"])).toBe("1 Exploring · 2 Emerging · 3 Thriving");
    const students = [{ id: "a", full_name: "A" }, { id: "b", full_name: "B" }];
    const draft: SubjectDraft = { focus: "", groups: [], objectives: [{ id: "o1", text: "One", levels: { a: 1, b: 2 } }, { id: "o2", text: "Two", levels: { a: 3 } }, { id: "o3", text: " ", levels: {} }] };
    expect(markedStudents(draft, students)).toEqual({ marked: 1, total: 2 });
  });
});
