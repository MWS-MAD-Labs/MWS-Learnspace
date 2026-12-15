import { DEFAULT_SCALE, NarrativeKind, ReportScaleText } from "#lib/constants/class-narrative.ts";
import { ReportScale, ReportSubjectsText } from "#lib/constants/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
import type { ReportScaleSet, SetupGrade } from "#lib/validation/class-report.ts";

export enum SubjectColumn {
  SUBJECT = "subject",
  IN_REPORT = "in_report",
  SCALE = "scale",
  ACTIONS = "actions",
}

// The tick is left out where Central lists the subjects of the grade.
export const subjectColumns = (fromCentral: boolean): readonly TableColumn[] => [
  { key: SubjectColumn.SUBJECT, label: ReportSubjectsText.SUBJECT },
  ...(fromCentral ? [] : [{ key: SubjectColumn.IN_REPORT, label: ReportSubjectsText.IN_REPORT, align: TableAlignment.CENTER, width: "6rem" }]),
  { key: SubjectColumn.SCALE, label: ReportSubjectsText.SCALE },
  { key: SubjectColumn.ACTIONS, label: "", accessibleLabel: ReportSubjectsText.ACTIONS, width: "3rem" },
];

export enum UnitSubjectColumn {
  SUBJECT = "subject",
  GRADES = "grades",
  SCALE = "scale",
}

export const unitSubjectColumns: readonly TableColumn[] = [
  { key: UnitSubjectColumn.SUBJECT, label: ReportSubjectsText.SUBJECT },
  { key: UnitSubjectColumn.GRADES, label: ReportSubjectsText.UNIT_GRADES, align: TableAlignment.CENTER, width: "6rem" },
  { key: UnitSubjectColumn.SCALE, label: ReportSubjectsText.SCALE },
];

// The item of the list that is a whole unit, All Grades, and the unit it stands for.
const UNIT_ITEM = "unit:";
export const unitItem = (unitId: string) => `${UNIT_ITEM}${unitId}`;
export const unitOfItem = (value: string): string | null => (value.startsWith(UNIT_ITEM) ? value.slice(UNIT_ITEM.length) : null);

type GradeRow = Pick<SetupGrade, "id" | "name" | "unit" | "subjects">;

// A subject of a unit: the grades that have it, and its scale when every one of them has the same, else null.
export type UnitSubjectRow = { id: string; name: string; grades: string[]; scale: ReportScale | null };

export function unitRows(grades: readonly GradeRow[], unitId: string): UnitSubjectRow[] {
  const rows = new Map<string, { name: string; grades: string[]; scales: Set<ReportScale> }>();
  for (const grade of grades.filter((row) => row.unit?.id === unitId)) {
    for (const subject of grade.subjects) {
      const row = rows.get(subject.id) ?? { name: subject.name, grades: [], scales: new Set<ReportScale>() };
      row.grades.push(grade.name);
      row.scales.add(subject.scale);
      rows.set(subject.id, row);
    }
  }
  return [...rows].map(([id, row]) => ({ id, name: row.name, grades: row.grades, scale: row.scales.size === 1 ? [...row.scales][0]! : null })).sort((a, b) => a.name.localeCompare(b.name));
}

// The subjects whose scale is changed for the whole unit, to be sent.
export const changedScales = (rows: readonly UnitSubjectRow[], chosen: Readonly<Record<string, ReportScale | null>>) =>
  rows.filter((row) => chosen[row.id] && chosen[row.id] !== row.scale).map((row) => ({ subject_id: row.id, scale: chosen[row.id]! }));

// The grades by unit, in the order they come, each with how many subjects are in its report; a unit starts with All Grades, which sets the scales of
// every grade of it at once.
export function gradeGroups(grades: readonly GradeRow[]) {
  const groups: { label?: string; unitId?: string; items: { value: string; label: string; count: number }[] }[] = [];
  for (const grade of grades) {
    const label = grade.unit?.name;
    let group = groups.find((row) => row.label === label);
    if (!group) {
      groups.push((group = { label, unitId: grade.unit?.id, items: [] }));
      if (grade.unit) group.items.push({ value: unitItem(grade.unit.id), label: ReportSubjectsText.ALL_GRADES, count: 0 });
    }
    group.items.push({ value: grade.id, label: grade.name, count: grade.subjects.length });
  }
  for (const group of groups) if (group.unitId) group.items[0]!.count = unitRows(grades, group.unitId).length;
  return groups.map(({ label, items }) => ({ label, items }));
}

// The names of the levels of a unit for a kind of report: the saved ones, else the default three.
export const savedScale = (scales: readonly ReportScaleSet[], kind: NarrativeKind): string[] => [...(scales.find((row) => row.kind === kind)?.levels ?? DEFAULT_SCALE)];

// What is wrong with the name of one level: empty, or the same as another (case ignored).
export function scaleNameError(levels: readonly string[], index: number): string | undefined {
  const name = levels[index]?.trim().toLowerCase() ?? "";
  if (name === "") return ReportScaleText.EMPTY_NAME;
  return levels.some((other, at) => at !== index && other.trim().toLowerCase() === name) ? ReportScaleText.REPEATED : undefined;
}

// Three or four levels, each named and each its own: what the server takes.
export const scaleValid = (levels: readonly string[]) =>
  levels.length >= LIMITS.SCALE_LEVELS_MIN && levels.length <= LIMITS.SCALE_LEVELS_MAX && levels.every((_, index) => scaleNameError(levels, index) === undefined);
