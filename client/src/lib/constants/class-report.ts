// The scale a subject is marked on, and how much of a report is written. Values are the server's.
export enum ReportScale {
  EXPLORING = "EXPLORING",
  BEGINNER = "BEGINNER",
}

export enum ReportProgress {
  EMPTY = "EMPTY",
  PARTIAL = "PARTIAL",
  DONE = "DONE",
}

export enum ClassReportStatus {
  DRAFT = "DRAFT",
  COORDINATOR_REVIEW = "COORDINATOR_REVIEW",
  REVISION_REQUESTED = "REVISION_REQUESTED",
  DIRECTOR_REVIEW = "DIRECTOR_REVIEW",
  APPROVED = "APPROVED",
}

// What a review decided; the stage is in the name, as the server keeps it.
export enum ClassReportDecision {
  SUBMITTED = "SUBMITTED",
  COORDINATOR_APPROVED = "COORDINATOR_APPROVED",
  COORDINATOR_REVISION_REQUESTED = "COORDINATOR_REVISION_REQUESTED",
  DIRECTOR_APPROVED = "DIRECTOR_APPROVED",
  DIRECTOR_REVISION_REQUESTED = "DIRECTOR_REVISION_REQUESTED",
}

// Where the sending of an approved report to the guardians stands; the server's.
export enum ClassReportDeliveryState {
  SCHEDULED = "SCHEDULED",
  SENT = "SENT",
  FAILED = "FAILED",
}

// What a reviewer looks at in the queue of the reports of the classes, and the stage of the review as the queue names it.
export enum ClassReportQueue {
  AWAITING = "AWAITING",
  REVISION_REQUESTED = "REVISION_REQUESTED",
  APPROVED = "APPROVED",
  ALL = "ALL",
}

export enum ClassReportQueueStage {
  COORDINATOR = "COORDINATOR",
  DIRECTOR = "DIRECTOR",
}

export enum ClassReportQueueText {
  TITLE = "Class Report Review",
  CAPTION = "Monthly reports of the classes",
  TABS_LABEL = "Reports to show",
  STAGE_LABEL = "Review stage",
  AWAITING = "Waiting For Me",
  REVISION_REQUESTED = "Sent Back",
  APPROVED = "Approved",
  ALL = "All Sent",
  STAGE_COORDINATOR = "Coordinator",
  STAGE_DIRECTOR = "Principal",
  CLASS = "Class",
  MONTH = "Month",
  STATUS = "Status",
  UPDATED = "Updated",
  EMPTY_AWAITING = "No report is waiting for you.",
  EMPTY_REVISION_REQUESTED = "No report is sent back.",
  EMPTY_APPROVED = "No report is approved yet.",
  EMPTY_ALL = "No report was sent yet.",
  LOADING = "Loading the reports...",
  FAILED = "The reports could not be loaded.",
}

// The words a teacher keeps for each level, and putting one into what is written of a student.
export enum LevelTextText {
  TITLE = "Narrative Texts",
  INTRO = "Your own text for each part of a report, used for all your students. Insert one into what you write of a student, then change it there before saving. The name, class, month and teachers of the student can be written as words in braces, which are replaced when you insert the text. Changing a text here does not change what was already written.",
  LEVEL_ONE = "Level 1 (Exploring or Beginner)",
  LEVEL_TWO = "Level 2 (Emerging or Developing)",
  LEVEL_THREE = "Level 3 (Thriving or Achieved)",
  TEXT_LABEL = "Text",
  SAVE = "Save",
  CLEAR = "Clear",
  SAVED = "Saved",
  LOADING = "Loading your texts...",
  FAILED = "Your texts could not be loaded.",
  TOKENS = "Put in a word about the student",
  TOKENS_TITLE = "Words About the Student",
  TOKENS_INFO = "Write one of these in a text and it is replaced with the word of the student when you insert the text. A word the system does not know for the student stays as written, so you can fill it in.",
  SUBJECT_INFO = "To name the teacher of one subject, write the subject after the colon, for example {subject_teacher:Math}.",
  TOKEN_COLUMN = "Write",
  MEANING_COLUMN = "For",
  INSERT = "Insert From Narrative Texts",
  INSERT_TITLE = "Insert From Narrative Texts",
  INSERT_CONFIRM = "Insert",
  INSERT_HINT = "Choose a level. Your text for it replaces what is written, and can be changed before it is saved.",
  SUGGESTED = "Suggested",
  PREVIEW = "What Will Be Written",
  TOO_LONG = "This text is longer than the box holds. Shorten it in Narrative Texts first.",
  NOT_WRITTEN = "Not written yet",
  CLOSE = "Close",
  KIND = "Report",
  SUBJECT = "Subject",
  ALL_SUBJECTS = "All Subjects",
  SUBJECT_HINT = "Words for one subject are used first in that subject; the words for All Subjects are used for the others. Choose a subject to keep words for one of its grades.",
  PART_HINT = "This part is about the whole student, so it is the same for every subject.",
  INSERT_PART_HINT = "Your text for this part replaces what is written, and can be changed before it is saved.",
  FOR_SUBJECT = "For this subject",
  FOR_ALL = "For all subjects",
  FOR_ALL_GRADES = "For all grades",
  GRADE = "Grade",
  ALL_GRADES = "All Grades",
  SAVED_MANY = "texts saved.",
  SAVED_COUNT = "saved",
  FAILED_COUNT = "failed",
  DISCARD_TITLE = "Discard Changes?",
  DISCARD_MESSAGE = "Texts you changed and did not save are lost when you switch.",
  DISCARD = "Discard",
  UNSAVED = "Unsaved changes",
  CANCEL = "Cancel",
  TEXT_ONE = "text changed",
  TEXT_MANY = "texts changed",
}

