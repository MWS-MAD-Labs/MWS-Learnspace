import { NarrativeKind, NarrativePart, NarrativeStatus, PERIOD_PARTS, SUMMARY_PARTS, isPeriodKind } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { CustomEdit, NarrativeSubject } from "#lib/validation/class-narrative.ts";
import type { SubjectDraft } from "#lib/utils/class-narrative.ts";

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

export const partCountLabel = (count: number) => `${count} ${count === 1 ? "part" : "parts"}`;

// The part already written for this student, subject and part, if any: a second write replaces it.
export function existingEdit(rows: readonly CustomEdit[], subjects: readonly NarrativeSubject[], form: { studentId: string; subjectId: string; field: string }): CustomEdit | null {
  if (form.studentId === "" || form.field === "") return null;
  return rows.find((row) => row.student.id === form.studentId && row.field === form.field && (subjectIdOf(subjects, row.subject_name) ?? "") === form.subjectId) ?? null;
}

// The text the class gets for a part, as the student reads it before a part of their own: from the level the student is in, else from the rest.
export function classTextOf(draft: SubjectDraft, studentId: string, field: string): string {
  const group = draft.groups.find((row) => !row.is_rest && row.student_ids.includes(studentId)) ?? draft.groups.find((row) => row.is_rest);
  return group ? (group.texts[field as NarrativePart] ?? "") : "";
}

// How many parts each student has of their own, for the hint beside the name in the picker.
export function editCounts(rows: readonly CustomEdit[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.student.id, (counts.get(row.student.id) ?? 0) + 1);
  return counts;
}
