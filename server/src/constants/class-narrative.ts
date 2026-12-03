// The parts of a report a narrative writes for a group of students; the subject sets them down as accomplishments in the monthly highlight.
export enum NarrativePart {
  ACCOMPLISHMENTS = "accomplishments",
  AREAS_OF_GROWTH = "areas_of_growth",
  GOALS_NEXT_MONTH = "goals_next_month",
  CLASSROOM_SUPPORT = "classroom_support",
  PARENTAL_SUPPORT = "parental_support",
  CLOSING = "closing",
}

// The levels of a group: the first, second or third of the scale of the subject.
export const NARRATIVE_LEVELS = [1, 2, 3] as const;

export enum ClassNarrativeErrorMessage {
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
  PART_NOT_FOR_SUBJECT = "Only the accomplishments are written for a subject the homeroom teacher does not hold",
  UNKNOWN_STUDENT = "A student named is not in this class",
  FROM_NARRATIVE = "These words come from the narrative of the class: change them there, or for one student with a reason",
  NOT_APPROVED = "The narrative of the class is not approved yet: the levels wait for it",
  APPROVED_FROM_NARRATIVE = "Approved from the narrative",
  ALREADY_SENT = "The report was already sent to the guardians",
  NOT_APPROVED_YET = "The narrative must be approved before a part is written for one student",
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
}