// The kinds of report a teacher keeps words for, and the parts each has: whether a part has a text for each level, and whether it may be for one subject.
export enum ReportTextKind {
  MONTHLY = "MONTHLY",
  MID_SEMESTER = "MID_SEMESTER",
  SEMESTER = "SEMESTER",
}

export const REPORT_TEXT_KIND_LABEL: Record<ReportTextKind, string> = { [ReportTextKind.MONTHLY]: "Monthly", [ReportTextKind.MID_SEMESTER]: "Mid Semester", [ReportTextKind.SEMESTER]: "Semester" };

export enum ReportTextField {
  FOCUS = "focus",
  HIGHLIGHT = "highlight",
  ACCOMPLISHMENTS = "accomplishments",
  AREAS_OF_GROWTH = "areas_of_growth",
  GOALS_NEXT_MONTH = "goals_next_month",
  CLASSROOM_SUPPORT = "classroom_support",
  PARENTAL_SUPPORT = "parental_support",
  CLOSING = "closing",
}

export const REPORT_TEXT_FIELD_LABEL: Record<ReportTextField, string> = {
  [ReportTextField.FOCUS]: "Learning Focus",
  [ReportTextField.HIGHLIGHT]: "Highlight",
  [ReportTextField.ACCOMPLISHMENTS]: "Accomplishments",
  [ReportTextField.AREAS_OF_GROWTH]: "Areas of Growth",
  [ReportTextField.GOALS_NEXT_MONTH]: "Goals for Next Month",
  [ReportTextField.CLASSROOM_SUPPORT]: "Classroom Support",
  [ReportTextField.PARENTAL_SUPPORT]: "Parental Support",
  [ReportTextField.CLOSING]: "Closing Line",
};

export type ReportTextPart = { field: ReportTextField; leveled: boolean; perSubject: boolean };

export const REPORT_TEXT_PARTS: Record<ReportTextKind, ReportTextPart[]> = {
  [ReportTextKind.MONTHLY]: [
    { field: ReportTextField.FOCUS, leveled: false, perSubject: true },
    { field: ReportTextField.HIGHLIGHT, leveled: true, perSubject: true },
    { field: ReportTextField.AREAS_OF_GROWTH, leveled: false, perSubject: false },
    { field: ReportTextField.GOALS_NEXT_MONTH, leveled: false, perSubject: false },
    { field: ReportTextField.CLASSROOM_SUPPORT, leveled: false, perSubject: false },
    { field: ReportTextField.PARENTAL_SUPPORT, leveled: false, perSubject: false },
    { field: ReportTextField.CLOSING, leveled: false, perSubject: false },
  ],
  [ReportTextKind.MID_SEMESTER]: [
    { field: ReportTextField.FOCUS, leveled: false, perSubject: true },
    { field: ReportTextField.ACCOMPLISHMENTS, leveled: false, perSubject: true },
    { field: ReportTextField.AREAS_OF_GROWTH, leveled: false, perSubject: true },
    { field: ReportTextField.CLASSROOM_SUPPORT, leveled: false, perSubject: true },
    { field: ReportTextField.PARENTAL_SUPPORT, leveled: false, perSubject: true },
    { field: ReportTextField.CLOSING, leveled: false, perSubject: true },
  ],
  [ReportTextKind.SEMESTER]: [
    { field: ReportTextField.FOCUS, leveled: false, perSubject: true },
    { field: ReportTextField.ACCOMPLISHMENTS, leveled: false, perSubject: true },
    { field: ReportTextField.AREAS_OF_GROWTH, leveled: false, perSubject: true },
    { field: ReportTextField.CLASSROOM_SUPPORT, leveled: false, perSubject: true },
    { field: ReportTextField.PARENTAL_SUPPORT, leveled: false, perSubject: true },
    { field: ReportTextField.CLOSING, leveled: false, perSubject: true },
  ],
};

