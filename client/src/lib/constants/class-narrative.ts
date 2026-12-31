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

export type NarrativeRevisionTarget = {
  scope:
    | "GENERAL"
    | "SUMMARY"
    | "SUMMARY_PART"
    | "SUBJECT"
    | "SUBJECT_PART"
    | "EVENT"
    | "PHOTO";
  subject_id?: string;
  event_id?: string;
  // The student of a PHOTO point.
  student_id?: string;
  level?: number;
  part?: NarrativePart;
  selected_text?: string;
  source_text?: string;
};

// The page of an event of a Mid Semester or Semester narrative is "event:<id>", the key the progress gives it too.
export const EVENT_KEY = "event";
export const eventKey = (id: string) => `${EVENT_KEY}:${id}`;
export const eventOfKey = (key: string): string | null =>
  key.startsWith(`${EVENT_KEY}:`) ? key.slice(EVENT_KEY.length + 1) : null;

export const NARRATIVE_REVISION_SCOPE_LABEL = {
  GENERAL: "General narrative",
  SUMMARY: "Homeroom Summary",
  SUMMARY_PART: "Summary point",
  SUBJECT: "Subject",
  SUBJECT_PART: "Subject point",
  EVENT: "Excellence",
} as const;

// What the Final Check of a report counts after approval: a monthly one the highlight photos, a Mid Semester or Semester one the formal, signature and Excellence photos.
export enum FinalCheckKey {
  HIGHLIGHTS = "HIGHLIGHTS",
  FORMAL = "FORMAL",
  SIGNATURE = "SIGNATURE",
  EXCELLENCE = "EXCELLENCE",
}

// The three reports a narrative is for: each has its own, and they may differ.
export enum NarrativeKind {
  MONTHLY = "MONTHLY",
  MID_SEMESTER = "MID_SEMESTER",
  SEMESTER = "SEMESTER",
}

export const NARRATIVE_KIND_LABEL: Record<NarrativeKind, string> = {
  [NarrativeKind.MONTHLY]: "Monthly",
  [NarrativeKind.MID_SEMESTER]: "Mid Semester",
  [NarrativeKind.SEMESTER]: "Semester",
};
export const isPeriodKind = (kind: NarrativeKind) =>
  kind !== NarrativeKind.MONTHLY;

export enum NarrativeStatus {
  DRAFT = "DRAFT",
  EDITOR_REVIEW = "EDITOR_REVIEW",
  REVISION_REQUESTED = "REVISION_REQUESTED",
  APPROVED = "APPROVED",
}

export enum LearningObjectiveStatus {
  PENDING = "PENDING",
  COMPLETED = "COMPLETED",
  NOT_APPLICABLE = "NOT_APPLICABLE",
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
export const SUMMARY_PARTS: readonly NarrativePart[] = [
  NarrativePart.HIGHLIGHTS,
  NarrativePart.AREAS_OF_GROWTH,
  NarrativePart.GOALS_NEXT_MONTH,
  NarrativePart.CLASSROOM_SUPPORT,
  NarrativePart.PARENTAL_SUPPORT,
  NarrativePart.CLOSING,
];
// The key the drafts keep the homeroom summary under, next to the subjects.
export const SUMMARY_KEY = "summary";
export const SUMMARY_LEVELS_KEY = "summary-levels";

export enum HomeroomSummarySection {
  FOCUS = "focus",
  LEVELS = "levels",
}
// The page of the parts written for one student, after the subjects.
export const EDITS_KEY = "edits";
// The photos every student needs, added and checked in the narrative with the words.
export const PHOTOS_KEY = "photos";

// A Mid Semester or Semester activity has the five texts of the report, with no goals for next month.
export const PERIOD_PARTS: readonly NarrativePart[] = [
  NarrativePart.ACCOMPLISHMENTS,
  NarrativePart.AREAS_OF_GROWTH,
  NarrativePart.CLASSROOM_SUPPORT,
  NarrativePart.PARENTAL_SUPPORT,
  NarrativePart.CLOSING,
];

// The level of a student at an objective of a monthly subject.
export const OBJECTIVE_LEVELS = [1, 2, 3] as const;

// The levels of the narrative when the unit has not named its own; a unit has three or four.
export const DEFAULT_SCALE = ["Exploring", "Emerging", "Thriving"] as const;

// The two sub tabs of a monthly subject: writing the objectives, then the level of each student at one objective at a time.
export enum ObjectiveView {
  OBJECTIVES = "objectives",
  LEVELS = "levels",
}
export const NARRATIVE_LEVEL_NAME: Record<number, string> = {
  1: "Level 1 (Exploring or Beginner)",
  2: "Level 2 (Emerging or Developing)",
  3: "Level 3 (Thriving or Achieved)",
};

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
  SUMMARY_LEVELS_MISSING = "SUMMARY_LEVELS_MISSING",
  LEVEL_NOT_IN_SCALE = "LEVEL_NOT_IN_SCALE",
  UNKNOWN_TOKEN = "UNKNOWN_TOKEN",
}

