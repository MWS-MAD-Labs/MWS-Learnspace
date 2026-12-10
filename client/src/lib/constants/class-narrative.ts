// The parts of a report a narrative writes for a group of students, as the server names them.
export enum NarrativePart {
  HIGHLIGHTS = "highlights",
  ACCOMPLISHMENTS = "accomplishments",
  AREAS_OF_GROWTH = "areas_of_growth",
  GOALS_NEXT_MONTH = "goals_next_month",
  CLASSROOM_SUPPORT = "classroom_support",
  PARENTAL_SUPPORT = "parental_support",
  CLOSING = "closing",
}

// The three reports a narrative is for: each has its own, and they may differ.
export enum NarrativeKind {
  MONTHLY = "MONTHLY",
  MID_SEMESTER = "MID_SEMESTER",
  SEMESTER = "SEMESTER",
}

export const NARRATIVE_KIND_LABEL: Record<NarrativeKind, string> = { [NarrativeKind.MONTHLY]: "Monthly", [NarrativeKind.MID_SEMESTER]: "Mid Semester", [NarrativeKind.SEMESTER]: "Semester" };
export const isPeriodKind = (kind: NarrativeKind) => kind !== NarrativeKind.MONTHLY;

export enum NarrativeStatus {
  DRAFT = "DRAFT",
  EDITOR_REVIEW = "EDITOR_REVIEW",
  REVISION_REQUESTED = "REVISION_REQUESTED",
  APPROVED = "APPROVED",
}

export const NARRATIVE_PART_LABEL: Record<NarrativePart, string> = {
  [NarrativePart.HIGHLIGHTS]: "Highlights",
  [NarrativePart.ACCOMPLISHMENTS]: "Accomplishments",
  [NarrativePart.AREAS_OF_GROWTH]: "Areas of Growth",
  [NarrativePart.GOALS_NEXT_MONTH]: "Goals for Next Month",
  [NarrativePart.CLASSROOM_SUPPORT]: "Classroom Support",
  [NarrativePart.PARENTAL_SUPPORT]: "Parental Support",
  [NarrativePart.CLOSING]: "Positive Note",
};

// The homeroom summary of a monthly narrative: the highlights across the subjects and the parts of the homeroom teacher, one text for each student.
// A monthly subject writes no words, only its focus, its objectives and the level of each student at each.
export const SUMMARY_PARTS: readonly NarrativePart[] = [NarrativePart.HIGHLIGHTS, NarrativePart.AREAS_OF_GROWTH, NarrativePart.GOALS_NEXT_MONTH, NarrativePart.CLASSROOM_SUPPORT, NarrativePart.PARENTAL_SUPPORT, NarrativePart.CLOSING];
// The key the drafts keep the homeroom summary under, next to the subjects.
export const SUMMARY_KEY = "summary";

// A Mid Semester or Semester activity has the five texts of the report, with no goals for next month.
export const PERIOD_PARTS: readonly NarrativePart[] = [NarrativePart.ACCOMPLISHMENTS, NarrativePart.AREAS_OF_GROWTH, NarrativePart.CLASSROOM_SUPPORT, NarrativePart.PARENTAL_SUPPORT, NarrativePart.CLOSING];

export const NARRATIVE_LEVELS = [1, 2, 3] as const;

// The two sub tabs of a monthly subject: writing the objectives, then the level of each student at one objective at a time.
export enum ObjectiveView {
  OBJECTIVES = "objectives",
  LEVELS = "levels",
}
// What the level stands for, to read after "Level n".
export const NARRATIVE_LEVEL_HINT: Record<number, string> = { 1: "Exploring or Beginner", 2: "Emerging or Developing", 3: "Thriving or Achieved" };
export const NARRATIVE_LEVEL_NAME: Record<number, string> = { 1: "Level 1 (Exploring or Beginner)", 2: "Level 2 (Emerging or Developing)", 3: "Level 3 (Thriving or Achieved)" };

// Why a subject cannot be saved yet.
export enum NarrativeProblem {
  LEVEL_REPEATED = "LEVEL_REPEATED",
  REST_REPEATED = "REST_REPEATED",
  GROUP_WITHOUT_STUDENTS = "GROUP_WITHOUT_STUDENTS",
  STUDENT_REPEATED = "STUDENT_REPEATED",
  TOO_LONG = "TOO_LONG",
}