export const LEVEL_TEXT_TITLE: Record<number, LevelTextText> = { 1: LevelTextText.LEVEL_ONE, 2: LevelTextText.LEVEL_TWO, 3: LevelTextText.LEVEL_THREE };

export enum ClassReportStage {
  COORDINATOR = "coordinator",
  DIRECTOR = "director",
}

export enum ClassReportCommand {
  APPROVE = "APPROVE",
  REQUEST_REVISION = "REQUEST_REVISION",
}

export enum ReportHomeroomField {
  AREAS_OF_GROWTH = "areas_of_growth",
  GOALS_NEXT_MONTH = "goals_next_month",
  CLASSROOM_SUPPORT = "classroom_support",
  PARENTAL_SUPPORT = "parental_support",
  CLOSING = "closing",
}

export const REPORT_LEVELS = [1, 2, 3] as const;

export const SCALE_LEVEL_NAMES: Record<ReportScale, readonly [string, string, string]> = {
  [ReportScale.EXPLORING]: ["Exploring", "Emerging", "Thriving"],
  [ReportScale.BEGINNER]: ["Beginner", "Developing", "Achieved"],
};

export const PROGRESS_LABEL: Record<ReportProgress, string> = {
  [ReportProgress.EMPTY]: "Not Started",
  [ReportProgress.PARTIAL]: "In Progress",
  [ReportProgress.DONE]: "Done",
};

export const STATUS_LABEL: Record<ClassReportStatus, string> = {
  [ClassReportStatus.DRAFT]: "Draft",
  [ClassReportStatus.COORDINATOR_REVIEW]: "Coordinator Review",
  [ClassReportStatus.REVISION_REQUESTED]: "Revision Requested",
  [ClassReportStatus.DIRECTOR_REVIEW]: "Principal Review",
  [ClassReportStatus.APPROVED]: "Approved",
};

export enum ReportSubjectsText {
  FROM_CENTRAL = "The subjects of this grade are set in Central, in Master Data, Academic, Grades. Only the scale of each is chosen here.",
  TITLE = "Report Subjects",
  LOADING = "Loading the grades...",
  FAILED = "The grades could not be loaded.",
  GRADE = "Grade",
  CAPTION = "Subjects of the grade",
  SUBJECT = "Subject",
  IN_REPORT = "In Report",
  SCALE = "Scale",
  NO_GRADES = "There is no grade to set yet.",
  NO_SUBJECTS = "No subject is known yet. A subject appears once a teacher is assigned to it in Central.",
  SAVE = "Save",
  SAVED = "Saved.",
  SAVE_FAILED = "It could not be saved.",
  CANCEL = "Cancel",
  EDITING = "Setting the subjects of the grade",
  SUBJECTS_TITLE = "Subjects",
  MERGE = "Merge Subject",
  MERGE_TITLE = "Merge Subject",
  MERGE_INTO = "Merge Into",
  MERGE_CONFIRM = "Merge",
  MERGE_PICK = "Choose the subject that stays.",
  MERGE_FAILED = "The subjects could not be merged.",
  MERGED = "Merged.",
  MERGE_INTO_WORD = "will be merged into",
  MERGE_WARNING = "Its reports, grades and teacher assignments move to the subject that stays. This cannot be undone.",
  HINT = "A subject chosen here is in the monthly report of every class of the grade. Homeroom writes a subject that has no subject teacher in the class.",
}

