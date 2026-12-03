// The parts of a report a narrative writes for a group of students, as the server names them.
export enum NarrativePart {
  ACCOMPLISHMENTS = "accomplishments",
  AREAS_OF_GROWTH = "areas_of_growth",
  GOALS_NEXT_MONTH = "goals_next_month",
  CLASSROOM_SUPPORT = "classroom_support",
  PARENTAL_SUPPORT = "parental_support",
  CLOSING = "closing",
}

export enum NarrativeStatus {
  DRAFT = "DRAFT",
  EDITOR_REVIEW = "EDITOR_REVIEW",
  REVISION_REQUESTED = "REVISION_REQUESTED",
  APPROVED = "APPROVED",
}

export const NARRATIVE_PART_LABEL: Record<NarrativePart, string> = {
  [NarrativePart.ACCOMPLISHMENTS]: "Accomplishments",
  [NarrativePart.AREAS_OF_GROWTH]: "Areas of Growth",
  [NarrativePart.GOALS_NEXT_MONTH]: "Goals for Next Month",
  [NarrativePart.CLASSROOM_SUPPORT]: "Classroom Support",
  [NarrativePart.PARENTAL_SUPPORT]: "Parental Support",
  [NarrativePart.CLOSING]: "Positive Note",
};

// A subject the homeroom teacher does not hold writes only the accomplishments; the parts of the homeroom teacher come from the subjects the homeroom holds.
export const HOMEROOM_PARTS: readonly NarrativePart[] = [NarrativePart.ACCOMPLISHMENTS, NarrativePart.AREAS_OF_GROWTH, NarrativePart.GOALS_NEXT_MONTH, NarrativePart.CLASSROOM_SUPPORT, NarrativePart.PARENTAL_SUPPORT, NarrativePart.CLOSING];
export const SUBJECT_PARTS: readonly NarrativePart[] = [NarrativePart.ACCOMPLISHMENTS];

export const NARRATIVE_LEVELS = [1, 2, 3] as const;
export const NARRATIVE_LEVEL_NAME: Record<number, string> = { 1: "Level 1 (Exploring or Beginner)", 2: "Level 2 (Emerging or Developing)", 3: "Level 3 (Thriving or Achieved)" };

// Why a subject cannot be saved yet.
export enum NarrativeProblem {
  LEVEL_REPEATED = "LEVEL_REPEATED",
  REST_REPEATED = "REST_REPEATED",
  GROUP_WITHOUT_STUDENTS = "GROUP_WITHOUT_STUDENTS",
  STUDENT_REPEATED = "STUDENT_REPEATED",
  TOO_LONG = "TOO_LONG",
}

export const NARRATIVE_PROBLEM_TEXT: Record<NarrativeProblem, string> = {
  [NarrativeProblem.LEVEL_REPEATED]: "Two groups have the same level",
  [NarrativeProblem.REST_REPEATED]: "Only one group can be The Rest",
  [NarrativeProblem.GROUP_WITHOUT_STUDENTS]: "A group needs at least one student, or is The Rest",
  [NarrativeProblem.STUDENT_REPEATED]: "A student is in two groups",
  [NarrativeProblem.TOO_LONG]: "A text is longer than it can be",
};

export enum ClassNarrativeText {
  TITLE = "Narrative",
  LOADING = "Loading the narrative",
  FAILED = "The narrative could not be loaded",
  MONTH = "Month",
  FOCUS = "Learning Focus",
  ADD_LEVEL = "Add",
  EVERYONE_NOT_NAMED = "Everyone Not Named",
  PICK_STUDENTS = "Choose students",
  PICK_OR_REST = "Choose students, or turn on Everyone Not Named",
  NO_GROUPS = "No group yet. Add a level to write for the students who are at it.",
  FALL_HERE = "students fall into this group",
  REMOVE_GROUP = "Remove Group",
  THE_REST = "The Rest",
  LEVEL = "Level",
  STUDENTS = "Students",
  SAVE = "Save",
  SAVED = "Saved",
  SUBMIT = "Send to Editor",
  SUBMITTED = "Sent to the editor",
  APPROVE = "Approve",
  APPROVED = "Approved",
  REQUEST_REVISION = "Request Revision",
  NO_SUBJECTS = "This report has no subjects yet",
  REVISION_TITLE = "Request Revision",
  COMMENT_LABEL = "Reason",
  CLOSE = "Close",
  CONFIRM_REVISION = "Send Back",
  TRAIL = "Review Trail",
  TRAIL_NONE = "Nothing was decided yet",
  NOT_NAMED = "Students not in a group",
  NOT_NAMED_REST = "Students not named take The Rest",
  LEFT_OUT = "Students left out",
  CONFLICT = "The data changed, it was loaded again",
  APPLIED = "The narrative was put into the reports",
}

export const NARRATIVE_STATUS_LABEL: Record<NarrativeStatus, string> = {
  [NarrativeStatus.DRAFT]: "Draft",
  [NarrativeStatus.EDITOR_REVIEW]: "Editor Review",
  [NarrativeStatus.REVISION_REQUESTED]: "Revision Requested",
  [NarrativeStatus.APPROVED]: "Approved",
};

export enum NarrativeCommand {
  APPROVE = "APPROVE",
  REQUEST_REVISION = "REQUEST_REVISION",
}
