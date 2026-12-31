import { LIMITS } from "./limits";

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

// The level of a student at an objective of a monthly subject: one of the scale of the subject, which has three to six (`SCALE_LEVELS_MAX`).
export const OBJECTIVE_LEVELS = Array.from({ length: LIMITS.SCALE_LEVELS_MAX }, (_, index) => index + 1);

// The levels of the narrative when the unit has not named its own for the kind of report.
export const DEFAULT_SCALE = ["Exploring", "Emerging", "Thriving"] as const;

// The level of a student at an objective: one of the three, or 0 when the objective does not assess the student.

// Where a point of a revision request stands: open until the writer answers it, by fixing it or by asking what it means.
export enum NarrativeRevisionStatus {
  OPEN = "OPEN",
  RESOLVED = "RESOLVED",
  UNCLEAR = "UNCLEAR",
  // The editor answered an unclear point with a new point in the next revision.
  REPLIED = "REPLIED",
  // The editor kept the words as they are and closed an unclear point.
  CLOSED = "CLOSED",
}

export enum ClassNarrativeErrorMessage {
  LEVEL_NOT_IN_SCALE = "This level is not in the scale of the unit",
  OBJECTIVE_LEVEL_NOT_IN_SCALE = "This level is not in the scale of the subject",
  // Followed by the class and how many other narratives, then MOVE_STUDENTS.
  SCALE_LEVEL_IN_USE = "A level taken away is still used in the narrative of",
  SCALE_LEVEL_IN_USE_MORE = "and",
  SCALE_LEVEL_IN_USE_OTHERS = "more",
  MOVE_STUDENTS = "Move its students to another level first.",
  // Followed by the class and how many other narratives, then MOVE_OBJECTIVES.
  SUBJECT_LEVEL_IN_USE = "A level taken away is still given at an objective in the narrative of",
  MOVE_OBJECTIVES = "Give those students another level first.",
  EVENTS_ONLY_PERIOD = "Only a Mid Semester or Semester narrative has events",
  NOT_EVENT_WRITER = "Only the homeroom teacher writes the events",
  EVENT_NOT_FOUND = "Event not found",
  EVENTS_FULL = "This narrative has as many events as it can",
  EVENT_DONE = "Reopen the event before changing it",
  INVALID_EVENT_ID = "Invalid event id",
  SCALE_NAMES_REPEATED = "Each level needs its own name",
  PHASE_EMPTY = "A review phase needs at least one reviewer",
  PHASES_REQUIRED = "Add at least one review phase",
  INVALID_EFFECTIVE_FROM = "Effective From must be a month (YYYY-MM)",
  EFFECTIVE_FROM_IEP = "IEP review phases have no Effective From",
  EFFECTIVE_FROM_TOO_FAR = "Effective From can be at most 12 months ahead",
  EFFECTIVE_FROM_NOT_SEMESTER = "Mid Semester and Semester phases start at the start of a semester",
  VERSION_NOT_FOUND = "No review phases start from that period",
  REVIEWER_REPEATED = "A reviewer can be in only one phase, once",
  REVIEWER_INVALID = "A reviewer must be a user who can read reports in this unit",
  NO_REVIEW_PHASES = "No review phases are set for this report type in this unit yet. Ask whoever manages reports to set them in Report Setup",
  NO_REVIEWER_LEFT = "Every reviewer of this phase teaches this class, so nobody can approve it. Ask whoever manages reports to add another reviewer in Report Setup",
  NO_SIGN_OFF = "Nobody is set to sign off this report type yet. Ask whoever manages reports to set the Principal Sign-off in Report Setup",
  SIGN_OFF_REQUIRED = "Set at least one review phase, and the Principal Sign-off as the last phase",
  ONE_PHASE = "The IEP Weekly has one phase, with its reviewers",
  REVIEWER_ROLE = "A reviewer of this phase does not have the permission it needs: report.manage or report.review to review, report.approve to sign off",
  REVIEWER_ROLE_IEP = "A reviewer of this phase does not have the permission it needs: iep.manage to review, iep.approve to sign off",
  NOT_YOUR_PHASE = "This narrative waits for the reviewers of another phase",
  ALREADY_APPROVED = "You already approved this phase",
  INVALID_REVIEWER_ID = "Invalid reviewer id",
  INVALID_SUBJECT_ID = "Invalid subject id",
  INVALID_STUDENT_ID = "Invalid student id",
  LEVEL_REPEATED = "A level is written for twice in a subject",
  SUMMARY_LEVELS_REQUIRED = "The homeroom summary needs levels 1, 2 and 3",
  REST_REPEATED = "Only one group of a subject can hold the rest of the students",
  REST_HAS_STUDENTS = "The group of the rest names no students",
  GROUP_WITHOUT_STUDENTS = "A group names at least one student, or is the rest",
  STUDENT_REPEATED = "A student is in two groups of a subject",
  CLOSING_TOO_LONG = "The closing is too long",
  INVALID_SEMESTER_ID = "Invalid semester id",
  NARRATIVE_NOT_FOUND = "The narrative has not been started",
  NOT_STARTED = "This narrative cannot be marked as done before its month or semester starts",
  NOT_EDITABLE = "The narrative is with the editor or approved and cannot be changed",
  NOT_WAITING = "The narrative is not waiting for the editor",
  NOT_APPROVED = "Only an approved narrative goes back to draft",
  PHOTO_STUDENT_REQUIRED = "A point about a photo names a student of the class",
  RETURN_REASON_REQUIRED = "A reason is required to send the narrative back to draft",
  SUBJECT_DONE = "This subject is marked as done: reopen it to change it",
  NOT_COMPLETE = "Every subject must have its narrative written before it is sent",
  NOT_READY = "The subject is not complete yet: the learning focus, the objectives, every student in a group and the words of every group are needed",
  LEARNING_OBJECTIVE_REQUIRED = "Add at least one Learning Objective owned by a Homeroom or Supporting Homeroom teacher",
  LEARNING_OBJECTIVE_TITLE_REQUIRED = "A Learning Objective title is required",
  LEARNING_OBJECTIVE_TITLE_LOCKED = "A subject Learning Objective title cannot be changed",
  LEARNING_OBJECTIVE_DUPLICATE = "This subject already has a Learning Objective in the narrative",
  LEARNING_OBJECTIVE_SOURCE_REQUIRED = "Choose a subject or use Custom mode",
  LEARNING_OBJECTIVE_LIMIT = "This narrative has as many Learning Objectives as it can",
  LEARNING_OBJECTIVE_NOT_APPLICABLE_RELIGION = "Religion Learning Objectives must be completed for each religion tab",
  LEARNING_OBJECTIVE_NOT_SAVED = "Save the Learning Objective before deleting it",
  PART_NOT_FOR_SUBJECT = "This part is not written for this subject",
  GROUPS_NOT_FOR_MONTH = "A monthly subject writes the levels of its objectives, not groups of words",
  LEVEL_STUDENT_UNKNOWN = "A level names a student who is not in this class",
  SUMMARY_DONE = "The homeroom summary is marked as done: reopen it to change it",
  REVISION_PENDING = "Resolve all requested revisions before marking this section as done",
  QUESTION_REQUIRED = "Say what is unclear so the editor can answer",
  UNCLEAR_PENDING = "Reply to or close every unclear point first",
  NOT_UNCLEAR = "This point is not waiting for an answer",
  REVIEW_STARTED = "A reviewer already approved this narrative: ask the editor for a revision to change it",
  NOT_HOMEROOM_WRITER = "Only the homeroom teacher writes the homeroom summary",
  NOT_HOMEROOM_PHOTOS = "Only the homeroom teacher confirms the photos",
  WRITER_CANNOT_REVIEW = "You teach this class, so another reviewer decides on its narrative",
  SUMMARY_ONLY_MONTHLY = "Only a monthly narrative has a homeroom summary",
  UNKNOWN_STUDENT = "A student named is not in this class",
  FROM_NARRATIVE = "These words come from the narrative of the class: change them there, or for one student with a reason",
  APPROVED_FROM_NARRATIVE = "Approved from the narrative",
  ALREADY_SENT = "The report was already sent to the guardians",
  NOT_EDITABLE_NOW = "A part cannot be written for one student while the narrative is with the editor or once it is approved",
  EDIT_NOT_FOUND = "This part was not written for the student on its own",
  NOT_PART_WRITER = "Only the writer of this part writes it for a student",
  REASON_REQUIRED = "A reason is required to write a part for one student",
  UNKNOWN_TOKEN = "A text has a word between braces that is not on the Insert Word list",
  TOKENS_MISSING = "Some students have nothing for a word of the text: complete their details in Central, or send the part back for revision",
  RELIGION_MISSING = "Some students have nothing written for their religion: send Religion back for revision",
  PHOTOS_MISSING = "Every student needs at least one highlight photo before the narrative is sent to review",
  PERIOD_PHOTOS_MISSING = "Every student needs a formal photo, a signature photo and a photo in every event of Excellence before the narrative is sent to review",
}