// A scale is named once; its levels are shown one to a line wherever they are listed.
export const SCALE_LABEL: Record<ReportScale, string> = {
  [ReportScale.EXPLORING]: "Exploring Scale",
  [ReportScale.BEGINNER]: "Beginner Scale",
};

export enum ReportSheetText {
  TITLE = "Monthly Report",
  LEVELS = "KINDERGARTEN | ELEMENTARY | JUNIOR HIGH",
  SUBJECT = "Subject",
  ABOUT = "About this report",
  ACTIONS = "Actions on the sheet",
  PRINT = "Print",
  DOWNLOAD = "Download PDF",
  BACK = "Back to Report",
  VIEW = "View Sheet",
  STUDENT = "Student",
  CLASS = "Class",
  MONTH = "Month",
  STATUS = "Status",
  LOADING = "Loading the sheet...",
  FAILED = "The sheet could not be loaded.",
  FOOTER = "Confidential: written for the family of",
  DRAFT = "Draft",
}

export const DECISION_LABEL: Record<ClassReportDecision, string> = {
  [ClassReportDecision.SUBMITTED]: "Sent to the coordinator",
  [ClassReportDecision.COORDINATOR_APPROVED]: "Approved by the coordinator",
  [ClassReportDecision.COORDINATOR_REVISION_REQUESTED]: "Sent back by the coordinator",
  [ClassReportDecision.DIRECTOR_APPROVED]: "Approved by the principal",
  [ClassReportDecision.DIRECTOR_REVISION_REQUESTED]: "Sent back by the principal",
};

// The page where the staff look at a report as the family sees it.
export enum GuardianPreviewText {
  TITLE = "Guardian View",
  ABOUT = "About this view",
  NOTE = "This is how the family sees the report once it is shared.",
  BACK = "Back to Report",
  ACTIONS = "Actions on the view",
  LOADING = "Loading the view...",
  FAILED = "The view could not be loaded.",
  FRAME = "Mid Semester report as the family sees it",
}

export enum ReportReviewText {
  VIEW_GUARDIAN = "View as Guardian",
  SEND = "Send to Coordinator",
  NOT_DONE_ONE = "1 student is not done yet",
  NOT_DONE_MANY = "students are not done yet",
  SEE_MISSING = "Click to see what is missing.",
  NOT_READY_TITLE = "Not Ready Yet",
  NOT_READY_INTRO = "The report can be sent once every student is done in every subject and in the parts of the homeroom teacher. Still to write:",
  NOT_READY_FAILED = "What is missing could not be loaded.",
  REGION = "Review of the report",
  VIEW = "View",
  APPROVE = "Approve",
  REQUEST_REVISION = "Request Revision",
  APPROVE_TITLE = "Approve This Report",
  APPROVE_MESSAGE = "The report of the whole class for this month goes on, and its words cannot be changed until it is sent back.",
  SEND_TITLE = "Send to the Coordinator",
  SEND_MESSAGE = "The report of the whole class for this month is locked while it is reviewed.",
  REVISION_TITLE = "Send the Report Back",
  COMMENT_LABEL = "What should change",
  CONFIRM_REVISION = "Send Back",
  CLOSE = "Close",
  DELIVERY = "Delivery to Guardians",
  SEND_NOW = "Send Now",
  RESEND = "Resend",
  SEND_NOW_TITLE = "Send to the Guardians",
  SEND_NOW_MESSAGE = "The report goes to the guardians of every student of the class now, instead of on its day.",
  SENT_DONE = "The report was sent to the guardians.",
  RESENT_DONE = "The notice was sent again.",
  RECEIVE_NOTE = "Guardians get an email, then read the report of their own child in the portal.",
  TRACK_CAPTION = "Where the report is on its way to the guardians",
  WAITING_COORDINATOR = "Waiting for the Coordinator",
  WAITING_PRINCIPAL = "Waiting for the Principal",
  REVISION = "Revision requested",
  NOT_SENT_FOR_REVIEW = "Not sent for review yet",
  TRAIL = "Review Trail",
  TRAIL_NONE = "The report has not been sent yet.",
  LOCKED = "This report is with the reviewers, so it cannot be changed now.",
  REFUSED = "It could not be done.",
  CONFLICT = "The report changed. It has been loaded again.",
}

export enum ReportSubTabLabel {
  OVERVIEW = "Overview",
  MONTHLY = "Monthly",
  NAVIGATION = "Monthly report sections",
}

