import { NARRATIVE_LEVELS } from "#lib/constants/class-narrative.ts";
import type { ReportScale } from "#lib/constants/class-report.ts";
import { levelName, withoutLevel, type ObjectiveRow, type StudentRow, type SubjectDraft } from "#lib/utils/class-narrative.ts";

// The grid of a monthly subject: a row for each student, a column for each objective, the level of the student in each cell.
export type GridCell = { row: number; col: number };

// What a cell may hold: the three levels of the scale. A cell without a level is not filled yet.
export const CELL_LEVELS = NARRATIVE_LEVELS;

// The key that puts a level in a cell: 1, 2 and 3.
export const levelOfKey = (key: string): number | null => (CELL_LEVELS.map(String).includes(key) ? Number(key) : null);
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
export const cellLabel = (level: number | undefined, scale: ReportScale | null, empty: string) => (level === undefined ? empty : levelName(scale, level));

// How many bars of three a cell fills: its level, none when empty.
export const cellBars = (level: number | undefined) => level ?? 0;

// How many students are at each level of an objective, and how many have none, for the foot of its column.
export function tallyOf(row: ObjectiveRow, students: readonly StudentRow[]) {
  const at = (level: number) => students.filter((student) => row.levels[student.id] === level).length;
  return { levels: NARRATIVE_LEVELS.map(at), missing: withoutLevel(row, students).length };
}

// How many cells have a level, over the objectives that are written.
export function placedCount(draft: SubjectDraft, students: readonly StudentRow[]) {
  const written = draft.objectives.filter((row) => row.text.trim() !== "");
  const total = written.length * students.length;
  return { placed: total - written.reduce((sum, row) => sum + withoutLevel(row, students).length, 0), total };
}

// The buttons of a cell, in the order the keys name them.
export const cellOptions = (scale: ReportScale | null) => CELL_LEVELS.map((level) => ({ level, text: String(level), word: levelName(scale, level) }));

// The line above the grid that says what each button means.
export const cellLegend = (scale: ReportScale | null) => cellOptions(scale).map((option) => `${option.text} ${option.word}`).join(" · ");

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