export const NARRATIVE_DONE_TEXT: Record<NarrativeDoneProblem, string> = {
  [NarrativeDoneProblem.NO_FOCUS]: "Write the Learning Focus",
  [NarrativeDoneProblem.NO_OBJECTIVES]: "Add at least one objective",
  [NarrativeDoneProblem.STUDENTS_LEFT_OUT]:
    "Put every student in a level, or add The Rest",
  [NarrativeDoneProblem.TEXT_MISSING]: "Fill every text of every level",
  [NarrativeDoneProblem.LEVELS_MISSING]:
    "Give every student a level at every objective",
  [NarrativeDoneProblem.SUMMARY_LEVELS_MISSING]: "Complete every level",
  [NarrativeDoneProblem.LEVEL_NOT_IN_SCALE]:
    "Move the students of a level the unit no longer has",
  [NarrativeDoneProblem.UNKNOWN_TOKEN]:
    "Fix the words between braces that are not on the Insert Word list",
};

// What a Mid Semester or Semester subject still needs, where it differs from the homeroom summary.
export const SUBJECT_DONE_TEXT: Partial<Record<NarrativeDoneProblem, string>> =
  {
    [NarrativeDoneProblem.NO_FOCUS]: "Write the Subject Summary",
  };

export const NARRATIVE_PROBLEM_TEXT: Record<NarrativeProblem, string> = {
  [NarrativeProblem.LEVEL_REPEATED]: "Two groups have the same level",
  [NarrativeProblem.REST_REPEATED]: "Only one group can be The Rest",
  [NarrativeProblem.GROUP_WITHOUT_STUDENTS]:
    "A group needs at least one student, or is The Rest",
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
  GRADE_SCOPE = "Grade",
  ALL_GRADES = "All Grades",
  NO_SEMESTER = "This class has no semester with this report yet",
  EDIT_UPDATED = "Updated for the student",
  EDIT_CANCEL = "Cancel",
  EDIT_STUDENT = "Student",
  EDIT_SUBJECT = "Subject",
  EDIT_PART = "Part",
  EDIT_TEXT = "New Text",
  EDIT_REASON = "Reason",
  EDIT_NONE = "None",
  WAITING = "Waiting for the narrative",
  FROM_NARRATIVE = "These words come from the narrative of the class.",
  EDIT_ONE = "Narrative",
  EDIT_SAVE = "Save",
  EDIT_SAVED = "Saved for the student",
  EDIT_RESET = "Reset to Narrative",
  EDIT_RESET_DONE = "Back to the narrative",
  EDIT_RESET_TITLE = "Reset to the narrative?",
  EDIT_RESET_MESSAGE = "The words of the narrative replace the text written for this student.",
  EDITS_NONE = "No part has been written for a single student.",
  EDITS_TITLE = "Student Edits",
  PHOTOS_TITLE = "Photos",
  MONTHLY_PHOTOS_TITLE = "Highlight Of The Month",
  GALLERY_TITLE = "Photos",
  GALLERY_PHOTOS = "photos",
  GALLERY_PHOTO = "photo",
  EVENT_PHOTOS_HAVE = "have a photo",
  PHOTOS_STUDENT = "Student",
  PHOTOS_OF = "of",
  PHOTOS_COMPLETE = "students have every photo",
  PREVIOUS_STUDENT = "Previous Student",
  NEXT_STUDENT = "Next Student",
  PHOTOS_LOCKED = "The photos are locked with the approved narrative. Use Back to Draft to change them.",
  PHOTOS_NO_STUDENTS = "No students in this class",
  EDITS_GROUP = "For One Student",
  EDITS_KICKER = "For One Student · The editor reads these together with the narrative",
  EDIT_ADD = "Add Student Edit",
  EDIT_CLASS_TEXT = "Text the class gets for this part",
  EDIT_CLASS_TEXT_NONE = "The class has no text for this part yet.",
  EDIT_NEW_TEXT_FOR = "New Text for",
  EDIT_REMOVE = "Remove",
  EDIT_HAS = "Edited",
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
  SUBJECT_SUMMARY = "Subject Summary",
  EXCELLENCE = "Excellence",
  EVENT_ADD = "Add Event",
  EVENTS_NONE = "No events yet",
  SHOW_LEVELS = "Show Levels",
  HIDE_LEVELS = "Hide Levels",
  EVENT_ADD_TITLE = "Add an Event",
  EVENT_NAME = "Event",
  EVENT_NAME_HINT = "Independence Day",
  EVENT_TEXT = "What the class did, for every student",
  EVENT_TEXT_NONE = "No narrative written yet.",
  EVENT_TEXT_MISSING = "Write the narrative of the event",
  EVENT_KICKER = "Excellence · Same for the whole class",
  EVENT_ADDED = "Event added",
  EVENT_REMOVE = "Delete Event",
  EVENT_REMOVE_TITLE = "Delete Event",
  EVENT_REMOVE_MESSAGE = "Its narrative is deleted with it.",
  EVENT_REMOVED = "Event deleted",
  LEARNING_OBJECTIVE_REMOVE = "Delete Learning Objective",
  LEARNING_OBJECTIVE_REMOVE_TITLE = "Delete Learning Objective",
  LEARNING_OBJECTIVE_REMOVE_MESSAGE = "Its objectives and student levels are deleted with it.",
  LEARNING_OBJECTIVE_REMOVED = "Learning Objective deleted",
  EVENT_CREATE = "Add",
  EVENT_CANCEL = "Cancel",
  SUBJECT_SUMMARY_NONE = "No subject summary written yet.",
  SUBJECT_SUMMARY_KICKER = "Same for the whole class",
  FOCUS_MONTH_HINT = "One text for the whole class: a general paragraph, then a paragraph for each subject.",
  SECTION = "Section",
  PREVIOUS = "Previous",
  NEXT = "Next",
  ADD_LEVEL = "Add",
  LEVELS = "Levels",
  EVERYONE_NOT_NAMED = "Everyone",
  EVERYONE = "Everyone",
  SELECTED_STUDENTS = "Selected Students",
  STUDENT_SCOPE = "Students in This Level",
  SELECT_STUDENT_FIRST = "Choose at least one student for this level before saving.",
  EVERYONE_EMPTY = "No student currently falls into this level.",
  CURRENTLY_IN_LEVEL = "currently falls into this level",
  CURRENTLY_IN_LEVEL_MANY = "currently fall into this level",
  MOVE_EVERYONE_TITLE = "Move Everyone to This Level?",
  MOVE_EVERYONE_MESSAGE = "students are currently assigned to other levels. Everyone will move all students to this level and clear those selections.",
  MOVE_EVERYONE_CONFIRM = "Move Everyone",
  MOVE_STUDENT_TITLE = "Move Student to This Level?",
  MOVE_STUDENTS_TITLE = "Move Students to This Level?",
  MOVE_STUDENT_MESSAGE = "The level with Everyone will change to Selected Students and keep the other students.",
  MOVE_BETWEEN_LEVELS_MESSAGE = "The selected students will be removed from their current levels and moved to this level.",
  MOVE_STUDENT_CONFIRM = "Move Student",
  MOVE_STUDENTS_CONFIRM = "Move Students",
  SAVE_MOVES_TITLE = "Save Student Moves?",
  SAVE_MOVES_MESSAGE = "The following level changes will be saved:",
  SAVE_MOVES_CONFIRM = "Save Changes",
  PICK_STUDENTS = "Choose students",
  PICK_OR_REST = "Choose students, or assign everyone to this level",
  OBJECTIVES = "Learning Objectives",
  OBJECTIVE = "Objective",
  ADD_OBJECTIVE = "Add Objective",
  LEARNING_OBJECTIVE_TITLE = "Learning Objective title",
  LEARNING_OBJECTIVE_ADD = "Add Learning Objective",
  LEARNING_OBJECTIVE_ADD_TITLE = "Add Learning Objective",
  LEARNING_OBJECTIVE_CUSTOM = "Custom",
  LEARNING_OBJECTIVE_SUBJECT = "Subject",
  LEARNING_OBJECTIVE_SELECT_SUBJECT = "Select a subject",
  LEARNING_OBJECTIVE_CANCEL = "Cancel",
  LEARNING_OBJECTIVE_CREATE = "Add",
  NO_LEARNING_OBJECTIVES = "No Learning Objectives",
  NO_LEARNING_OBJECTIVES_TITLE = "Mark No Learning Objectives?",
  NO_LEARNING_OBJECTIVES_MESSAGE = "This subject will be marked as Not Applicable for this month. You can reopen it later if needed.",
  NO_LEARNING_OBJECTIVES_STATUS = "No Learning Objectives provided this month.",
  REMOVE_OBJECTIVE = "Remove Objective",
  NO_OBJECTIVES = "No objective yet. Add one, then choose the level of each student at it.",
  NO_GROUPS = "No group yet. Add a level to write for the students who are at it.",
  FALL_HERE = "students fall into this group",
  REMOVE_GROUP = "Remove Group",
  REMOVE_REVISION_POINT = "Remove Revision Point",
  THE_REST = "The Rest",
  LEVEL = "Level",
  REVISION_NUMBER = "Revision",
  REVISION_REQUESTED_SUFFIX = "Requested",
  TARGETED_REVISIONS = "Targeted Revisions",
  OTHER_SECTIONS = "Other Teachers' Sections",
  OTHER_SECTIONS_HINT = "Being revised by its own writer. Nothing to do here.",
  MISSING_DETAILS = "Missing Details",
  BACK_TO_DRAFT = "Back to Draft",
  BACK_TO_DRAFT_TITLE = "Send the approved narrative back to its writers",
  RETURN_REASON = "Why it goes back",
  REVISE_PHOTO = "Revise Photo",
  REVISE_PHOTO_MESSAGE = "The point waits in Revisions with the others. Send them from the Narrative view.",
  REVISE_PHOTO_COMMENT = "What to change",
  ADD_POINT = "Add Point",
  RETURN_MESSAGE = "Every section opens again for its writers. Guardians keep the report they were sent until it is approved and sent again.",
  RETURNED = "Narrative back to draft.",
  STUDENT_ONE = "Student",
  STUDENT_MANY = "Students",
  MISSING_RELIGION = "Students Without Religion Text",
  MISSING_RELIGION_LEAD = "Nothing is written yet for the religion of:",
  RELIGION_MISSING_HINT = "Some students have nothing written for their religion. Send Religion back for revision.",
  MISSING_DETAILS_LEAD = "Some students have nothing for a word of the text:",
  TEACHES_CLASS = "You teach this class: another reviewer decides",
  PHOTOS_MISSING_HINT = "Some students are missing a photo the report needs. Add it, or send a point back for revision.",
  TOKENS_MISSING_HINT = "Some students have nothing for a word of the text. Complete their details in Central, or send the part back for revision.",
  UNKNOWN_WORDS = "Not on the Insert Word list:",
  WHOLE_NARRATIVE = "Whole Narrative",
  PHOTO_POINT = "Photo",
  SUBJECT = "Subject",
  REVISION_QUOTE = "Text to Review",
  REVIEW_TABS = "Review",
  REVISION_DRAFTS_DROPPED = "The narrative changed since you wrote your revision points, so they were cleared.",
  EDITOR_ASKED = "Editor",
  WRITER_ASKED = "Question",
  REPLY = "Reply",
  REPLY_TO = "Reply to",
  CLOSE_POINT = "Close",
  CLOSE_POINT_TO = "Close",
  CLOSE_POINT_TITLE = "Close This Point?",
  CLOSE_POINT_MESSAGE = "The text stays as it is and this point is not sent again.",
  CLOSE_POINT_CONFIRM = "Close Point",
  POINT_CLOSED = "Point closed.",
  REPLY_SAVED = "Reply Saved",
  // The text the editor asked about, next to it as the teacher left it.
  TEXT_WHEN_ASKED = "Text When Asked",
  TEACHER_REVISION = "Teacher's Revision",
  NO_CHANGE_YET = "No Change Yet",
  CLOSED_BY = "Closed",
  REPLIED_IN = "Replied in",
  REVISION_COMMENT = "What Should Change",
  STUDENTS = "Students",
  SAVE = "Save",
  SAVED = "Saved",
  MARK_DONE = "Mark as Done",
  WRITTEN_BY = "Written by",
  NOT_STARTED = "Not Started",
  NOT_USED = "Not Used",
  ASSIGN_STUDENTS = "Assign students to begin writing for this level.",
  IN_PROGRESS = "In Progress",
  WORDS = "Words",
  SECTIONS = "Sections",
  SUBJECTS = "Subjects",
  APPLIES_TO = "Applies to",
  REVIEW = "Review",
  WORDS_EACH = "Words for Each Student",
  PARTS_WRITTEN = "Parts Written",
  FOCUS_NONE = "No learning focus written yet.",
  SUMMARY_FOCUS_KICKER = "Homeroom Summary · Same for the whole class",
  SUMMARY_LEVEL_KICKER = "Homeroom Summary · Words for the students at this level",
  SUBJECTS_THIS_MONTH = "Subjects this month",
  PREVIEW_FOR = "Read as",
  PREVIEW_NOTHING = "Nothing written yet",
  ADD_TO_LEVEL = "Add to This Level",
  NOT_IN_LEVEL = "Not in any level yet",
  PARTS = "Parts",
  MARK_SUMMARY_DONE = "Mark Summary as Done",
  MARK_REVISION_DONE = "Mark the requested revision as done",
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
  PREVIEW = "Preview",
  PREVIEW_CAPTION = "This is how this section will appear in the family report.",
  EVERYONE_NOT_NAMED_LONG = "Everyone not named",
  YES = "Yes",
  NO = "No",
  TOKEN_NOTE = "The marked words become the details of each student in their report.",
  TAB_OBJECTIVES = "Learning Objectives",
  TAB_LEVELS = "Levels",
  AT_MOST = "at most",
  OBJECTIVES_HINT = "What the class worked on this month, one per line",
  REMOVE_NOTE = "Removing an objective also removes the levels given at it.",
  REMOVE_OBJECTIVE_TITLE = "Remove this objective?",
  REMOVE_OBJECTIVE_MESSAGE = "Removing this objective also removes every student level assigned to it. This cannot be undone before saving.",
  REMOVE_OBJECTIVE_CONFIRM = "Remove Objective",
  GO_TO_LEVELS = "Go to Levels",
  OBJECTIVE_LIST = "Objective",
  MARKED_HEAD = "Marked",
  MARKED = "marked",
  PREVIOUS_OBJECTIVE = "Previous Objective",
  NEXT_OBJECTIVE = "Next Objective",
  WRITE_FIRST = "Add an objective first, then give each student a level here.",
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
  REOPEN_PHOTOS_TITLE = "Reopen Photos?",
  REOPEN_PHOTOS_MESSAGE = "Reopening Photos will let you add, remove or replace photos. You must mark Photos as Done again before the narrative can be sent.",
  REOPEN_PHOTOS_CONFIRM = "Reopen",
  PROGRESS = "subjects done",
  REQUIRED_PROGRESS = "Required Sections Done",
  WAITING_FOR_SECTION = "Waiting for",
  SECTIONS_WAITING = "Sections",
  WAITING_SECTIONS = "Required Sections Still Waiting",
  AUTO_SEND = "The narrative will be sent automatically when every required section is Done.",
  NO_REVIEW_PHASES = "No review phases are set for this report yet. Nobody can approve it until whoever manages reports sets them in Report Setup.",
  NO_SIGN_OFF = "Nobody is set to sign off this report yet. It waits here, and goes on by itself once whoever manages reports sets the Principal Sign-off in Report Setup.",
  NO_REVIEWER_LEFT = "Every reviewer of this phase teaches this class, so nobody can approve it. Ask whoever manages reports to add another reviewer in Report Setup.",
  LAST_DONE_TITLE = "Complete and Send to Review?",
  SEND_REVISION_TITLE = "Send Revision Request?",
  SEND_REVISION_CONFIRM = "Send",
  APPROVE_TITLE = "Approve Narrative?",
  APPROVE_MESSAGE = "The narrative moves on to the next step of the review, or is sent to the families when this is the last step.",
  APPROVE_CONFIRM = "Approve",
  LAST_DONE_MESSAGE = "This is the last required section. Marking it as Done will complete the narrative, send it to review, and lock every required section.",
  LAST_DONE_CONFIRM = "Complete and Send",
  SUBMIT = "Send to Editor",
  SUBMITTED = "Sent to the editor",
  APPROVE = "Approve",
  SEND = "Send",
  APPROVED = "Approved",
  REQUEST_REVISION = "Request Revision",
  NO_SUBJECTS = "This report has no subjects yet",
  REVISION_TITLE = "Request Revision",
  COMMENT_LABEL = "Reason",
  CLOSE = "Close",
  CONFIRM_REVISION = "Send Back",
  REVISION_TEXT_NOT_FOUND = "This text has changed and could not be located in the narrative.",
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
  CLASS_MID_SEMESTER = "CLASS_MID_SEMESTER",
  CLASS_SEMESTER = "CLASS_SEMESTER",
  IEP_PROGRAM = "IEP_PROGRAM",
  IEP_WEEKLY = "IEP_WEEKLY",
  IEP_MONTHLY = "IEP_MONTHLY",
  IEP_MID_SEMESTER = "IEP_MID_SEMESTER",
  IEP_SEMESTER = "IEP_SEMESTER",
}

