import { ClassNarrativeText, ObjectiveView } from "#lib/constants/class-narrative.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { PageSize } from "#lib/constants/ui.ts";
import { pageOf } from "#lib/utils/table.ts";
import { levelNamesOf } from "#lib/utils/scale-levels.ts";
import { CLEAR_KEYS, afterTyping, levelOfKey, moveCell, type GridCell } from "#lib/utils/class-narrative-grid.ts";
import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";

const DEFAULT_LEVELS = ["", "", ""];

// The selection in the grid of one monthly subject, and what the keys do to it: a number puts a level, Delete clears it, the arrows move.
export class ObjectiveGridState {
  cell = $state<GridCell>({ row: 0, col: 0 });
  view = $state<ObjectiveView>(ObjectiveView.LEVELS);

  constructor(
    private readonly narrative: ClassNarrativeState,
    readonly subjectId: string,
  ) {
    // A subject without a written objective opens where they are written.
    if (!this.objectives.some((row) => row.text.trim() !== "")) this.view = ObjectiveView.OBJECTIVES;
  }

  pageSize = $state<PageSize>(PageSize.SMALL);

  // The page of students shown follows the chosen row, so typing down the list turns the page by itself.
  get slice() {
    const size = Number(this.pageSize);
    return pageOf(this.students, Math.floor(this.cell.row / size) + 1, size);
  }

  goTo(page: number) {
    this.cell = { row: Math.max(0, (page - 1) * Number(this.pageSize)), col: this.cell.col };
  }

  setPageSize(size: PageSize) {
    this.pageSize = size;
  }

  setView(view: ObjectiveView) {
    if (view === ObjectiveView.LEVELS && this.view !== ObjectiveView.LEVELS) this.cell = { row: 0, col: 0 };
    this.view = view;
  }

  // The objective one before or after the chosen one; null at either end.
  get previousCol(): number | null {
    return this.cell.col > 0 ? this.cell.col - 1 : null;
  }

  get nextCol(): number | null {
    return this.cell.col < this.objectives.length - 1 ? this.cell.col + 1 : null;
  }

  // The names of the levels of the scale of the subject, lowest first; the three general ones while the subject has no scale.
  get levelNames(): readonly string[] {
    const subject = this.narrative.narrative?.subjects.find((row) => row.subject_id === this.subjectId);
    const names = subject ? levelNamesOf(subject) : [];
    return names.length > 0 ? names : DEFAULT_LEVELS;
  }

  get objectives() {
    return this.narrative.draft(this.subjectId).objectives;
  }

  get students() {
    return this.narrative.studentsFor(this.subjectId);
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
    const level = levelOfKey(key, this.levelNames.length);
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

  async removeAt(col: number) {
    this.cell = { row: this.cell.row, col };
    await this.removeObjective();
  }

  setEveryoneAt(col: number, level: number) {
    const objective = this.objectives[col];
    if (objective) this.narrative.setEveryone(this.subjectId, objective.id, level);
  }

  addObjective() {
    this.narrative.addObjective(this.subjectId);
    this.cell = { row: this.cell.row, col: Math.max(this.objectives.length - 1, 0) };
  }

  async removeObjective() {
    const objective = this.objective;
    if (!objective) return;
    const hasData = objective.text.trim() !== "" || Object.keys(objective.levels).length > 0;
    if (hasData && !(await confirm.ask({ title: ClassNarrativeText.REMOVE_OBJECTIVE_TITLE, message: ClassNarrativeText.REMOVE_OBJECTIVE_MESSAGE, confirmLabel: ClassNarrativeText.REMOVE_OBJECTIVE_CONFIRM }))) return;
    this.narrative.removeObjective(this.subjectId, objective.id);
    this.cell = { row: this.cell.row, col: Math.max(Math.min(this.cell.col, this.objectives.length - 1), 0) };
  }

  setText(text: string) {
    const objective = this.objective;
    if (objective) this.narrative.setObjective(this.subjectId, objective.id, text);
  }
}

// The id of the button in one cell, to move the focus with the selection.
export const cellId = (subjectId: string, row: number, col: number) => `narrative-cell-${subjectId}-${row}-${col}`;
