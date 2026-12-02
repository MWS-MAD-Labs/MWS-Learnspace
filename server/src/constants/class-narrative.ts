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
  REASON_REQUIRED = "A reason is required to write a part for one student",
}
