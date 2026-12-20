import { levelName, withoutLevel, type ObjectiveRow, type StudentRow, type SubjectDraft } from "#lib/utils/class-narrative.ts";

// The grid of a monthly subject: a row for each student, a column for each objective, the level of the student in each cell.
export type GridCell = { row: number; col: number };

// The key that puts a level in a cell: 1 up to the number of levels of the scale. A cell without a level is not filled yet.
export const levelOfKey = (key: string, count: number): number | null => (/^[1-9]$/.test(key) && Number(key) <= count ? Number(key) : null);
export const CLEAR_KEYS: readonly string[] = ["Backspace", "Delete"];

export const objectiveCode = (index: number) => `O${index + 1}`;

// Where the selection goes for a key; Enter goes down like a spreadsheet. Null when the key does not move it.
export function moveCell(cell: GridCell, key: string, rows: number, cols: number): GridCell | null {
  const clamp = (value: number, size: number) => Math.min(Math.max(value, 0), size - 1);
  switch (key) {
    case "ArrowUp":
      return { row: clamp(cell.row - 1, rows), col: cell.col };
    case "ArrowDown":
    case "Enter":
      return { row: clamp(cell.row + 1, rows), col: cell.col };
    case "ArrowLeft":
      return { row: cell.row, col: clamp(cell.col - 1, cols) };
    case "ArrowRight":
      return { row: cell.row, col: clamp(cell.col + 1, cols) };
    default:
      return null;
  }
}

// After a level is typed the selection moves to the next student, and stays at the last one.
export const afterTyping = (cell: GridCell, rows: number): GridCell => ({ row: Math.min(cell.row + 1, rows - 1), col: cell.col });

// One student at one objective set to a level, or cleared with null.
export function setStudentLevel(draft: SubjectDraft, objectiveId: string, studentId: string, level: number | null): SubjectDraft {
  return {
    ...draft,
    objectives: draft.objectives.map((row) => {
      if (row.id !== objectiveId) return row;
      const levels = { ...row.levels };
      if (level === null) delete levels[studentId];
      else levels[studentId] = level;
      return { ...row, levels };
    }),
  };
}

// The words of a cell: the name of the level on the scale of the subject, or nothing yet.
export const cellLabel = (level: number | undefined, names: readonly string[], empty: string) => (level === undefined ? empty : levelName(names, level));

// How many students are at each level of an objective, and how many have none, for the foot of its column.
export function tallyOf(row: ObjectiveRow, students: readonly StudentRow[], count: number) {
  const at = (level: number) => students.filter((student) => row.levels[student.id] === level).length;
  return { levels: Array.from({ length: count }, (_, index) => at(index + 1)), missing: withoutLevel(row, students).length };
}

// How many cells have a level, over the objectives that are written.
export function placedCount(draft: SubjectDraft, students: readonly StudentRow[]) {
  const written = draft.objectives.filter((row) => row.text.trim() !== "");
  const total = written.length * students.length;
  return { placed: total - written.reduce((sum, row) => sum + withoutLevel(row, students).length, 0), total };
}

// The buttons of a cell, in the order the keys name them. The visible label is the scale name;
// the numeric level remains in the data for keyboard input and persistence.
export const cellOptions = (names: readonly string[]) => names.map((_, index) => ({ level: index + 1, text: levelName(names, index + 1), word: levelName(names, index + 1) }));

// The line above the grid that says what each button means.
export const cellLegend = (names: readonly string[]) => cellOptions(names).map((option) => `${option.level} ${option.word}`).join(" · ");

// How many students have a level at every written objective.
export function markedStudents(draft: SubjectDraft, students: readonly StudentRow[]) {
  const written = draft.objectives.filter((row) => row.text.trim() !== "");
  const marked = written.length === 0 ? 0 : students.filter((student) => written.every((row) => row.levels[student.id] !== undefined)).length;
  return { marked, total: students.length };
}

// How many students have a level at one objective.
export const objectiveMarked = (row: ObjectiveRow, students: readonly StudentRow[]) => ({ marked: students.length - withoutLevel(row, students).length, total: students.length });

// The written objectives where every student has a level, and how many are written.
export function completeObjectives(draft: SubjectDraft, students: readonly StudentRow[]) {
  const written = draft.objectives.filter((row) => row.text.trim() !== "");
  return { complete: written.filter((row) => withoutLevel(row, students).length === 0).length, total: written.length };
}