// What is still missing from a subject before it can be marked as done.
// The name of the homeroom summary where a part of the narrative is named.
export const SUMMARY_SECTION = "Homeroom Summary";

export enum HomeroomSummarySection {
  FOCUS = "focus",
  LEVELS = "levels",
}

export enum NarrativeRequiredSection {
  SUMMARY_FOCUS_KEY = "summary",
  SUMMARY_LEVELS_KEY = "summary-levels",
  SUMMARY_FOCUS = "Learning Focus",
  SUMMARY_LEVELS = "Levels",
  PHOTOS_KEY = "photos",
  PHOTOS = "Photos",
  MONTHLY_PHOTOS = "Highlight Of The Month",
}

export enum NarrativeDoneProblem {
  NO_FOCUS = "NO_FOCUS",
  NO_OBJECTIVES = "NO_OBJECTIVES",
  STUDENTS_LEFT_OUT = "STUDENTS_LEFT_OUT",
  TEXT_MISSING = "TEXT_MISSING",
  LEVELS_MISSING = "LEVELS_MISSING",
  SUMMARY_LEVELS_MISSING = "SUMMARY_LEVELS_MISSING",
  // A group is at a level the scale of the unit no longer has.
  LEVEL_NOT_IN_SCALE = "LEVEL_NOT_IN_SCALE",
  // An event has no words yet.
  EVENT_TEXT_MISSING = "EVENT_TEXT_MISSING",
  // A text has a word between braces that nothing fills.
  UNKNOWN_TOKEN = "UNKNOWN_TOKEN",
}