export enum ReviewScope {
  UNIT = "UNIT",
  CLASS = "CLASS",
}

export const REVIEW_KIND_LABEL: Record<ReviewKind, string> = {
  [ReviewKind.CLASS_REPORT]: "Monthly",
  [ReviewKind.CLASS_MID_SEMESTER]: "Mid Semester",
  [ReviewKind.CLASS_SEMESTER]: "Semester",
  [ReviewKind.IEP_PROGRAM]: "Plan IEP",
  [ReviewKind.IEP_WEEKLY]: "IEP Weekly",
  [ReviewKind.IEP_MONTHLY]: "IEP Monthly",
  [ReviewKind.IEP_MID_SEMESTER]: "IEP Mid Semester",
  [ReviewKind.IEP_SEMESTER]: "IEP Semester",
};

// The General reports and those of the IEP are set apart: each has its own reviewers.
export enum ReviewGroup {
  GENERAL = "GENERAL",
  IEP = "IEP",
}

export const REVIEW_GROUP_LABEL: Record<ReviewGroup, string> = {
  [ReviewGroup.GENERAL]: "General",
  [ReviewGroup.IEP]: "IEP",
};

export const REVIEW_GROUP_KINDS: Record<ReviewGroup, readonly ReviewKind[]> = {
  [ReviewGroup.GENERAL]: [ReviewKind.CLASS_REPORT, ReviewKind.CLASS_MID_SEMESTER, ReviewKind.CLASS_SEMESTER],
  [ReviewGroup.IEP]: [ReviewKind.IEP_PROGRAM, ReviewKind.IEP_WEEKLY, ReviewKind.IEP_MONTHLY, ReviewKind.IEP_MID_SEMESTER, ReviewKind.IEP_SEMESTER],
};

