import { ClassNarrativeText, ObjectiveReligionTab, ObjectiveView } from "#lib/constants/class-narrative.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { PageSize } from "#lib/constants/ui.ts";
import { pageOf } from "#lib/utils/table.ts";
import { levelNamesOf } from "#lib/utils/scale-levels.ts";
import { CLEAR_KEYS, afterTyping, levelOfKey, moveCell, type GridCell } from "#lib/utils/class-narrative-grid.ts";
import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import type { Religion } from "#lib/constants/religion.ts";
import { religionTabs, unsetObjectives, withoutReligion } from "#lib/utils/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";

const DEFAULT_LEVELS = ["", "", ""];

// The selection in the grid of one monthly subject, and what the keys do to it: a number puts a level, Delete clears it, the arrows move.
export class ObjectiveGridState {
  cell = $state<GridCell>({ row: 0, col: 0 });
  view = $state<ObjectiveView>(ObjectiveView.LEVELS);
  // The religion shown of a subject written per religion; the first of the class until one is chosen.
  chosenReligion = $state<Religion | ObjectiveReligionTab | null>(null);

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

  get byReligion() {
    return this.narrative.narrative?.subjects.find((row) => row.subject_id === this.subjectId)?.by_religion ?? false;
  }

  // The religions of the class, one tab each; none for a subject not written per religion.
  get religionTabs() {
    return this.byReligion ? religionTabs(this.narrative.students, this.narrative.draft(this.subjectId).objectives) : [];
  }

  // The objectives written before the subject was per religion, which have none yet.
  get unset() {
    return this.byReligion ? unsetObjectives(this.narrative.draft(this.subjectId).objectives) : [];
  }

  // The tab shown: a religion, or Not Set while it has objectives.
  get tab(): Religion | ObjectiveReligionTab | null {
    if (this.chosenReligion === ObjectiveReligionTab.NOT_SET && this.unset.length > 0) return ObjectiveReligionTab.NOT_SET;
    const tabs = this.religionTabs;
    return tabs.find((tab) => tab.religion === this.chosenReligion)?.religion ?? tabs[0]?.religion ?? (this.unset.length > 0 ? ObjectiveReligionTab.NOT_SET : null);
  }

  get religion(): Religion | null {
    const tab = this.tab;
    return tab === ObjectiveReligionTab.NOT_SET ? null : tab;
  }

  get notSet() {
    return this.tab === ObjectiveReligionTab.NOT_SET;
  }

  // An objective is added to a religion, up to the most each has; none to Not Set.
  get canAdd() {
    return !this.notSet && this.objectives.length < LIMITS.REPORT_OBJECTIVES_MAX;
  }

  setObjectiveReligion(objectiveId: string, religion: Religion) {
    this.narrative.setObjectiveReligion(this.subjectId, objectiveId, religion);
  }

  // A tab of the tab row: a religion of the class, or Not Set.
  setTab(value: string) {
    const known = [...this.religionTabs.map((tab) => tab.religion as string), ObjectiveReligionTab.NOT_SET as string];
    if (known.includes(value)) this.setReligion(value as Religion | ObjectiveReligionTab);
  }

  setReligion(religion: Religion | ObjectiveReligionTab) {
    this.chosenReligion = religion;
    this.cell = { row: 0, col: 0 };
  }

  // The students Central gives no religion, whom no objective of a subject written per religion assesses.
  get withoutReligion() {
    return this.byReligion ? withoutReligion(this.narrative.students) : [];
  }

  // The objectives and the students of the religion shown, or all of them.
  get objectives() {
    const all = this.narrative.draft(this.subjectId).objectives;
    if (this.notSet) return unsetObjectives(all);
    const religion = this.religion;
    return religion ? all.filter((row) => row.religion === religion) : all;
  }

  get students() {
    if (this.notSet) return [];
    const religion = this.religion;
    return religion ? this.narrative.students.filter((student) => student.religion === religion) : this.narrative.students;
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
    this.narrative.addObjective(this.subjectId, this.religion ?? undefined);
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
