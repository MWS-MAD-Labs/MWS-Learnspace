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

// How far a month is written, as the card of months draws it.
export enum ReportRailStage {
  NONE = "NONE",
  HALF = "HALF",
  FULL = "FULL",
}

// The card that says whose photo is still to add.
export enum PhotosTodoText {
  TITLE = "Photos",
  NOTE = "A photo is still to add for these students.",
  ALL_DONE = "Every student has their photos.",
  OF = "of",
  STUDENTS = "students",
  MISSING = "to add",
  HIGHLIGHTS = "Highlights of This Month",
  FORMAL = "Formal Photo",
  SIGNATURE = "Signature Photo",
  GALLERY = "Gallery",
}

export enum ReportHomeroomField {
  HIGHLIGHTS = "highlights",
  AREAS_OF_GROWTH = "areas_of_growth",
  GOALS_NEXT_MONTH = "goals_next_month",
  CLASSROOM_SUPPORT = "classroom_support",
  PARENTAL_SUPPORT = "parental_support",
  CLOSING = "closing",
}

// The default names of the levels of each subject scale, lowest first; a unit may name its own, sent as `level_names` (`levelNamesOf`).
export const SCALE_LEVEL_NAMES: Record<ReportScale, readonly string[]> = {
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
  TITLE = "Report Setup",
  NAVIGATION = "Parts of the report setup",
  TAB_SUBJECTS = "Subjects",
  TAB_REVIEW_PHASES = "Review Phases",
  TAB_LEVELS = "Levels",
  UNITS = "Units",
  NO_UNITS = "No units yet",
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
  SUBJECTS_TITLE = "Subjects",
  GRADES = "Grades",
  ACTIONS = "Actions",
  SAVE_SUBJECTS = "Save Subjects",
  CANCEL_SUBJECTS = "Cancel Changes",
  ALL_GRADES = "All Grades",
  VARIES = "Varies",
  UNIT_CAPTION = "Subjects of every grade of the unit",
  UNIT_GRADES = "Grades",
  SAVE_UNIT_SCALES = "Save Scales for Every Grade",
  SEARCH = "Search subjects",
  SEARCH_PLACEHOLDER = "Search by subject",
  MERGE = "Merge Subject",
  MERGE_TITLE = "Merge Subject",
  MERGE_INTO = "Merge Into",
  MERGE_CONFIRM = "Merge",
  MERGE_PICK = "Choose the subject that stays.",
  MERGE_FAILED = "The subjects could not be merged.",
  MERGED = "Merged.",
  MERGE_INTO_WORD = "will be merged into",
  MERGE_WARNING = "Its reports, grades and teacher assignments move to the subject that stays. This cannot be undone.",
}

// The parts of the Monthly report of a grade, when it has its own instead of one per subject.
export enum ReportSectionsText {
  TITLE = "Monthly Sections",
  ADD = "Add Section",
  CAPTION = "Sections of the Monthly report of the grade",
  NONE = "No sections: every subject is its own part of the Monthly report.",
  SOME = "The Monthly report has these parts, in this order. A subject outside every section is not in its learning objectives.",
  SECTION = "Section",
  COVERS = "Covers",
  SCALE = "Scale",
  ACTIONS = "Actions",
  HOMEROOM = "Homeroom",
  COVERS_TITLE = "Subjects Covered",
  EDIT = "Edit Section",
  MOVE_UP = "Move Up",
  MOVE_DOWN = "Move Down",
  REMOVE = "Remove Section",
  ADD_TITLE = "Add Section",
  EDIT_TITLE = "Edit Section",
  NAME = "Name",
  SUBJECTS = "Subjects Covered",
  SUBJECT = "Subject",
  PILLAR = "Pillar",
  COVERED = "Covered",
  COVERED_COUNT = "covered",
  SEARCH = "Search subjects",
  SEARCH_PLACEHOLDER = "Search by subject or pillar",
  NO_MATCH = "No subject matches the search.",
  SUBJECTS_HINT = "Their teachers write the section. With none, the homeroom teachers write it.",
  SAVE = "Save",
  CANCEL = "Cancel",
  SAVED = "Section saved.",
  REMOVED = "Section removed.",
  FAILED = "The section could not be saved.",
  REMOVE_TITLE = "Remove Section",
  REMOVE_MESSAGE = "The section leaves the Monthly report of the grade from the next report on. Reports already made keep it.",
  REMOVE_CONFIRM = "Remove",
  NAME_TAKEN = "Another section of this grade has this name.",
}