// Whether the chain ends with the Principal Sign-off: every document but the weeks of the IEP, which have one phase.
export const endsWithSignOff = (kind: ReviewKind) => kind !== ReviewKind.IEP_WEEKLY;

// Where a point of a revision request stands: open until the writer answers it, by fixing it or by asking what it means.
export enum NarrativeRevisionStatus {
  OPEN = "OPEN",
  RESOLVED = "RESOLVED",
  UNCLEAR = "UNCLEAR",
  REPLIED = "REPLIED",
  CLOSED = "CLOSED",
}

export const REVISION_STATUS_LABEL: Record<NarrativeRevisionStatus, string> = {
  [NarrativeRevisionStatus.OPEN]: "Open",
  [NarrativeRevisionStatus.RESOLVED]: "Addressed",
  [NarrativeRevisionStatus.UNCLEAR]: "Unclear",
  [NarrativeRevisionStatus.REPLIED]: "Replied",
  [NarrativeRevisionStatus.CLOSED]: "Closed",
};

// The tabs of the review panel beside a narrative.
export enum ReviewPanelTab {
  NEXT = "NEXT",
  REVISIONS = "REVISIONS",
  TRAIL = "TRAIL",
}

export const REVIEW_PANEL_TAB_LABEL: Record<ReviewPanelTab, string> = {
  [ReviewPanelTab.NEXT]: "Next",
  [ReviewPanelTab.REVISIONS]: "Revisions",
  [ReviewPanelTab.TRAIL]: "Trail",
};