export enum ReportProgressText {
  LOADING = "Loading the progress of the class...",
  FAILED = "The progress of the class could not be loaded.",
  NO_REPORTS = "No monthly report has been written for this class yet.",
  MONTH = "Month",
  STUDENTS_DONE = "Students Done",
  SUBJECTS_DONE = "Subjects Done",
  STATUS = "Status",
  OF = "of",
  DISTRIBUTION = "Level Distribution",
  DISTRIBUTION_NOTE = "How many students stand at each level of a subject this month, from the objectives marked.",
  TREND = "Trend",
  TREND_NOTE = "The mean level of the class in each subject, month by month.",
  TREND_LABEL = "Mean level of the class by subject and month",
  LEVEL = "Level",
  NOT_MARKED = "Not marked",
  STUDENT_UNIT = "students",
  ATTENTION = "Needs Attention",
  ATTENTION_NOTE = "Students at the first level in several subjects this month.",
  ATTENTION_NONE = "No student stands at the first level in several subjects.",
  SUBJECTS_AT_FIRST = "Subjects at the First Level",
  SUBJECTS_LIST_TITLE = "Subjects",
  SUBJECTS_LIST_LABEL = "Subjects at the first level of",
  LEGEND = "Subjects shown",
  NO_POINTS = "No subject has a level marked yet.",
  AVERAGE = "Mean",
}

export enum ClassReportText {
  HOMEROOM_PARTS = "Homeroom Parts",
  PHOTOS = "Highlights of This Month",
  PHOTOS_NONE = "No photo has been added yet.",
  PHOTOS_LIST = "Photos of the highlights of the month",
  PHOTO_MAIN = "Main",
  PHOTO_MAKE_MAIN = "Make Main",
  PHOTO_REMOVE = "Remove Photo",
  PHOTO_REMOVE_TITLE = "Remove Photo?",
  PHOTO_REMOVE_MESSAGE = "The photo is deleted for good. This cannot be undone.",
  PHOTO_ADDED = "Photo added.",
  PHOTO_REMOVED = "Photo removed.",
  PHOTO_FULL = "The student has the most photos. Remove one to add another.",
  PHOTO_COUNT_ERROR = "A student may have 7 photos at most.",
  PHOTO_NOTE = "The main photo is marked, and is shown larger on the report. The first one you add is the main one.",
  OVERVIEW_TITLE = "Overview",
  STUDENT = "Student",
  HOMEROOM = "Homeroom",
  PREVIOUS_MONTH = "Previous Month",
  NEXT_MONTH = "Next Month",
  MONTH = "Month",
  LOADING = "Loading the monthly report...",
  FAILED = "The monthly report could not be loaded.",
  NO_STUDENTS = "This class has no active students.",
  NO_SUBJECTS = "No subject is set for this class yet.",
  SUBJECT_TITLE = "Learning Focus and Objectives",
  LEARNING_FOCUS = "Learning Focus",
  OBJECTIVES = "Learning Objectives",
  OBJECTIVE = "Objective",
  ADD_OBJECTIVE = "Add Objective",
  REMOVE_OBJECTIVE = "Remove Objective",
  HIGHLIGHT = "Highlights",
  AREAS_OF_GROWTH = "Areas of Growth",
  GOALS_NEXT_MONTH = "Goals for Next Month",
  CLASSROOM_SUPPORT = "Classroom Support",
  PARENTAL_SUPPORT = "Parental Support",
  CLOSING = "Closing Message",
  SAVE = "Save",
  CANCEL = "Cancel",
  CLOSE = "Close",
  SAVED = "Saved.",
  SAVE_FAILED = "It could not be saved.",
  CONFLICT = "Someone saved this first. Reload and try again.",
  NO_OBJECTIVES = "The teacher of this subject has not written the objectives yet.",
  WRITTEN_BY = "Written by",
  MONTHS = "Months",
  STUDENTS = "Students",
  SECTIONS = "Sections",
  SUBJECTS = "Subjects",
  SUBJECTS_CAPTION = "Subjects of the report",
  SCALE = "Scale",
  NOT_WRITTEN = "Not written yet.",
  NOT_MARKED = "Not marked yet.",
  WRITTEN_BY_HOMEROOM = "Written by the homeroom teacher.",
  EDIT = "Edit Section",
  EDITING = "Editing this section",
  BACK = "Back to Overview",
  OPEN = "Open",
  FOCUS_SAVED = "Learning Focus and Objectives",
  SUBJECTS_HINT = "Each subject is written inside the report of every student, by the teachers named on its card. Its link opens the first student still to write it.",
  WRITE_FOR = "Write for",
  OPEN_FOR = "Open",
  LINK_TITLE = "Opens the report of",
  LEVEL = "Level",
  NO_REPORT = "No report",
  EDITING_NOTE = "Learning Focus and Objectives are the same for every student of the class.",
}