// The levels of each subject scale of a unit: what a subject is marked on at each objective of the monthly report.
export enum SubjectScaleText {
  TITLE = "Subject Scales",
  SCALE = "Scale",
  SCALE_LABEL = "Subject Scale of the Levels",
  APPLIES = "Changes apply to reports still being written. An approved report keeps the names it was approved with.",
  LEVELS = "levels",
  ADD = "Add Scale Level",
  REMOVE = "Remove Scale Level",
  SAVE = "Save Subject Scale",
  SAVED = "Subject scale saved",
  FAILED = "The subject scale could not be saved",
}

// What a change to the setup of the reports does, said before it is saved.
export enum ReportSetupConfirmText {
  SUBJECTS_TITLE = "Save Subjects?",
  SUBJECTS_CHANGED = "subjects change in",
  SUBJECT_CHANGED = "subject changes in",
  SUBJECTS_EFFECT = "Reports opened from now on follow this. A report already open keeps the scale each of its subjects had.",
  UNIT_TITLE = "Save Scales for Every Grade?",
  UNIT_EFFECT = "Every grade of the unit that has the subject takes the new scale. A report already open keeps the scale each of its subjects had.",
  CHAIN_TITLE = "Save Review Phases?",
  CHAIN_OF = "reports of",
  CHAIN_REVIEWED = "are reviewed in",
  CHAIN_PHASES = "phases.",
  CHAIN_PHASE = "phase.",
  PROGRAM_OF = "documents of",
  PROGRAM_EFFECT = "Those under review now go on from the first phase that changed, and the approvals from there on are cleared.",
  WEEKLY_OF = "of",
  WEEKLY_REVIEWED = "is reviewed by the reviewers you picked. One of them is enough to approve a week, and the weeks waiting now go to them.",
  CHAIN_EFFECT = "Reports under review now go on from the first phase that changed, and the approvals from there on are cleared.",
  CHAIN_FROM = "From",
  CHAIN_PERIOD_EFFECT = "Reports of these periods under review now go on from the first phase that changed, and the approvals from there on are cleared. Earlier periods keep their phases.",
  REMOVE_VERSION_TITLE = "Remove These Phases?",
  REMOVE_VERSION_BACK = "and later go back to the phases from",
  REMOVE_VERSION_NONE = "and later have no review phases until new ones are set.",
  REMOVE = "Remove",
  LEVELS_TITLE = "Save Levels?",
  SCALE_TITLE = "Save Subject Scale?",
  ADDED = "Added",
  REMOVED = "Removed",
  RENAMED = "Renamed",
  RENAMED_TO = "to",
  SAVE = "Save",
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
  BACK = "Back to Report",
  ACTIONS = "Actions on the view",
  LOADING = "Loading the view...",
  FAILED = "The view could not be loaded.",
  FRAME = "Mid Semester report as the family sees it",
}

export enum ReportReviewText {
  VIEW_GUARDIAN = "View as Guardian",
  DELIVERY = "Delivery to Guardians",
  SEND_NOW = "Send Now",
  RESEND = "Resend",
  SEND_NOW_TITLE = "Send to the Guardians",
  SEND_NOW_MESSAGE = "The report goes to the guardians of every student of the class now, instead of on its day.",
  SENT_DONE = "The report was sent to the guardians.",
  SENT_WITH_FAILURES = "The report was shared, but some guardian emails could not be sent. Check the Email Notice step and try Resend.",
  SENT_PORTAL_CLOSED = "The report was shared. Guardian emails will be sent when the family portal opens.",
  RESENT_DONE = "The notice was sent again.",
  RESENT_WITH_FAILURES = "The notice was retried, but some guardian emails still could not be sent.",
  RECEIVE_NOTE = "Guardians get an email, then read the report of their own child in the portal.",
  TRACK_CAPTION = "Where the report is on its way to the guardians",
  WAITING_COORDINATOR = "Waiting for the Coordinator",
  WAITING_PRINCIPAL = "Waiting for the Principal",
  REVISION = "Revision requested",
  NOT_SENT_FOR_REVIEW = "Not sent for review yet",
  TRAIL = "Review Trail",
  TRAIL_NONE = "The report has not been sent yet.",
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
  LEVEL_LOWEST = "Lowest level",
  LEVEL_MIDDLE = "Middle levels",
  LEVEL_TOP = "Top level",
  STUDENT_UNIT = "students",
  ATTENTION = "Needs Attention",
  LEGEND = "Subjects shown",
  NO_POINTS = "No subject has a level marked yet.",
  AVERAGE = "Mean",
}

