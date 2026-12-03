import { HOMEROOM_PARTS, NarrativeKind, NarrativePart, PERIOD_PARTS, isPeriodKind } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

// The parts of one student that can be changed on their own. A monthly highlight (accomplishments) names its subject and the other parts, of the homeroom
// teacher, do not; every text of a Mid Semester or Semester activity names its activity and none is about goals.
export const editPartsOf = (kind: NarrativeKind, subject: Pick<NarrativeSubject, "homeroom_held"> | undefined): readonly NarrativePart[] =>
  isPeriodKind(kind) ? (subject ? PERIOD_PARTS : []) : [...(subject ? [NarrativePart.ACCOMPLISHMENTS] : []), ...HOMEROOM_PARTS.filter((part) => part !== NarrativePart.ACCOMPLISHMENTS)];

// A part that is not about a subject is sent without one, in the monthly report.
export const needsSubject = (kind: NarrativeKind, field: string) => isPeriodKind(kind) || field === NarrativePart.ACCOMPLISHMENTS;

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
