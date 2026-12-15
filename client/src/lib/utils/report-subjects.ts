import { DEFAULT_SCALE, NarrativeKind, ReportScaleText } from "#lib/constants/class-narrative.ts";
import { ReportSubjectsText } from "#lib/constants/class-report.ts";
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

// The grades by unit, in the order they come, each with how many subjects are in its report.
export function gradeGroups(grades: readonly Pick<SetupGrade, "id" | "name" | "unit" | "subjects">[]) {
  const groups: { label?: string; items: { value: string; label: string; count: number }[] }[] = [];
  for (const grade of grades) {
    const label = grade.unit?.name;
    let group = groups.find((row) => row.label === label);
    if (!group) groups.push((group = { label, items: [] }));
    group.items.push({ value: grade.id, label: grade.name, count: grade.subjects.length });
  }
  return groups;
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
