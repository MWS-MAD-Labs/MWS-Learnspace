import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativeObjectiveGrid from "#lib/components/class-narrative/NarrativeObjectiveGrid.svelte";
import { ReportScale } from "#lib/constants/class-report.ts";
import { ObjectiveGridState } from "#lib/stores/class-narrative-grid.svelte.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { cellBars, cellLabel, cellLegend, cellOptions, levelOfKey, markedStudents, moveCell, objectiveCode, placedCount, setStudentLevel, tallyOf } from "#lib/utils/class-narrative-grid.ts";
import type { SubjectDraft } from "#lib/utils/class-narrative.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const ANA = { id: "a", full_name: "Ana Lestari" };
const BUDI = { id: "b", full_name: "Budi Santoso" };
const CITRA = { id: "c", full_name: "Citra Ayu" };
const draft = (): SubjectDraft => ({ focus: "", groups: [], objectives: [{ id: "o1", text: "Count to 20", levels: { a: 3, b: 0 } }, { id: "o2", text: "Name shapes", levels: {} }] });

describe("the grid of a monthly subject", () => {
  it("reads the keys of the levels and moves like a spreadsheet, within the edges", () => {
    expect(["1", "2", "3", "0", "4", "a"].map(levelOfKey)).toEqual([1, 2, 3, 0, null, null]);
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
    expect(cellLabel(3, ReportScale.EXPLORING, "Not Assessed", "No level")).toBe("Thriving");
    expect(cellLabel(1, ReportScale.BEGINNER, "Not Assessed", "No level")).toBe("Beginner");
    expect(cellLabel(0, ReportScale.BEGINNER, "Not Assessed", "No level")).toBe("Not Assessed");
    expect(cellLabel(undefined, ReportScale.BEGINNER, "Not Assessed", "No level")).toBe("No level");
    expect([undefined, 0, 1, 3].map(cellBars)).toEqual([0, 0, 1, 3]);
    expect(tallyOf(draft().objectives[0]!, [ANA, BUDI, CITRA])).toEqual({ levels: [0, 0, 1], notAssessed: 1, missing: 1 });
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

  it("adds an objective and chooses it, fills the students it lacks, and removes it", () => {
    const state = narrativeState();
    const grid = new ObjectiveGridState(state, "s");
    grid.addObjective();
    expect(grid.cell.col).toBe(2);
    grid.setText("Measure with hands");
    grid.fill(1);
    expect(grid.objective).toMatchObject({ text: "Measure with hands", levels: { a: 1, b: 1, c: 1 } });
    grid.removeObjective();
    expect(state.draft("s").objectives).toHaveLength(2);
    expect(grid.cell.col).toBe(1);
  });

  it("is filled from the keyboard in the page: a cell, then a number, then the next one has the focus", async () => {
    const state = narrativeState();
    const grid = new ObjectiveGridState(state, "s");
    render(NarrativeObjectiveGrid, { grid, scale: ReportScale.EXPLORING, disabled: false });
    const user = userEvent.setup();
    screen.getByRole("radiogroup", { name: "Ana Lestari, O2: No level" }).focus();
    await user.keyboard("3");
    expect(screen.getByRole("radiogroup", { name: "Ana Lestari, O2: Thriving" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("radiogroup", { name: "Budi Santoso, O2: No level" }));
    // The full text of each objective is in the list above the grid, where the writer edits it.
    expect(screen.getByRole("textbox", { name: "Objective O1" })).toHaveValue("Count to 20");
  });

  it("puts a level with the buttons of a cell, clears it with the same button, and fills the rest of a column", async () => {
    const state = narrativeState();
    const grid = new ObjectiveGridState(state, "s");
    render(NarrativeObjectiveGrid, { grid, scale: ReportScale.EXPLORING, disabled: false });
    const user = userEvent.setup();
    const cell = () => screen.getAllByRole("radiogroup")[0]!;
    await user.click(within(cell()).getByRole("radio", { name: "Emerging" }));
    expect(grid.levelAt(0, 0)).toBe(2);
    expect(within(cell()).getByRole("radio", { name: "Emerging" })).toHaveAttribute("aria-checked", "true");
    await user.click(within(cell()).getByRole("radio", { name: "Emerging" }));
    expect(grid.levelAt(0, 0)).toBeUndefined();
    await user.click(within(cell()).getByRole("radio", { name: "Not Assessed" }));
    expect(grid.levelAt(0, 0)).toBe(0);
    // Filling keeps who has a level (Budi is not assessed) and puts the rest (Citra) at it.
    grid.fillAt(0, 3);
    expect([grid.levelAt(1, 0), grid.levelAt(2, 0)]).toEqual([0, 3]);
  });

  it("names the buttons of a cell, the line that says what they mean, and counts the students marked at every objective", () => {
    expect(cellOptions(ReportScale.EXPLORING, "Not Assessed").map((option) => option.text)).toEqual(["1", "2", "3", "–"]);
    expect(cellLegend(ReportScale.EXPLORING, "Not Assessed")).toBe("1 Exploring · 2 Emerging · 3 Thriving · – Not Assessed");
    const students = [{ id: "a", full_name: "A" }, { id: "b", full_name: "B" }];
    const draft: SubjectDraft = { focus: "", groups: [], objectives: [{ id: "o1", text: "One", levels: { a: 1, b: 0 } }, { id: "o2", text: "Two", levels: { a: 3 } }, { id: "o3", text: " ", levels: {} }] };
    expect(markedStudents(draft, students)).toEqual({ marked: 1, total: 2 });
  });
});