export enum ReviewChainText {
  GROUP = "Report Group",
  KIND = "Report",
  SCOPE = "For",
  UNIT_SCOPE = "Whole Unit",
  CLASS_SCOPE = "Specific Class",
  CLASS = "Class",
  INHERITED = "Uses the phases of the whole unit",
  TITLE = "Review Phases",
  HINT = "Everyone in a phase approves before the next one. The report goes to families after the sign-off.",
  HINT_PROGRAM = "Everyone in a phase approves before the next one. The goals and the other tabs open after the sign-off. A student's own SE Teacher cannot review it.",
  PROGRAM_UNSET = "No phases are set yet: the IEP coordinators of the unit approve the Plan IEP.",
  HINT_WEEKLY = "One of the reviewers is enough to approve a week. A student's own SE Teacher cannot review it.",
  WEEKLY_UNSET = "No reviewers are set yet: the IEP coordinators of the unit review the weeks.",
  WEEKLY_NOBODY = "None of the reviewers set can review an IEP any more, so the weeks wait. Pick another reviewer.",
  NOT_COMPLETE = "Not Complete",
  STILL_TO_SET = "Still to set in this unit:",
  REPORT = "report",
  REPORTS = "reports",
  WAITS_SIGN_OFF = "reviewed and waiting for a sign-off",
  WAITS_PHASES = "sent and waiting for review phases",
  WAITS_EFFECT = "Teachers can keep writing. The reports go on by themselves once phases that cover these periods are saved.",
  CLASSES_WITHOUT = "Own phases without a sign-off:",
  PHASE = "Phase",
  REVIEWERS = "Reviewers",
  NO_REVIEWERS = "Pick at least one reviewer",
  NO_SIGN_OFF = "Choose who signs off before saving",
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
  COPY = "Copy Phases",
  PASTE = "Paste Phases",
  COPIED = "Phases copied: open another report of the same group, or another unit, and paste them",
  PASTED = "Phases pasted: save to keep them",
  PASTE_DROPPED = "Phases pasted. Some reviewers were left out: they cannot review this report type here",
  ROLE_REVIEW_ONLY = "Only people who manage or review reports can review",
  ROLE_SIGN_OFF_ONLY = "Only the principal (report.approve) can sign off",
  ROLE_REVIEW_ONLY_IEP = "Only people who manage IEPs (iep.manage) can review",
  ROLE_SIGN_OFF_ONLY_IEP = "Only the principal (iep.approve) can sign off",
  EFFECTIVE_FROM = "Effective From",
  FROM_START = "From the Start",
  THE_START = "the start",
  SET_MARK = "Set",
  FOLLOWS = "Follows the phases from",
  SAVING_STARTS = "Saving starts new phases from",
  NONE_YET = "No phases are set for this period yet.",
  REMOVE_VERSION = "Remove These Phases",
  VERSION_REMOVED = "Phases removed",
}