// What a subject still needs before it can be marked as done; the same rules the server holds.
export enum NarrativeDoneProblem {
  NO_FOCUS = "NO_FOCUS",
  NO_OBJECTIVES = "NO_OBJECTIVES",
  STUDENTS_LEFT_OUT = "STUDENTS_LEFT_OUT",
  TEXT_MISSING = "TEXT_MISSING",
  LEVELS_MISSING = "LEVELS_MISSING",
}

export const NARRATIVE_DONE_TEXT: Record<NarrativeDoneProblem, string> = {
  [NarrativeDoneProblem.NO_FOCUS]: "Write the Learning Focus",
  [NarrativeDoneProblem.NO_OBJECTIVES]: "Add at least one objective",
  [NarrativeDoneProblem.STUDENTS_LEFT_OUT]: "Put every student in a level, or add The Rest",
  [NarrativeDoneProblem.TEXT_MISSING]: "Fill every text of every level",
  [NarrativeDoneProblem.LEVELS_MISSING]: "Give every student a level at every objective",
};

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
  SEMESTER = "Semester",
  KIND = "Report",
  NO_SEMESTER = "This class has no semester with this report yet",
  EDIT_WRITE = "Add Student",
  EDIT_DIALOG_TITLE = "Add Student",
  EDIT_DIALOG_EDIT_TITLE = "Edit Part",
  EDIT_PART_EDIT = "Edit",
  EDIT_UPDATED = "Updated for the student",
  EDIT_EXISTS_NOTE = "Already written for this student. Saving replaces it.",
  EDIT_TEXT_LABEL = "Text",
  EDIT_DIALOG_NOTE = "The editor reads this together with the narrative. It needs a reason.",
  EDIT_CANCEL = "Cancel",
  EDIT_WRITER = "Written By",
  EDIT_STUDENT = "Student",
  EDIT_SUBJECT = "Subject",
  EDIT_PART = "Part",
  EDIT_TEXT = "New Text",
  EDIT_REASON = "Reason",
  WAITING = "Waiting for the narrative",
  FROM_NARRATIVE = "These words come from the narrative of the class.",
  EDIT_ONE = "Narrative",
  EDIT_PART_HOMEROOM = "This part is about the whole student, so it has no subject.",
  EDIT_SAVE = "Save",
  EDIT_SAVED = "Saved for the student",
  EDIT_RESET = "Reset to Narrative",
  EDIT_RESET_ALL_TITLE = "Reset this student to the narrative?",
  EDIT_RESET_ALL_MESSAGE = "Every part written for this student goes back to the words of the narrative.",
  EDIT_RESET_DONE = "Back to the narrative",
  EDIT_RESET_TITLE = "Reset to the narrative?",
  EDIT_RESET_MESSAGE = "The words of the narrative replace the text written for this student.",
  EDITS_LIST = "Written for Students",
  EDITS_NONE = "No part has been written for a single student.",
  TOKENS_TITLE = "Words About the Student",
  INSERT_WORD = "Insert Word",
  TOKEN_COLUMN = "Write",
  MEANING_COLUMN = "For",
  SUBJECT_TEACHER = "Teacher of one subject",
  SUBJECT_GROUP = "Subject Teacher",
  SUBJECT_INPUT = "Subject",
  SUBJECT_PLACEHOLDER = "Subject",
  SUBJECT_INSERT = "Insert",
  FOCUS = "Learning Focus",
  FOCUS_MONTH_HINT = "One text for the whole class: a general paragraph, then a paragraph for each subject.",
  SECTION = "Section",
  PREVIOUS = "Previous",
  NEXT = "Next",
  ADD_LEVEL = "Add",
  LEVELS = "Levels",
  EVERYONE_NOT_NAMED = "Everyone",
  PICK_STUDENTS = "Choose students",
  PICK_OR_REST = "Choose students, or turn on Everyone",
  OBJECTIVES = "Learning Objectives",
  OBJECTIVE = "Objective",
  ADD_OBJECTIVE = "Add Objective",
  REMOVE_OBJECTIVE = "Remove Objective",
  NO_OBJECTIVES = "No objective yet. Add one, then choose the level of each student at it.",
  NO_GROUPS = "No group yet. Add a level to write for the students who are at it.",
  FALL_HERE = "students fall into this group",
  REMOVE_GROUP = "Remove Group",
  THE_REST = "The Rest",
  LEVEL = "Level",
  STUDENTS = "Students",
  SAVE = "Save",
  SAVED = "Saved",
  MARK_DONE = "Mark as Done",
  WRITTEN_BY = "Written by",
  NOT_STARTED = "Not Started",
  IN_PROGRESS = "In Progress",
  WORDS = "Words",
  SECTIONS = "Sections",
  SUBJECTS = "Subjects",
  REVIEW = "Review",
  WORDS_EACH = "Words for Each Student",
  PARTS_WRITTEN = "Parts Written",
  FOCUS_NONE = "No learning focus written yet.",
  SUMMARY_FOCUS_KICKER = "Homeroom Summary · Same for the whole class",
  SUMMARY_LEVEL_KICKER = "Homeroom Summary · Words for the students at this level",
  SUBJECTS_THIS_MONTH = "Subjects this month",
  MENTIONED = "Mentioned",
  NOT_MENTIONED = "Not yet",
  MENTIONED_NOTE = "Mentioned means the name of the subject is already in the text.",
  PREVIEW_FOR = "How it reads for",
  PREVIEW_NOTHING = "Nothing written yet",
  ADD_TO_LEVEL = "Add to This Level",
  NOT_IN_LEVEL = "Not in any level yet",
  PARTS = "Parts",
  MARK_SUMMARY_DONE = "Mark Summary as Done",
  BEFORE_DONE = "Before it can be marked as done:",
  NO_LEVEL = "No level",
  OBJECTIVE_EMPTY = "New objective: write it in the panel",
  GRID_HINT = "Pick a cell and type the number",
  GRID_CAPTION = "Level of each student at each objective",
  STUDENTS_MARKED = "students marked",
  OBJECTIVE_PLACEHOLDER = "Write the objective",
  LEVEL_WORD = "Level",
  STUDENT = "Student",
  COUNT = "Count",
  PLACED = "placed",
  LEVEL_OF = "Level of",
  WITHOUT_LEVEL = "without a level",
  FILL_WITH = "Fill With",
  SELECTED_OBJECTIVE = "Selected objective",
  OBJECTIVE_MONTH_NOTE = "The Learning Focus of the month is written in the Homeroom Summary.",
  OBJECTIVE_START = "For each objective, put every student at a level. The levels go into the reports when the editor approves.",
  LEVELS_FOR = "Levels for",
  ALL_PLACED = "Every student has a level",
  FILL_THE_REST = "Fill the Rest for",
  SET_EVERYONE = "Set Everyone",
  SET_EVERYONE_FOR = "Set Everyone for",
  EVERYONE_TO = "Everyone to",
  SUBJECT_PARTS = "Parts of the Subject",
  WRITING = "Writing",
  FOCUS_LABEL = "What the class learned this month",
  SUBJECTS_NAMED = "Subjects Named in the Text",
  SUBJECTS_NAMED_NOTE = "A checklist for you while writing. Families do not see it.",
  SUBJECTS_NAMED_FOOT = "A subject is ticked as soon as its name appears in the text.",
  PREVIEW = "Preview",
  PREVIEW_CAPTION = "How the family of this student reads",
  EVERYONE_NOT_NAMED_LONG = "Everyone not named",
  YES = "Yes",
  NO = "No",
  TOKEN_NOTE = "The marked words become the details of each student in their report.",
  TAB_OBJECTIVES = "Objectives",
  TAB_LEVELS = "Levels",
  AT_MOST = "at most",
  OBJECTIVES_HINT = "What the class worked on this month, one per line",
  REMOVE_NOTE = "Removing an objective also removes the levels given at it.",
  GO_TO_LEVELS = "Go to Levels",
  OBJECTIVE_LIST = "Objective",
  MARKED_HEAD = "Marked",
  MARKED = "marked",
  PREVIOUS_OBJECTIVE = "Previous Objective",
  NEXT_OBJECTIVE = "Next Objective",
  WRITE_FIRST = "Write the objectives first, then give each student a level here.",
  FILL_THE_REST_TO = "Everyone else to",
  NO_LEVEL_YET = "Students without a level",
  SUMMARY_TITLE = "Homeroom Summary",
  SUMMARY_NO_GROUPS = "No group yet. Add a level to write for the students who are at it.",
  NEXT_SUMMARY_NAME = "Homeroom Summary",
  REOPEN = "Reopen",
  REOPEN_PULL_TITLE = "Pull It Back from the Editor",
  REOPEN_PULL_MESSAGE = "The narrative goes back to draft and only this subject opens. It goes to the editor again once every subject is done.",
  REOPEN_PULL_CONFIRM = "Pull Back",
  NEXT_TITLE = "What Happens Next",
  NEXT_CAPTION = "Where the narrative is on its way to the guardians",
  NEXT_SUBJECTS = "Subjects Done",
  NEXT_EDITOR = "Editor Review",
  NEXT_REPORTS = "Reports Filled",
  NEXT_GUARDIANS = "Guardians",
  NEXT_NOT_YET = "Not yet",
  NEXT_WAITING_EDITOR = "Waiting for the editor",
  NEXT_REVISION = "Revision requested",
  NEXT_APPROVED = "Approved",
  NEXT_DONE = "Done",
  NEXT_FILLED = "Every student report is filled from the narrative",
  NEXT_AFTER_APPROVAL = "After the editor approves",
  NEXT_GOES_OUT = "Goes out on",
  NEXT_SENT = "Sent",
  NEXT_FAILED = "Failed",
  NEXT_SCHEDULED = "Scheduled",
  NEXT_LEFT = "Waiting for",
  NEXT_DONE_COUNT = "subjects done",
  DONE = "Done",
  MARKED_DONE = "Marked as done",
  REOPENED = "Open for writing again",
  PROGRESS = "subjects done",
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

