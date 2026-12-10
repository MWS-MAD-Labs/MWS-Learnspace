import { CLEAR_KEYS, afterTyping, levelOfKey, moveCell, type GridCell } from "#lib/utils/class-narrative-grid.ts";
import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";

// The selection in the grid of one monthly subject, and what the keys do to it: a number puts a level, Delete clears it, the arrows move.
export class ObjectiveGridState {
  cell = $state<GridCell>({ row: 0, col: 0 });

  constructor(
    private readonly narrative: ClassNarrativeState,
    readonly subjectId: string,
  ) {}

  get objectives() {
    return this.narrative.draft(this.subjectId).objectives;
  }

  get students() {
    return this.narrative.students;
  }

  // The column chosen, which the panel beside the grid edits; null when there is none.
  get objective() {
    return this.objectives[this.cell.col] ?? null;
  }

  get student() {
    return this.students[this.cell.row] ?? null;
  }

  levelAt(row: number, col: number): number | undefined {
    const student = this.students[row];
    return student ? this.objectives[col]?.levels[student.id] : undefined;
  }

  isSelected = (row: number, col: number) => this.cell.row === row && this.cell.col === col;

  select(cell: GridCell) {
    this.cell = cell;
  }

  selectObjective(col: number) {
    this.cell = { row: this.cell.row, col };
  }

  // The level of the chosen cell; null clears it.
  setLevel(level: number | null) {
    const objective = this.objective;
    const student = this.student;
    if (!objective || !student) return;
    this.narrative.setStudentLevel(this.subjectId, objective.id, student.id, level);
  }

  // What a key does in the grid; true when it was used, so the page does not scroll or type with it.
  key(key: string, disabled: boolean): boolean {
    const rows = this.students.length;
    const cols = this.objectives.length;
    if (rows === 0 || cols === 0) return false;
    const moved = moveCell(this.cell, key, rows, cols);
    if (moved) {
      this.cell = moved;
      return true;
    }
    if (disabled) return false;
    const level = levelOfKey(key);
    if (level !== null) {
      this.setLevel(level);
      this.cell = afterTyping(this.cell, rows);
      return true;
    }
    if (CLEAR_KEYS.includes(key)) {
      this.setLevel(null);
      return true;
    }
    return false;
  }

  // A button of a cell: puts its level, or clears the cell when the level is already there.
  pick(row: number, col: number, level: number) {
    this.cell = { row, col };
    this.setLevel(this.levelAt(row, col) === level ? null : level);
  }

  setTextAt(col: number, text: string) {
    const objective = this.objectives[col];
    if (objective) this.narrative.setObjective(this.subjectId, objective.id, text);
  }

  removeAt(col: number) {
    this.cell = { row: this.cell.row, col };
    this.removeObjective();
  }

  fillAt(col: number, level: number) {
    const objective = this.objectives[col];
    if (objective) this.narrative.fillObjective(this.subjectId, objective.id, level);
  }

  addObjective() {
    this.narrative.addObjective(this.subjectId);
    this.cell = { row: this.cell.row, col: Math.max(this.objectives.length - 1, 0) };
  }

  removeObjective() {
    const objective = this.objective;
    if (!objective) return;
    this.narrative.removeObjective(this.subjectId, objective.id);
    this.cell = { row: this.cell.row, col: Math.max(Math.min(this.cell.col, this.objectives.length - 1), 0) };
  }

  setText(text: string) {
    const objective = this.objective;
    if (objective) this.narrative.setObjective(this.subjectId, objective.id, text);
  }

  fill(level: number) {
    const objective = this.objective;
    if (objective) this.narrative.fillObjective(this.subjectId, objective.id, level);
  }
}

// The id of the button in one cell, to move the focus with the selection.
export const cellId = (subjectId: string, row: number, col: number) => `narrative-cell-${subjectId}-${row}-${col}`;
