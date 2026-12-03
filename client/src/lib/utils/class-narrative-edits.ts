import { NarrativeKind, NarrativePart, NarrativeStatus, PERIOD_PARTS, SUMMARY_PARTS, isPeriodKind } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { CustomEdit, NarrativeSubject } from "#lib/validation/class-narrative.ts";

// The parts of one student that can be changed on their own. A monthly part is about the whole student (the highlights and the parts of the homeroom
// teacher) and names no subject; every text of a Mid Semester or Semester activity names its activity and none is about goals.
export const editPartsOf = (kind: NarrativeKind, subject: Pick<NarrativeSubject, "subject_id"> | undefined): readonly NarrativePart[] => (isPeriodKind(kind) ? (subject ? PERIOD_PARTS : []) : SUMMARY_PARTS);

// Only a Mid Semester or Semester part names a subject.
export const needsSubject = (kind: NarrativeKind, _field: string) => isPeriodKind(kind);

export const subjectIdOf = (subjects: readonly NarrativeSubject[], name: string | null) => (name === null ? null : (subjects.find((subject) => subject.subject_name === name)?.subject_id ?? null));

export type EditForm = { studentId: string; subjectId: string; field: string; text: string; reason: string; kind: NarrativeKind };

export enum EditProblem {
  STUDENT = "student",
  PART = "part",
  SUBJECT = "subject",
  TEXT = "text",
  REASON = "reason",
  TOO_LONG = "too_long",
}

// What is still missing for the part to be saved, or null when nothing is.
export function editProblem(form: EditForm): EditProblem | null {
  if (form.studentId === "") return EditProblem.STUDENT;
  if (form.field === "") return EditProblem.PART;
  if (needsSubject(form.kind, form.field) && form.subjectId === "") return EditProblem.SUBJECT;
  if (form.text.trim() === "") return EditProblem.TEXT;
  if (form.text.trim().length > (form.field === NarrativePart.CLOSING ? LIMITS.REPORT_CLOSING_MAX : LIMITS.REPORT_TEXT_MAX)) return EditProblem.TOO_LONG;
  if (form.reason.trim() === "") return EditProblem.REASON;
  return null;
}

// A part is written for one student while the narrative is a draft or was sent back; not with the editor, and not once approved.
export const isEditableNarrative = (status: NarrativeStatus | null | undefined) => status == null || status === NarrativeStatus.DRAFT || status === NarrativeStatus.REVISION_REQUESTED;

export type StudentEdits = { student: CustomEdit["student"]; parts: CustomEdit[] };

// The parts written for students, one group for each student who has any, by name; the parts of a student in the order they were written.
export function editsByStudent(rows: readonly CustomEdit[]): StudentEdits[] {
  const by = new Map<string, StudentEdits>();
  for (const row of rows) {
    const group = by.get(row.student.id) ?? { student: row.student, parts: [] };
    group.parts.push(row);
    by.set(row.student.id, group);
  }
  return [...by.values()].map((group) => ({ ...group, parts: [...group.parts].sort((a, b) => a.created_at.localeCompare(b.created_at)) })).sort((a, b) => a.student.full_name.localeCompare(b.student.full_name));
}

export const partCountLabel = (count: number) => `${count} ${count === 1 ? "part" : "parts"}`;

// The part already written for this student, subject and part, if any: a second write replaces it.
export function existingEdit(rows: readonly CustomEdit[], subjects: readonly NarrativeSubject[], form: { studentId: string; subjectId: string; field: string }): CustomEdit | null {
  if (form.studentId === "" || form.field === "") return null;
  return rows.find((row) => row.student.id === form.studentId && row.field === form.field && (subjectIdOf(subjects, row.subject_name) ?? "") === form.subjectId) ?? null;
}