// The documents a unit sets the review phases of: the narrative of a class, and the narrative of each kind of IEP report.
export enum ReviewKind {
  CLASS_REPORT = "CLASS_REPORT",
  IEP_MONTHLY = "IEP_MONTHLY",
  IEP_MID_SEMESTER = "IEP_MID_SEMESTER",
  IEP_SEMESTER = "IEP_SEMESTER",
}

export const REVIEW_KIND_LABEL: Record<ReviewKind, string> = {
  [ReviewKind.CLASS_REPORT]: "Class Report",
  [ReviewKind.IEP_MONTHLY]: "IEP Monthly",
  [ReviewKind.IEP_MID_SEMESTER]: "IEP Mid Semester",
  [ReviewKind.IEP_SEMESTER]: "IEP Semester",
};

export enum ReviewChainText {
  KIND = "Report Type",
  TITLE = "Review Phases",
  HINT = "Who reviews the narrative of this unit, for the report type chosen. Phases run one after the other: a phase passes when every reviewer in it approves, and any reviewer can request a revision.",
  EMPTY = "No phases yet for this report type.",
  PHASE = "Phase",
  REVIEWERS = "Reviewers",
  NO_REVIEWERS = "Pick at least one reviewer",
  PLACEHOLDER = "Pick Reviewers",
  MANY = "Reviewers",
  ADD_PHASE = "Add Phase",
  REMOVE_PHASE = "Remove Phase",
  MOVE_UP = "Move Phase Up",
  MOVE_DOWN = "Move Phase Down",
  SAVE = "Save Phases",
  SAVED = "Review phases saved",
  FAILED = "The review phases could not be saved",
  WAITING_FOR = "Waiting for",
}