// The pillars of the philosophy of the school, in the order the Mid Semester report has them.
export enum ReportPillar {
  ARTISTIC_ABILITY = "ARTISTIC_ABILITY",
  PRACTICAL_SKILLS = "PRACTICAL_SKILLS",
  PASSION = "PASSION",
  INTELLECT = "INTELLECT",
  NATURALISTIC_ABILITY = "NATURALISTIC_ABILITY",
  EXCELLENCE = "EXCELLENCE",
  SOCIAL_RESPONSIBILITY = "SOCIAL_RESPONSIBILITY",
  SPIRITUAL_WELL_BEING = "SPIRITUAL_WELL_BEING",
}

// What a subject that is under no pillar is grouped under.
export const NO_PILLAR_LABEL = "Other Subjects";
// The groups a teacher sees first: what they write, then what the homeroom teachers hold.
export const YOURS_LABEL = "Yours";
export const HOMEROOM_GROUP_LABEL = "Held by Homeroom";
export const HOMEROOM_BADGE = "Homeroom";

export const PILLAR_LABEL: Record<ReportPillar, string> = {
  [ReportPillar.ARTISTIC_ABILITY]: "Artistic Ability",
  [ReportPillar.PRACTICAL_SKILLS]: "Practical Skills",
  [ReportPillar.PASSION]: "Passion",
  [ReportPillar.INTELLECT]: "Intellect",
  [ReportPillar.NATURALISTIC_ABILITY]: "Naturalistic Ability",
  [ReportPillar.EXCELLENCE]: "Excellence",
  [ReportPillar.SOCIAL_RESPONSIBILITY]: "Social Responsibility",
  [ReportPillar.SPIRITUAL_WELL_BEING]: "Spiritual Well-Being",
};

// What the teacher says of a student in an activity, in the order of the report; the first four count for it to be done.
export enum MidTextField {
  ACCOMPLISHMENTS = "accomplishments",
  AREAS_OF_GROWTH = "areas_of_growth",
  CLASSROOM_SUPPORT = "classroom_support",
  PARENTAL_SUPPORT = "parental_support",
  CLOSING = "closing",
}

export const MID_REQUIRED_TEXTS: readonly MidTextField[] = [MidTextField.ACCOMPLISHMENTS, MidTextField.AREAS_OF_GROWTH, MidTextField.CLASSROOM_SUPPORT, MidTextField.PARENTAL_SUPPORT];

// Why a student is on the list of the Overview that needs a look.
export enum AttentionKind {
  LOW_LEVEL = "LOW_LEVEL",
  ABSENCE = "ABSENCE",
  MTSS = "MTSS",
}

export enum AttentionText {
  TITLE = "Needs Attention",
  NONE = "No student needs attention now.",
  FAILED = "The students who need attention could not be loaded.",
  LOADING = "Loading the students who need attention",
  LOW_LEVEL = "Low Level",
  ABSENCE = "Unexcused Absences",
  MTSS = "Active Interventions",
  HINT = "Students at the first level in several subjects, with several unexcused absences in the last 30 days, or with an intervention going.",
  OPEN = "Open",
}

export enum ReportsOverviewText {
  NONE = "No report is running for this class now.",
  ALL_DONE = "All students are done.",
  OF = "of",
  STUDENTS_DONE = "students done",
  SENDS_ON = "Sends on",
  SENT = "Sent",
  NOT_DONE_TITLE = "Not done yet",
  STILL_TO_WRITE = "Still to write",
  OPENS_FIRST = "Opens the first student without",
  MISSING = "Missing",
  OPEN = "Open",
  MONTHLY = "Monthly Report",
}

