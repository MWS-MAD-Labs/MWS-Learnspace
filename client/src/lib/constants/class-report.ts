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
  IN_REVIEW = "IN_REVIEW",
  APPROVED = "APPROVED",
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
  [ClassReportStatus.IN_REVIEW]: "In Review",
  [ClassReportStatus.APPROVED]: "Approved",
};

export enum ReportSubjectsText {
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
  HINT = "A subject chosen here is in the monthly report of every class of the grade. Homeroom writes a subject that has no subject teacher in the class.",
}

export const SCALE_LABEL: Record<ReportScale, string> = {
  [ReportScale.EXPLORING]: "Exploring, Emerging, Thriving",
  [ReportScale.BEGINNER]: "Beginner, Developing, Achieved",
};

export enum ClassReportText {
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
  EDIT = "Edit Section",
  EDITING = "Editing this section",
  BACK = "Back to Overview",
  OPEN = "Open",
  FOCUS_SAVED = "Learning Focus and Objectives",
  LEVEL = "Level",
  NO_REPORT = "No report",
  EDITING_NOTE = "Learning Focus and Objectives are the same for every student of the class.",
}