// The words of the reader of a narrative, where the reviewer reads every section of a class without writing.
export enum NarrativeReaderText {
  BACK = "Reports",
  BACK_LABEL = "Back to Reports",
  REPORT = "Report",
  CLASS = "Class",
  PREVIOUS_CLASS = "Previous Class",
  NEXT_CLASS = "Next Class",
  TO_REVIEW = "to review",
  OF = "of",
  REVISE = "Revise",
  APPROVE = "Approve",
  WRITTEN_BY = "Written by",
  STUDENTS = "students",
  OBJECTIVES = "Objectives",
  NO_OBJECTIVES = "No objective is written for this subject yet.",
  AT = "at",
  REVIEW = "Review",
  NONE_WRITTEN = "Nobody",
}

// The steps of a narrative on its way to the families, as the short list beside it says them.
export enum NarrativeStepText {
  WRITTEN = "Written by the Teachers",
  EDITOR = "Editor Review",
  PHASE = "Review, Phase",
  SENT = "Sent to Families",
  DONE_OF = "of",
  SUBJECTS_DONE = "sections done",
  REVISION = "Revision requested",
  AFTER_APPROVAL = "After approval",
  SENT_ON = "Sent",
  GOES_OUT = "Goes out",
  FAILED = "Failed to send",
  NOBODY = "No reviewer set",
}