export enum MidReportText {
  TITLE = "Mid Semester Report",
  DOWNLOAD = "Download PDF",
  LOADING = "Loading the report...",
  FAILED = "The report could not be loaded.",
  SEMESTERS = "Semesters",
  SEMESTER = "Semester",
  MID = "Mid Semester",
  NO_SEMESTER = "There is no semester with a mid semester date yet.",
  NO_SEMESTER_FULL = "There is no semester in the academic year of this class yet.",
  NO_ACTIVITIES = "No subject is under a pillar for this class yet. A subject is placed under a pillar in Central.",
  ACTIVITIES = "Activities",
  FOCUS_BADGE = "Learning Focus",
  ACTIVITIES_HINT = "Each activity is written inside the report of every student, by the teachers named on its card. Its link opens the first student still to write it.",
  LEARNING_FOCUS = "Learning Focus",
  FOCUS_NOTE = "The learning focus is the same for every student of the class.",
  ACCOMPLISHMENTS = "Accomplishments",
  AREAS_OF_GROWTH = "Areas of Growth",
  CLASSROOM_SUPPORT = "Classroom Support",
  PARENTAL_SUPPORT = "Parental Support",
  CLOSING = "Closing Line",
  GALLERY = "Gallery",
  PHOTO_ADD = "Add Photo",
  PHOTO_NONE = "No photo yet.",
  PHOTO_FULL = "The gallery has the most photos.",
  PHOTO_REMOVE = "Remove Photo",
  PHOTO_REMOVE_TITLE = "Remove This Photo?",
  PHOTO_REMOVE_MESSAGE = "The photo is taken out of the gallery of this activity.",
  PHOTO_ADDED = "Photo added.",
  PHOTO_REMOVED = "Photo removed.",
  WRITTEN_BY = "Written by",
  EDIT = "Edit Section",
  SAVED = "Saved.",
  SAVE_FAILED = "It could not be saved.",
  CONFLICT = "Someone changed this meanwhile. It was loaded again.",
  NOT_WRITTEN = "Not written yet.",
  STUDENTS = "Students",
  STUDENT = "Student",
  STATUS = "Status",
  EDITING = "Writing the activity",
  PHOTO_REPLACE = "Replace Photo",
  CANCEL = "Cancel",
  SAVE = "Save",
  LOCKED = "The report is with the reviewers and cannot be changed.",
}

// The vaccines the school asks for, as Central names them, with what the checklist calls each.
export enum Vaccine {
  POLIO = "POLIO",
  DPT = "DPT",
  MEASLES = "MEASLES",
  HEPATITIS_B = "HEPATITIS_B",
  BCG = "BCG",
  MMR = "MMR",
  COVID_1 = "COVID_1",
  COVID_2 = "COVID_2",
}

export const VACCINE_LABEL: Record<Vaccine, string> = {
  [Vaccine.POLIO]: "Polio",
  [Vaccine.DPT]: "DPT",
  [Vaccine.MEASLES]: "Measles",
  [Vaccine.HEPATITIS_B]: "Hepatitis B",
  [Vaccine.BCG]: "BCG",
  [Vaccine.MMR]: "MMR",
  [Vaccine.COVID_1]: "Covid-19 Vaccine 1",
  [Vaccine.COVID_2]: "Covid-19 Vaccine 2",
};

// The page that shows the PDF of the report of a student before it is kept.
// The words of the sheet of the Mid Semester and the Semester report in the page, as the PDF has them.
export enum SheetPageText {
  PROFILE = "Student Profile",
  NAME = "Name:",
  BIRTH = "Date of Birth",
  FATHER = "Father's Name:",
  MOTHER = "Mother's Name:",
  FATHER_CONTACT = "Father's Contact:",
  MOTHER_CONTACT = "Mother's Contact:",
  ADDRESS = "Address:",
  DRAFT = "Draft",
  PHILOSOPHY_TITLE = "Our Philosophy",
  PHILOSOPHY_WORD = "Philosophy",
  PHILOSOPHY_NOTE = "The student report is based on the philosophy of the school. Each aspect of learning is seamlessly integrated with our philosophy.",
  LIFE = "Life @ Millennia WS",
  NO_PHOTO = "No photo yet.",
  HEALTH_INFO = "Info related to health",
  DIET = "Dietary habits and our concerns",
  ATTENDANCE = "Attendance:",
  VACCINATION = "Vaccination checklist",
  NOT_KNOWN = "Not known",
  GALLERY = "Gallery",
  NO_GALLERY = "No photo.",
  MTSS_BASELINE = "Summary of Baseline & Support Plan",
  MTSS_PLAN = "MTSS Plan for this period",
  MTSS_FOUNDATIONAL = "Foundational Skills",
  MTSS_BAND = "Band",
  MTSS_TIER = "MTSS Tier",
  MTSS_FOCUS = "Focus Skill (Gaps)",
  MTSS_CHECK = "Progress Check",
  MTSS_STRATEGIES = "Plan",
  MTSS_GOAL = "Short term goal",
  MTSS_NONE = "No area yet.",
  NEXT_CHECK_IN = "Next Check-In Meeting",
  NOT_SET = "Not set",
  YES = "Yes",
  NO = "No",
  VACCINES = "Vaccines",
}

