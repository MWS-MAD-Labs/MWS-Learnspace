import { ReportSubjectsText } from "#lib/constants/class-report.ts";
import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
import type { SetupGrade } from "#lib/validation/class-report.ts";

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