// What a phase asks of its reviewers: to review (report.manage or report.review, iep.manage for the IEP) or to sign off (report.approve, iep.approve).
export enum ReviewPhaseRole {
  REVIEW = "REVIEW",
  SIGN_OFF = "SIGN_OFF",
}

// Why nobody can decide on a narrative with the editor: the unit has no phases for the report, nobody is set to sign off, or every reviewer of the phase
// teaches the class or supports the student.
export enum ReviewBlock {
  NO_PHASES = "NO_PHASES",
  NO_SIGN_OFF = "NO_SIGN_OFF",
  NO_REVIEWER_LEFT = "NO_REVIEWER_LEFT",
}

// What a phase is called: it is named by its place, not by hand.
export enum ReviewPhaseName {
  EDITOR = "Editor Review",
  REVIEW = "Review",
  SIGN_OFF = "Principal Sign-off",
  REVIEWER = "Reviewer",
}

// The names of the levels of the narrative of a unit, set for each report type.
export enum ReportScaleText {
  TITLE = "Levels",
  SUB_TITLE = "Report Levels",
  KIND = "Report Type",
  KIND_LABEL = "Report Type of the Levels",
  LEVEL = "Level",
  ADD = "Add Level",
  REMOVE = "Remove Level",
  SAVE = "Save Levels",
  SAVED = "Levels saved",
  FAILED = "The levels could not be saved",
  EMPTY_NAME = "Name this level",
  REPEATED = "Each level needs its own name",
  APPLIES = "Changes apply to the narratives still being written. An approved narrative keeps the levels it was approved with.",
  MAX_REACHED = "The most levels a scale has is",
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
  SENT = "Sent to Parents",
  DONE_OF = "of",
  SUBJECTS_DONE = "sections done",
  REVISION = "Revision requested",
  AFTER_APPROVAL = "After approval",
  IN_REVIEW = "During review",
  SENT_ON = "Sent",
  GOES_OUT = "Goes out",
  FAILED = "Failed to send",
  NOBODY = "No reviewer set",
  NOBODY_SIGNS = "Nobody set to sign off",
  NOBODY_LEFT = "No reviewer left",
  FINAL_CHECK = "Final Check",
  PHOTOS_OF = "of",
  CHECK_PHOTOS = "Photos",
  CHECK_FORMAL = "Formal Photos",
  CHECK_SIGNATURE = "Signature Photos",
  CHECK_EXCELLENCE = "Excellence Photos",
  CHECKED = "All checked",
  WAITING_FOR_PHOTOS = "Waiting for photos",
}