export enum MidSheetText {
  TITLE = "Mid Semester Report",
  PRINT = "Print",
  DOWNLOAD = "Download PDF",
  BACK = "Back to Report",
  ACTIONS = "Actions on the report",
  FRAME = "Mid Semester report of the student",
  LOADING = "Loading the report...",
  FAILED = "The report could not be loaded.",
}

// The MTSS of the student as the report carries it: made in the Interventions of the class, shown here to look at.
export enum MidMtssText {
  TITLE = "MTSS Snapshot",
  MADE_IN = "Made in the Interventions tab.",
  OPEN = "Open Interventions",
  BASELINE = "Baseline Diagnostic",
  PLAN = "MTSS Plan",
  AREA = "Foundational Skills",
  BAND = "Band",
  TIER = "MTSS Tier",
  FOCUS = "Focus Skill",
  CHECK = "Progress Check",
  STRATEGIES = "Plan",
  GOAL = "Short Term Goal",
  NO_PLAN = "No plan for this period.",
  NEXT_CHECK_IN = "Next Check-In",
  NOT_SET = "Not set",
}

export enum MidHealthText {
  TITLE = "Health",
  FORMAL_PHOTO = "Formal Photo",
  SIGNATURE_PHOTO = "Signature Photo",
  INFO = "Info Related to Health",
  DIET = "Dietary Habits and Our Concerns",
  HEIGHT = "Height",
  WEIGHT = "Weight",
  BMI = "BMI",
  NOT_MEASURED = "Not measured",
  NOT_KNOWN = "Central could not be asked for the measures.",
  MEASURES_NOTE = "The health notes, height, weight and vaccines come from Central. The days away are counted from the attendance of the semester.",
  ATTENDANCE = "Attendance",
  WITH_PERMISSION = "With Permission",
  WITHOUT_PERMISSION = "Without Permission",
  SICK = "Sick",
  VACCINES = "Vaccination Checklist",
  HAD = "Yes",
  NOT_HAD = "No",
}

export enum MidProgress {
  EMPTY = "EMPTY",
  PARTIAL = "PARTIAL",
  DONE = "DONE",
}

// Who writes an activity: its subject teacher in the class, or the homeroom teacher when it has none.
export enum ReportSubjectSource {
  SUBJECT_TEACHER = "SUBJECT_TEACHER",
  HOMEROOM = "HOMEROOM",
}

// The two reports of a semester, written the same way: the one up to the middle of it and the one up to its end.
export enum PeriodKind {
  MID_SEMESTER = "MID_SEMESTER",
  SEMESTER = "SEMESTER",
}

// What differs between them: the word in the address of the API and of the pages, and the name shown.
export const PERIOD_KIND_CONFIG: Record<PeriodKind, { apiSegment: string; routeSegment: string; title: string }> = {
  [PeriodKind.MID_SEMESTER]: { apiSegment: "mid-semester-reports", routeSegment: "mid-semester", title: "Mid Semester" },
  [PeriodKind.SEMESTER]: { apiSegment: "semester-reports", routeSegment: "semester", title: "Semester" },
};

// Why a part is left out when texts are put into a class at once, in the plan and in the answer of the server.
export enum ReportFillSkip {
  ALREADY_WRITTEN = "ALREADY_WRITTEN",
  NO_LEVEL = "NO_LEVEL",
  NO_TEXT = "NO_TEXT",
  TOO_LONG = "TOO_LONG",
  NOT_WRITER = "NOT_WRITER",
  UNKNOWN_STUDENT = "UNKNOWN_STUDENT",
  UNKNOWN_SUBJECT = "UNKNOWN_SUBJECT",
}