export enum ClassReportText {
  REPORT = "Report",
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
  FOCUS_SAVED = "Focus Saved",
  FOCUS_NOT_SAVED = "Focus Not Saved",
  SUBJECTS_HINT = "Every subject is written in the Narrative tab by the teachers named on its card. Student reports display its objectives and levels after approval.",
  WRITE_IN_NARRATIVE = "Write in Narrative",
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
  STUDENT_ONE = "student",
  STUDENT_MANY = "students",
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
  MONTHLY_SHORT = "Monthly",
  MID_SHORT = "Mid Semester",
  SEMESTER_SHORT = "Semester",
  CHOICE_LEGEND = "Report shown",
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
  FOCUS_BADGE = "Focus Saved",
  FOCUS_BADGE_NOT = "Focus Not Saved",
  ACTIVITIES_HINT = "The words of every activity are written in the Narrative tab by the teachers named on its card. Activity photos are added in the Narrative view, in the card of each subject.",
  LEARNING_FOCUS = "Learning Focus",
  FOCUS_NOTE = "The learning focus is the same for every student of the class.",
  ACCOMPLISHMENTS = "Accomplishments",
  AREAS_OF_GROWTH = "Areas of Growth",
  CLASSROOM_SUPPORT = "Classroom Support",
  PARENTAL_SUPPORT = "Parental Support",
  CLOSING = "Closing Line",
  GALLERY = "Gallery",
  EXCELLENCE = "Excellence",
  PHOTO_ADD = "Add Photo",
  PHOTO_NONE = "No photo yet.",
  PHOTO_FULL = "A student has at most 6 gallery photos.",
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
  MEASURES_NOTE = "The days away are counted from the attendance of the semester.",
  ATTENDANCE = "Attendance",
  WITH_PERMISSION = "With Permission",
  WITHOUT_PERMISSION = "Without Permission",
  SICK = "Sick",
  VACCINES = "Vaccination Checklist",
  HAD = "Yes",
  NOT_HAD = "No",
  MEASURE = "Measure",
  THIS_REPORT = "This Report",
  HEIGHT_CHANGE = "Height Change",
  WEIGHT_CHANGE = "Weight Change",
  TABLE_CAPTION = "Height and weight in every report of the school year",
  MEASURE_ERROR = "Enter a number above 0 and at most",
  REFRESH = "Refresh From Central",
  REFRESH_TITLE = "Refresh From Central",
  REFRESH_MESSAGE = "Replace this report's health snapshot with the current data from Central?",
  REFRESHED = "Health taken again from Central",
  KEPT_NOTE = "The report keeps the health snapshot it read from Central. Health changes must be made in Central.",
  CENTRAL_UPDATED = "Central data updated",
  MID_COLUMN = "Mid Semester",
  FAILED = "The health could not be refreshed.",
  SEMESTER_COLUMN = "Semester",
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


// Where one report of a class stands in the tracker of every class, as one badge.
export enum TrackerState {
  NOT_STARTED = "NOT_STARTED",
  WRITING = "WRITING",
  REVISION = "REVISION",
  EDITOR_REVIEW = "EDITOR_REVIEW",
  SIGN_OFF = "SIGN_OFF",
  APPROVED = "APPROVED",
  SEND_FAILED = "SEND_FAILED",
  SENT = "SENT",
}

// What a waiting report asks of a person, and who a report waits for; the values of the server.
export enum WaitingAct {
  REVIEW = "REVIEW",
  SIGN_OFF = "SIGN_OFF",
  REVISE = "REVISE",
}
export enum WaitingRole {
  HOMEROOM = "HOMEROOM",
  SUBJECT_TEACHER = "SUBJECT_TEACHER",
  EDITOR = "EDITOR",
  PRINCIPAL = "PRINCIPAL",
  SE_TEACHER = "SE_TEACHER",
  REVIEWER = "REVIEWER",
  REPORT_SETUP = "REPORT_SETUP",
}

export enum TrackerDecision {
  SUBMITTED = "SUBMITTED",
  APPROVED = "APPROVED",
  REVISION_REQUESTED = "REVISION_REQUESTED",
  WITHDRAWN = "WITHDRAWN",
  RETURNED_TO_DRAFT = "RETURNED_TO_DRAFT",
}

// The words of the list of what waits for the person, on Reports and the Dashboard.
export enum WaitingReportsText {
  TITLE = "Waiting for You",
  REPORT = "Report",
  SENT = "sent",
  REVIEWED = "reviewed",
  SENT_BACK = "sent back",
  POINT_ONE = "point to revise",
  POINT_MANY = "points to revise",
  REVISION = "Revision Requested",
  WEEK = "Week",
  EDITOR = "Editor Review",
  SIGN_OFF = "Principal Sign-off",
  REVIEW = "Review",
  OPEN = "Open",
}

export enum ReportTrackerText {
  TITLE = "Reports",
  DRAFT = "Draft",
  REVIEW = "Review",
  SIGN_OFF = "Sign-off",
  WAITING_COLUMN = "Waiting For",
  SUBMITTED = "Submitted",
  SUBMITTED_LATE = "Submitted Late",
  SECTIONS = "sections",
  CARDS = "cards",
  IN_REVIEW = "In Review",
  REVISION = "Revision",
  ROUND_ONE = "round",
  ROUND_MANY = "rounds",
  ROUND = "Round",
  WAITING = "Waiting",
  SIGNED_OFF = "Signed Off",
  APPROVED = "Approved",
  SCHEDULED = "Scheduled",
  SEND_FAILED = "Send Failed",
  YOU = "You",
  EVENT_SUBMITTED = "Submitted",
  EVENT_SUBMITTED_LATE = "Submitted late",
  EVENT_AGAIN = "Sent again",
  EVENT_APPROVED = "Approved",
  EVENT_REVISION = "Revision requested",
  EVENT_WITHDRAWN = "Pulled back",
  EVENT_RETURNED = "Returned to draft",
  EVENT_POINT = "point",
  EVENT_POINTS = "points",
  DUE = "due",
  SELECTED = "selected",
  SIGN_OFF_SELECTED = "Sign Off Selected",
  OPEN_SETUP = "Open Report Setup",
  GAP_NO_PHASES = "has no reviewers for the",
  GAP_NO_SIGN_OFF = "has nobody to sign off the",
  GAP_NO_REVIEWER_LEFT = "has a class whose reviewers all teach it for the",
  GAP_REPORT = "report.",
  GAP_ONE = "report is waiting and cannot be approved yet.",
  GAP_MANY = "reports are waiting and cannot be approved yet.",
  NO_UNIT = "A class without a unit",
  GAP_NO_REVIEWER_LEFT_IEP = "has a student whose reviewers all support them for the",
  NO_UNIT_IEP = "A student without a unit",
  CAPTION = "Where each report of each class stands",
  CLASS = "Class",
  HOMEROOM = "Homeroom",
  MONTHLY = "Monthly",
  MID = "Mid",
  STATUS = "Status",
  ALL_STATUSES = "All Statuses",
  WAITING_FOR_ME = "Waiting for Me",
  MONTH = "Month",
  PREVIOUS_MONTH = "Previous Month",
  NEXT_MONTH = "Next Month",
  SENT = "Sent",
  NOT_STARTED = "Not Started",
  OF = "of",
  WAITING_FOR = "Waiting for",
  NO_REVIEW_PHASES_TIP = "No review phases set",
  NO_SIGN_OFF_TIP = "Nobody set to sign off",
  NO_REVIEWER_LEFT_TIP = "No reviewer left: every reviewer of this phase teaches the class",
  SENDS_ON = "Sends on",
  NOTHING = "No classes to track.",
  NO_REVIEWER_LEFT_IEP_TIP = "No reviewer left: every reviewer of this phase supports the student",
  TAB_GENERAL = "General",
  TAB_IEP = "IEP",
  TABS = "Kinds of reports",
  STUDENT = "Student",
  SE_TEACHER = "SE Teacher",
  SE_TEACHERS = "SE Teachers of",
  KIND = "Report",
  WEEK = "Week",
  CAPTION_IEP = "Where the IEP report of each student stands",
  NOTHING_IEP = "No students to track.",
  FAILED_IEP = "Could not load the IEP reports.",
  HELD = "Held",
  FAILED = "Could not load the reports of the classes.",
  LOADING = "Loading reports",
  SELECT = "Select",
  APPROVE_SELECTED = "Approve Selected",
  SELECT_ALL = "Select All",
  CONFIRM_TITLE = "Approve Narratives",
  CONFIRM_ONE = "narrative will be approved and put into the reports of its students. One that is not ready stays as it is, with the reason.",
  CONFIRM_MANY = "narratives will be approved and put into the reports of their students. One that is not ready stays as it is, with the reason.",
  APPROVE = "Approve",
  APPROVED_ONE = "narrative approved",
  APPROVED_MANY = "narratives approved",
  NOT_APPROVED_ONE = "narrative was not approved",
  NOT_APPROVED_MANY = "narratives were not approved",
  APPROVE_FAILED = "The narratives could not be approved",
  NOT_APPROVED = "Not approved",
}

// The words of the class page of a monthly report: the row of controls, the tables, and the cards beside them.
// The sections of the page of a student that hold the formal and the signature photo of a Mid Semester or Semester report.
export enum MidPhotoSection {
  FORMAL = "mid-formal-photo",
  SIGNATURE = "mid-signature-photo",
}

// Which photos of a Mid Semester or Semester student are shown together in the narrative: the formal and signature photo (Photos), the gallery of one
// activity (its subject), or the photo of one event (its Excellence card).
export enum MidPhotoPart {
  MAIN = "MAIN",
  FORMAL = "FORMAL",
  SIGNATURE = "SIGNATURE",
  ACTIVITY = "ACTIVITY",
  EVENT = "EVENT",
}

// The two looks of a report tab: the narrative its teachers write, and the report of each student.
export enum ReportView {
  NARRATIVE = "narrative",
  REPORT = "report",
}

export const REPORT_VIEW_LABEL: Record<ReportView, string> = { [ReportView.NARRATIVE]: "Narrative", [ReportView.REPORT]: "Report" };

export enum MonthlyPageText {
  VIEW = "View",
  NIS = "NIS",
  STATUS = "Status",
  MONTH = "Month",
  PREVIOUS_MONTH = "Previous Month",
  NEXT_MONTH = "Next Month",
  STUDENTS_DONE = "students done",
  OF = "of",
  SENDS_ON = "Sends on",
  SENT_ON = "Sent",
  GUARDIAN_VIEW = "Guardian View",
  SEND = "Send",
  REVISE = "Revise",
  APPROVE = "Approve",
  STUDENTS_CAPTION = "What is written for each student",
  SHOWN = "students shown",
  ALL_STUDENTS = "All Students",
  FEWER_STUDENTS = "Fewer Students",
  REPORT_PANEL = "The report",
  NARRATIVE = "Narrative",
  HIGHLIGHTS = "Highlights of This Month",
  NARRATIVE_APPROVED = "Approved",
  NARRATIVE_REVIEW = "Editor Review",
  NARRATIVE_REVISION = "Revision Requested",
  NARRATIVE_WRITING = "Writing",
  NARRATIVE_NOT_STARTED = "Not Started",
  NO_PHOTO = "No Photo",
  PHOTOS_FIRST = "Every student needs a highlight photo before it is sent",
  PHOTO = "Photo",
  PHOTOS_COUNT = "Photos",
  STATUS_COMPLETED = "Completed",
  STATUS_NOT_COMPLETED = "Not Completed",
}

// The page of one student for one month.
export enum StudentReportText {
  PREVIOUS_STUDENT = "Previous Student",
  NEXT_STUDENT = "Next Student",
  PREVIOUS_SECTION = "Previous Section",
  NEXT_SECTION = "Next Section",
  SCALE = "Scale",
  OBJECTIVE = "objective",
  OBJECTIVES = "objectives",
  OBJECTIVES_LABEL = "Learning objectives",
  PHOTO_REQUIRED = "Required before sending",
  REVIEW = "The review of the narrative",
}
