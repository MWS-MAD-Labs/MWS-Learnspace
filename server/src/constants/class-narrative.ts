import { ReviewStage } from "../generated/prisma/client";
import { Permission } from "../permissions";
// The parts of a report a narrative writes for a group of students: the accomplishments of each subject in a Mid Semester or Semester report, and the highlights
// and the parts of the homeroom teacher in a monthly report.
export enum NarrativePart {
  HIGHLIGHTS = "highlights",
  ACCOMPLISHMENTS = "accomplishments",
  AREAS_OF_GROWTH = "areas_of_growth",
  GOALS_NEXT_MONTH = "goals_next_month",
  CLASSROOM_SUPPORT = "classroom_support",
  PARENTAL_SUPPORT = "parental_support",
  CLOSING = "closing",
}

// The levels of a group: the first, second or third of the scale of the subject.
export const NARRATIVE_LEVELS = [1, 2, 3] as const;

// The level of a student at an objective: one of the three, or 0 when the objective does not assess the student.

// The stages a narrative can go through with the editor, in order, and the permission that holds each. A unit chooses which of them it uses.
export const REVIEW_STAGE_ORDER: readonly ReviewStage[] = [ReviewStage.COORDINATOR, ReviewStage.VICE_PRINCIPAL, ReviewStage.PRINCIPAL];
export const REVIEW_STAGE_PERMISSION: Record<ReviewStage, Permission> = {
  [ReviewStage.COORDINATOR]: Permission.REPORT_MANAGE,
  [ReviewStage.VICE_PRINCIPAL]: Permission.REPORT_REVIEW,
  [ReviewStage.PRINCIPAL]: Permission.REPORT_APPROVE,
};
// A unit with no chain has the coordinator only.
export const DEFAULT_REVIEW_CHAIN: readonly ReviewStage[] = [ReviewStage.COORDINATOR];

export enum ClassNarrativeErrorMessage {
  CHAIN_INVALID = "The review chain must start with the coordinator, use each stage once and keep the order",
  NOT_YOUR_STAGE = "This narrative waits for another reviewer",
  INVALID_SUBJECT_ID = "Invalid subject id",
  INVALID_STUDENT_ID = "Invalid student id",
  LEVEL_REPEATED = "A level is written for twice in a subject",
  REST_REPEATED = "Only one group of a subject can hold the rest of the students",
  REST_HAS_STUDENTS = "The group of the rest names no students",
  GROUP_WITHOUT_STUDENTS = "A group names at least one student, or is the rest",
  STUDENT_REPEATED = "A student is in two groups of a subject",
  CLOSING_TOO_LONG = "The closing is too long",
  INVALID_SEMESTER_ID = "Invalid semester id",
  NARRATIVE_NOT_FOUND = "The narrative has not been started",
  NOT_EDITABLE = "The narrative is with the editor or approved and cannot be changed",
  NOT_WAITING = "The narrative is not waiting for the editor",
  SUBJECT_DONE = "This subject is marked as done: reopen it to change it",
  NOT_COMPLETE = "Every subject must have its narrative written before it is sent",
  NOT_READY = "The subject is not complete yet: the learning focus, the objectives, every student in a group and the words of every group are needed",
  PART_NOT_FOR_SUBJECT = "This part is not written for this subject",
  GROUPS_NOT_FOR_MONTH = "A monthly subject writes the levels of its objectives, not groups of words",
  LEVEL_STUDENT_UNKNOWN = "A level names a student who is not in this class",
  SUMMARY_DONE = "The homeroom summary is marked as done: reopen it to change it",
  NOT_HOMEROOM_WRITER = "Only the homeroom teacher writes the homeroom summary",
  SUMMARY_ONLY_MONTHLY = "Only a monthly narrative has a homeroom summary",
  UNKNOWN_STUDENT = "A student named is not in this class",
  FROM_NARRATIVE = "These words come from the narrative of the class: change them there, or for one student with a reason",
  APPROVED_FROM_NARRATIVE = "Approved from the narrative",
  ALREADY_SENT = "The report was already sent to the guardians",
  NOT_EDITABLE_NOW = "A part cannot be written for one student while the narrative is with the editor or once it is approved",
  EDIT_NOT_FOUND = "This part was not written for the student on its own",
  NOT_PART_WRITER = "Only the writer of this part writes it for a student",
  REASON_REQUIRED = "A reason is required to write a part for one student",
}

// What is still missing from a subject before it can be marked as done.
export enum NarrativeDoneProblem {
  NO_FOCUS = "NO_FOCUS",
  NO_OBJECTIVES = "NO_OBJECTIVES",
  STUDENTS_LEFT_OUT = "STUDENTS_LEFT_OUT",
  TEXT_MISSING = "TEXT_MISSING",
  LEVELS_MISSING = "LEVELS_MISSING",
}
