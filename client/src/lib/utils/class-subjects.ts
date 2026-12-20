import { PILLAR_LABEL, ReportSubjectSource } from "#lib/constants/class-report.ts";
import { ClassSubjectsText } from "#lib/constants/copy.ts";
import { SortDirection, type TableColumn } from "#lib/constants/ui.ts";
import type { SortState } from "#lib/utils/table.ts";
import type { ClassSubject } from "#lib/validation/roster.ts";

export enum SubjectColumn {
  SUBJECT = "subject",
  PILLAR = "pillar",
  GRADES = "grades",
  TYPE = "type",
  TEACHERS = "teachers",
}

export const SUBJECT_COLUMNS: readonly TableColumn[] = [
  { key: SubjectColumn.SUBJECT, label: ClassSubjectsText.COLUMN_SUBJECT, sortable: true },
  { key: SubjectColumn.PILLAR, label: ClassSubjectsText.COLUMN_PILLAR, sortable: true },
  { key: SubjectColumn.GRADES, label: ClassSubjectsText.COLUMN_GRADES, sortable: true },
  { key: SubjectColumn.TYPE, label: ClassSubjectsText.COLUMN_TYPE, sortable: true },
  { key: SubjectColumn.TEACHERS, label: ClassSubjectsText.COLUMN_TEACHERS },
];

export const SUBJECT_INITIAL_SORT: SortState = { key: SubjectColumn.SUBJECT, direction: SortDirection.ASC };

export const pillarText = (subject: ClassSubject): string => (subject.subject.pillar === null ? ClassSubjectsText.NOT_PLACED : PILLAR_LABEL[subject.subject.pillar]);

// Taught by its subject teachers, held by the homeroom teachers (such as PBL), or written by Homeroom because the class has no teacher for it.
export const typeText = (subject: ClassSubject): ClassSubjectsText =>
  subject.source === ReportSubjectSource.SUBJECT_TEACHER ? ClassSubjectsText.TYPE_SUBJECT_TEACHER : subject.homeroom_held ? ClassSubjectsText.TYPE_HOMEROOM_HELD : ClassSubjectsText.TYPE_HOMEROOM;

export function subjectSortValue(subject: ClassSubject, key: string): string {
  switch (key) {
    case SubjectColumn.PILLAR:
      return pillarText(subject);
    case SubjectColumn.GRADES:
      return subject.grades.map((grade) => grade.name).join(" ");
    case SubjectColumn.TYPE:
      return typeText(subject);
    default:
      return subject.subject.name;
  }
}

export const subjectSearchTexts = (subject: ClassSubject): string[] => [subject.subject.name, pillarText(subject), typeText(subject), ...subject.grades.map((grade) => grade.name), ...subject.writers.map((writer) => writer.name)];
