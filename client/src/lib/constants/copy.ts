// Every text shown in the UI. Keep messages short.
export enum AppText {
  NAME = "MWS Learnspace",
  TAGLINE = "Learning space for Millennia World School.",
}

export enum ButtonLabel {
  BACK_HOME = "Back to Home",
  CONFIRM = "Confirm",
  CANCEL = "Cancel",
  CLOSE = "Close",
  TRY_AGAIN = "Try Again",
  BACK_TO_HUB = "Back to MWS Hub",
}

export enum AuthText {
  CHECKING = "Checking your access...",
  SIGNING_IN = "Signing you in...",
  DENIED_TITLE = "No access",
  DENIED_MESSAGE = "Your account does not have access to Learnspace.",
  UNAVAILABLE_TITLE = "Access check failed",
  UNAVAILABLE_MESSAGE = "Please try again in a moment.",
  WELCOME = "Welcome",
  ROLE = "Role",
}

export enum NavLabel {
  DASHBOARD = "Dashboard",
  CLASSES = "Classes",
  AUDIT_LOG = "Audit Log",
  ATTENDANCE_REQUESTS = "Attendance Requests",
  HOLIDAYS = "School Holidays",
  OBSERVATIONS = "Observations",
  IEP = "IEP",
  OBSERVATION_LOG = "Observation Log",
  SCHOOL_HOURS = "School Hours",
}

export enum NavSectionLabel {
  LEARNING = "Learning",
  ADMIN = "Administration",
}

export enum ShellText {
  BRAND = "Learnspace",
  BRAND_MARK = "L",
  OPEN_MENU = "Menu",
  NAVIGATION = "Main navigation",
  CLOSE_MENU = "Close menu",
}

export enum PageText {
  DASHBOARD_TITLE = "Dashboard",
}

export enum ErrorText {
  NOT_FOUND_TITLE = "Page not found",
  NOT_FOUND_MESSAGE = "This page does not exist.",
  GENERIC_TITLE = "Something went wrong",
  GENERIC_MESSAGE = "Please try again later.",
}

export enum ErrorStateText {
  LOAD_TITLE = "Could not load this page",
  LOAD_MESSAGE = "Check your connection and try again.",
}

export enum ToastMessage {
  SAVED = "Saved.",
  DELETED = "Deleted.",
  FAILED = "Something went wrong.",
}

export enum ClassText {
  TITLE = "Classes",
  MY_CLASSES = "My classes",
  ALL_CLASSES = "All classes",
  NOTHING_TO_SHOW = "No classes to show.",
  NO_CLASSES = "There are no active classes yet.",
  NO_UNIT = "No unit",
  LOADING = "Loading classes...",
  FAILED_TITLE = "Could not load classes",
  FAILED_MESSAGE = "Please try again in a moment.",
  BACK = "Back to Classes",
  CLEAR_STUDENT_SEARCH = "Clear Student Search",
  STUDENTS_LOADING = "Loading students...",
  NO_STUDENTS = "No students in this class yet.",
  FORBIDDEN_TITLE = "No access to this class",
  FORBIDDEN_MESSAGE = "You do not teach this class.",
  NOT_FOUND_TITLE = "Class not found",
  NOT_FOUND_MESSAGE = "This class does not exist or is no longer active.",
  STUDENT_COUNT_ONE = "student",
  STUDENT_COUNT_MANY = "students",
  EMPTY_VALUE = "-",
  META_SEPARATOR = " · ",
  MY_STUDENTS = "My students",
  MY_STUDENTS_HINT = "Students you support as a special education teacher.",
  NOT_ASSIGNED = "Not assigned",
  SEARCH_LABEL = "Search students",
  SEARCH_PLACEHOLDER = "Search by name or NIS",
  NO_MATCH = "No students match your search.",
  NO_CLASS = "No class",
}

export enum ClassTableText {
  SEARCH_LABEL = "Search classes",
  SEARCH_PLACEHOLDER = "Search Classes",
  CLEAR_SEARCH = "Clear Class Search",
  NO_MATCH = "No classes match your search.",
  ACADEMIC_YEAR = "Academic Year",
  GRADE = "Grade",
  UNIT = "Unit",
  ALL_GRADES = "All Grades",
  ALL_UNITS = "All Units",
  RESET_FILTERS = "Reset Filters",
  ATTENDANCE_FAILED = "Could not load attendance for this day.",
}

export enum ClassTabLabel {
  STUDENTS = "Students",
  ATTENDANCE = "Attendance",
  RECAP = "Recap",
  NAVIGATION = "Class sections",
}

export enum AttendanceText {
  LOADING = "Loading attendance...",
  DATE_LABEL = "Date",
  HOLIDAY = "That day is a school holiday",
  PREVIOUS_DAY = "Previous School Day",
  NEXT_DAY = "Next School Day",
  STATUS_LABEL = "Attendance status",
  STATUS_PLACEHOLDER = "Select Status",
  NOTE_TITLE = "Attendance Note",
  DONE = "Done",
  ADD_DETAILS = "Add Details",
  NOTE = "Note",
  VIEW_NOTE = "View Note",
  EDIT_NOTE = "Edit Note",
  MINUTES_LABEL = "Minutes late",
  MINUTES_UNIT = "min",
  NOTES_LABEL = "Notes",
  REASON_LABEL = "Reason",
  NOT_RECORDED = "Not recorded",
  RELOADED_KEPT = "Reloaded. Your picks on open students were kept.",
  ROW_ACTIONS = "Attendance Actions",
  DETAILS = "Details",
  DETAILS_TITLE = "Attendance Details",
  SUBMISSION_LABEL = "Submission",
  SUBMITTED_LABEL = "Submitted",
  OPEN_LABEL = "Open",
  REVISION_LABEL = "Revision",
  NOT_CORRECTED = "Not Corrected",
  SUBMIT = "Submit Attendance",
  SUBMIT_TITLE = "Submit Attendance?",
  SUBMIT_CONFIRM = "Submit",
  SUBMIT_FOR = "Submit attendance for",
  LOCKED_NOTE = "Submitted attendance can not be changed.",
  RELOAD = "Reload",
  SUBMITTED = "Attendance submitted.",
  CORRECTION_REQUESTED = "Correction request submitted.",
  CONFLICT = "Attendance was changed by someone else. Reload and try again.",
  VIEW_ONLY = "You can view this day but not record it.",
  ALL_SUBMITTED = "Attendance for this day has been submitted.",
  PROGRESS_NOT_STARTED = "Attendance Not Started",
  PROGRESS_IN_PROGRESS = "Attendance In Progress",
  PROGRESS_COMPLETE = "Attendance Complete",
  PROGRESS_INCOMPLETE = "Attendance Incomplete",
  NO_STUDENTS = "No students to show for this day.",
  DISCARD_TITLE = "Discard Changes?",
  DISCARD_MESSAGE = "Your unsaved attendance for this day will be lost.",
  DISCARD_CONFIRM = "Discard",
  FUTURE_DATE = "Attendance can not be in the future",
  WEEKEND = "Attendance is only for Monday to Friday",
  INVALID_DATE = "Date must be YYYY-MM-DD",
  BEFORE_YEAR = "Date is before the active academic year",
  NO_ACTIVE_YEAR = "There is no active academic year.",
  MINUTES_RANGE = "Minutes late must be 1 to 240",
  NOTES_TOO_LONG = "Notes can have up to 500 characters",
  NOTES_REQUIRED = "Notes are required for Late, Sick and Excused",
  REASON_REQUIRED = "A reason is required",
  REASON_TOO_LONG = "Reason can have up to 300 characters",
  CORRECTED = "Corrected",
  HISTORY = "History",
  CORRECT = "Request Correction",
  CORRECT_TITLE = "Request Attendance Correction",
  SAVE_CORRECTION = "Submit Request",
  RESTORE = "Restore This Version",
  CHANGED_TO = "to",
  CHANGED_BY = "by",
  NO_HISTORY = "No history yet.",
  HISTORY_LOADING = "Loading history...",
  HISTORY_FAILED = "Could not load the history.",
  HISTORY_FAILED_MESSAGE = "Close this dialog and try again.",
  CLOSE = "Close",
}

export enum AttendanceRequestText {
  TITLE = "Attendance Requests",
  MY_REQUESTS = "My Requests",
  TO_REVIEW = "To Review",
  NAVIGATION = "Attendance request sections",
  PENDING = "Pending",
  HISTORY = "History",
  LOADING = "Loading attendance requests...",
  EMPTY_PENDING = "No pending attendance requests.",
  EMPTY_HISTORY = "No attendance request history.",
  FAILED_TITLE = "Could not load attendance requests",
  CAPTION = "Attendance Requests",
  STUDENT = "Student",
  NIS = "NIS",
  CLASS = "Class",
  DATE = "Attendance Date",
  FROM = "From",
  TO = "To",
  STATUS = "Status",
  REQUESTED = "Requested At",
  ACTIONS = "Actions",
  ROW_ACTIONS = "Attendance Request Actions",
  DETAILS = "Details",
  DETAILS_TITLE = "Attendance Request Details",
  REASON = "Reason",
  REQUESTED_BY = "Requested By",
  DECIDED_BY = "Decided By",
  DECISION_NOTE = "Decision Note",
  CANCEL = "Cancel Request",
  CANCELLED = "Attendance request cancelled.",
  APPROVE = "Approve",
  APPROVE_TITLE = "Approve Attendance Request",
  APPROVED = "Attendance request approved.",
  REJECT = "Reject",
  REJECT_TITLE = "Reject Attendance Request",
  REJECTED = "Attendance request rejected.",
  NOTE = "Decision Note",
  NOTE_REQUIRED = "A decision note is required.",
}

export enum AttendanceCorrectionStatusLabel {
  PENDING = "Pending",
  APPROVED = "Approved",
  REJECTED = "Rejected",
  CANCELLED = "Cancelled",
}

export const attendanceProgressCopy = {
  complete: (total: number) => `All ${total} available students have been submitted.`,
  notStarted: (unsubmitted: number, ready: number) => {
    const readyText = ready > 0 ? `${ready} ${ready === 1 ? "student is" : "students are"} ready to submit. ` : "";
    return `${readyText}${unsubmitted} ${unsubmitted === 1 ? "student remains" : "students remain"} unsubmitted.`;
  },
  incomplete: (submitted: number, total: number, unsubmitted: number) =>
    `${submitted} of ${total} students have been submitted. You can view this day but cannot record the remaining ${unsubmitted}.`,
  inProgress: (submitted: number, total: number, unsubmitted: number, editable: number) => {
    const editableText = editable === unsubmitted ? "" : ` You can edit ${editable} of them.`;
    return `${submitted} of ${total} students have been submitted. ${unsubmitted} remain unsubmitted.${editableText}`;
  },
} as const;


export enum AttendanceColumnLabel {
  NUMBER = "No.",
  NIS = "NIS",
  STUDENT = "Student",
  STATUS = "Status",
  DETAILS = "Details",
  REVISION = "Revision",
  ACTIONS = "Actions",
}

export enum RecapText {
  LOADING = "Loading recap...",
  PERIOD_LABEL = "Period",
  FROM_LABEL = "From",
  TO_LABEL = "To",
  PREVIOUS = "Previous Period",
  NEXT = "Next Period",
  DAY = "Day",
  WEEK = "Week",
  MONTH = "Month",
  CUSTOM = "Custom Range",
  TODAY = "Today",
  YESTERDAY = "Yesterday",
  THIS_WEEK = "This Week",
  LAST_WEEK = "Last Week",
  WEEK_OF = "Week of",
  THIS_MONTH = "This Month",
  DATE_RANGE_JOIN = "to",
  SEMESTER_PICK = "Choose semester period",
  ACADEMIC_YEAR = "Academic Year",
  SEMESTER = "Semester",
  MID_SEMESTER = "Mid Semester",
  AFTER_MID_SEMESTER = "After Mid Semester",
  NOT_STARTED = "This period has not started yet.",
  NO_YEAR = "There is no active academic year.",
  NO_STUDENTS = "No students to show for this period.",
  LEGEND = "P Present, L Late, S Sick, E Excused, U Unexcused, - Not recorded",
  RANGE_ORDER = "The start date must not be after the end date",
  RANGE_TOO_LONG = "The range can be at most 3 months",
  TRUNCATED = "Showing the first 3 months of this period. Use Custom Range for other dates.",
  PICK_RANGE = "Pick a start and an end date.",
  RATE = "Attendance Rate",
  EXPORT = "Export CSV",
  EXPORT_RATE = "Attendance Rate (%)",
  NOT_RECORDED = "Not Recorded",
  SCHOOL_DAYS = "school days",
  STATUS = "Status",
  FUTURE_DATE = "Future date",
  OUTSIDE_YEAR = "Outside academic year",
  HOLIDAY = "School holiday",
}

export enum AttendanceStatusText {
  PRESENT = "Present",
  LATE = "Late",
  SICK = "Sick",
  EXCUSED_ABSENCE = "Excused",
  UNEXCUSED_ABSENCE = "Unexcused",
}

// In the order of Date.getUTCDay(), so the day number is the position.
export enum WeekdayName {
  SUNDAY = "Sunday",
  MONDAY = "Monday",
  TUESDAY = "Tuesday",
  WEDNESDAY = "Wednesday",
  THURSDAY = "Thursday",
  FRIDAY = "Friday",
  SATURDAY = "Saturday",
}

export enum PaginationText {
  NAVIGATION = "Pagination",
  PREVIOUS = "Previous",
  NEXT = "Next",
  PAGE_SIZE = "Rows Per Page",
  OF = "of",
}

export enum GenderText {
  MALE = "Male",
  FEMALE = "Female",
}

export enum StudentColumnLabel {
  NUMBER = "No.",
  STUDENT = "Student",
  NICK_NAME = "Nick Name",
  NIS = "NIS",
  GRADE = "Grade",
  GENDER = "Gender",
  EMAIL = "Email",
  SE_TEACHER = "SE Teacher",
  CLASS = "Class",
}

// What each duty means, for the list a count opens.
export enum DutyHint {
  HOMEROOM = "Takes attendance and leads the class",
  SUPPORTING_HOMEROOM = "Assists the homeroom teacher",
  SUBJECT = "Teaches this subject",
  SUPPORT = "Supports students of this class",
}

export enum ListText {
  ASSIGNMENT_ONE = "Assignment",
  ASSIGNMENT_MANY = "Assignments",
  ASSIGNMENT_LIST = "Assignments in this class",
  GRADE_ONE = "Additional Grade",
  GRADE_MANY = "Additional Grades",
  GRADE_LIST = "Additional grades of this class",
  TEACHER_MANY = "Support Teachers",
  TEACHER_LIST = "Support teachers of",
}

export enum TeacherRoleText {
  HOMEROOM = "Homeroom",
  SUPPORTING_HOMEROOM = "Supporting Homeroom",
  SUBJECT_TEACHER = "Subject Teacher",
}

export enum MultiSelectText {
  PLACEHOLDER = "Select Options",
  MANY = "Selected",
}

export enum SelectText {
  PLACEHOLDER = "Select an option",
}

export enum AuditText {
  TITLE = "Audit Log",
  LOADING = "Loading audit log...",
  CAPTION = "Attendance changes",
  FROM_LABEL = "From",
  TO_LABEL = "To",
  CLASS_LABEL = "Class",
  ALL_CLASSES = "All Classes",
  KIND_LABEL = "Type",
  SEARCH_LABEL = "Search audit log",
  SEARCH_PLACEHOLDER = "Search class, student, NIS, type, or email",
  SEARCH_SUBMIT = "Search Audit Log",
  CLEAR_SEARCH = "Clear Audit Search",
  RESET = "Reset Filters",
  NO_ENTRIES = "No changes match these filters.",
  NO_ENTRIES_MESSAGE = "Try changing or resetting the current filters.",
  ROW_ACTIONS = "Audit Actions",
  DETAILS_TITLE = "Change Details",
  PICK_RANGE = "Pick a start and an end date.",
  CLASS_FIELD = "Class",
  STUDENT_FIELD = "Student",
  DATE_FIELD = "Attendance date",
  WHEN_FIELD = "Changed",
  BY_FIELD = "Changed by",
  CHANGE_FIELD = "Change",
  MINUTES_FIELD = "Minutes late",
  NOTES_FIELD = "Notes",
  REASON_FIELD = "Reason",
}

export enum AuditKindLabel {
  ALL = "All",
  SUBMITTED = "Submitted",
  CORRECTED = "Corrected",
}

export enum AuditColumnLabel {
  WHEN = "When",
  BY = "Changed By",
  KIND = "Type",
  CLASS = "Class",
  STUDENT = "Student",
  DATE = "Attendance Date",
  FROM = "From",
  TO = "To",
  ACTIONS = "Actions",
}

export enum ChartText {
  TREND_TITLE = "Daily Attendance Rate",
  COMPOSITION_TITLE = "Daily Status Breakdown",
  NO_DATA = "Nothing recorded in this period yet.",
  LOWEST = "lowest",
  HIGHEST = "highest",
  RATE = "Attendance rate",
  RECORDED = "Students recorded",
  LEGEND = "Status",
}

export enum HolidayText {
  TITLE = "School Holidays",
  LOADING = "Loading holidays...",
  CAPTION = "School holidays",
  ADD = "Add Holiday",
  ADD_COMMON = "Add Common Holidays",
  COMMON_TITLE = "Add Common Holidays",
  COMMON_CONFIRM = "Add Selected",
  COMMON_EMPTY = "All common holidays in this academic year are already covered.",
  COMMON_ADDED = "Common holidays added.",
  EDIT = "Edit",
  DELETE = "Delete",
  ROW_ACTIONS = "Holiday Actions",
  ADD_TITLE = "Add Holiday",
  EDIT_TITLE = "Edit Holiday",
  NAME_LABEL = "Name",
  NAME_PLACEHOLDER = "Idul Fitri",
  START_LABEL = "From",
  END_LABEL = "To",
  SAVE = "Save",
  EMPTY = "No holidays in this academic year.",
  NO_YEAR = "There is no active academic year.",
  NAME_REQUIRED = "Give the holiday a name.",
  PICK_DATES = "Pick a start and an end date.",
  TOO_LONG = "A holiday can be at most 120 days.",
  NO_SCHOOL_DAY = "A holiday must include a school day, Monday to Friday.",
  OUTSIDE_YEAR = "Both dates must be inside the active academic year.",
  DELETE_TITLE = "Delete Holiday?",
  DELETE_MESSAGE = "These days become school days again.",
  DELETE_CONFIRM = "Delete",
  SAVED = "Holiday saved.",
  DELETED = "Holiday deleted.",
  FAILED_TITLE = "Could not load holidays",
  FAILED_MESSAGE = "Please try again in a moment.",
}

export enum CommonHolidayName {
  NEW_YEAR = "New Year's Day",
  LABOUR_DAY = "Labour Day",
  PANCASILA_DAY = "Pancasila Day",
  INDEPENDENCE_DAY = "Independence Day",
  CHRISTMAS_DAY = "Christmas Day",
}

export enum HolidayColumnLabel {
  NAME = "Name",
  FROM = "From",
  TO = "To",
  DAYS = "School Days",
  ACTIONS = "Actions",
}

export enum DashboardText {
  LOADING = "Loading your day...",
  NOTHING = "Nothing To Do Today",
  NOTHING_MESSAGE = "You're all caught up for the day.",
  MY_CLASSES = "My Classes",
  MY_CLASSES_CAPTION = "My classes on the day shown",
  SCHOOL = "School Today",
  SUPPORT_DUTY = "Special Education",
  NO_SCHOOL_WEEKEND = "No school today, it is the weekend.",
  NO_SCHOOL_HOLIDAY = "No school today:",
  SHOWING = "Showing",
  NOT_OPEN = "Attendance is not open for this day.",
  NO_YEAR = "There is no active academic year.",
  CLASS_FAILED = "Could not load",
  FAILED = "Could not load the dashboard.",
  TAKE_ATTENDANCE = "Take Attendance",
  VIEW = "View",
  ALL_SUBMITTED = "Every student you can record has been submitted.",
  CLASSES_COMPLETE = "Classes Complete",
  OF = "of",
  STILL_TO_SUBMIT = "Still to submit",
  EVERY_CLASS_DONE = "Every class has submitted.",
  MORE = "more classes are not shown.",
  VIEW_ALL = "View All Classes",
  GREETING = "Good to see you",
  SCHOOL_TIME = "School Time",
  CLASS = "Class",
  CLASSES = "Classes",
  STUDENT_REMAINING = "Student Remaining",
  STUDENTS_REMAINING = "Students Remaining",
  ATTENDANCE_COMPLETE = "Attendance Complete",
  ATTENDANCE_UNAVAILABLE = "Some Attendance Data Unavailable",
}

export enum DashboardColumnLabel {
  CLASS = "Class",
  DUTIES = "Duties",
  STUDENTS = "Students",
  SUBMITTED = "Submitted",
  REMAINING = "Remaining",
  ACTIONS = "Actions",
}

export enum ObservationText {
  TITLE = "Observations",
  LOADING = "Loading observations...",
  CAPTION = "Observations",
  EMPTY = "No observations to show.",
  FAILED_TITLE = "Could not load observations",
  ASSIGN = "Assign Observation",
  ASSIGN_TITLE = "Assign Observation",
  ASSIGN_SAVE = "Assign",
  ASSIGNED = "Observation assigned.",
  CANCELLED = "Observation cancelled.",
  CANCEL_TITLE = "Cancel Observation",
  CANCEL_CONFIRM = "Cancel Observation",
  KEEP = "Keep",
  REASON_LABEL = "Reason",
  REASON_REQUIRED = "A reason is required.",
  STATUS_LABEL = "Status",
  ALL_STATUSES = "All Statuses",
  ROW_ACTIONS = "Observation Actions",
  OPEN = "Open",
  CANCEL_ACTION = "Cancel",
  HISTORY = "Student History",
  CLASS_LABEL = "Class",
  STUDENT_LABEL = "Student",
  TEACHER_LABEL = "Teacher",
  INSTRUMENT_LABEL = "Instrument",
  DUE_LABEL = "Due Date",
  NOTES_LABEL = "Notes",
  PICK_CLASS = "Select Class",
  PICK_STUDENT = "Select Student",
  PICK_TEACHER = "Select Teacher",
  PICK_INSTRUMENT = "Select Instrument",
  NO_TEACHERS = "This student has no support teacher in Central.",
  NO_INSTRUMENTS = "There is no published instrument yet.",
  PAST_DUE = "The due date can not be in the past.",
  PICK_ALL = "Fill in every field.",
  FORBIDDEN_TITLE = "No access to observations",
  FORBIDDEN_MESSAGE = "You do not have access to this page.",
  NOT_FOUND_TITLE = "Observation not found",
  NOT_FOUND_MESSAGE = "It does not exist or you can not see it.",
  BACK = "Back to Observations",
}

export enum ObservationTabLabel {
  ASSIGNMENTS = "Assignments",
  INSTRUMENTS = "Instruments",
  NAVIGATION = "Observation sections",
}

export enum ObservationColumnLabel {
  STUDENT = "Student",
  NIS = "NIS",
  INSTRUMENT = "Instrument",
  TEACHER = "Teacher",
  DUE = "Due Date",
  STATUS = "Status",
  ACTIONS = "Actions",
}

export enum ObservationStatusLabel {
  PENDING = "Pending",
  IN_PROGRESS = "In Progress",
  COMPLETED = "Completed",
  CANCELLED = "Cancelled",
}

export enum FedcRatingLabel {
  ALWAYS = "Always",
  SOMETIMES = "Sometimes",
  NEVER = "Never",
  WITH_ASSISTANCE = "With Assistance",
}

export enum FedcFormText {
  LOADING = "Loading observation...",
  DATE_LABEL = "Observation Date",
  NOTES_LABEL = "Notes",
  PROGRESS = "answered",
  SAVE_DRAFT = "Save Draft",
  COMPLETE = "Complete Observation",
  COMPLETE_TITLE = "Complete Observation?",
  COMPLETE_MESSAGE = "A completed observation can not be changed.",
  COMPLETE_CONFIRM = "Complete",
  DRAFT_SAVED = "Draft saved.",
  COMPLETED = "Observation completed.",
  CONFLICT = "This observation was changed elsewhere. Reload and try again.",
  RELOAD = "Reload",
  LOCKED = "This observation is completed and can not be changed.",
  CANCELLED = "This observation was cancelled.",
  VIEW_ONLY = "You can view this observation but not fill it in.",
  INCOMPLETE = "Answer every question to complete.",
  DATE_REQUIRED = "Pick the observation date.",
  FUTURE_DATE = "The observation date can not be in the future.",
  RESULT = "Result",
  SCORE = "Score",
  TOTAL = "Total",
  MILESTONE = "Milestone",
}

export enum InstrumentText {
  TITLE = "Instruments",
  LOADING = "Loading instruments...",
  CAPTION = "Instruments",
  EMPTY = "No instruments yet.",
  FAILED_TITLE = "Could not load instruments",
  NEW = "New Instrument",
  NEW_TITLE = "New Instrument",
  SAVE = "Create",
  SAVE_CHANGES = "Save Changes",
  EDIT = "Edit",
  NEW_VERSION = "New Version",
  EDIT_TITLE = "Edit Instrument",
  NEW_VERSION_TITLE = "New Version",
  UPDATED = "Instrument updated.",
  CREATED = "Instrument created.",
  PUBLISHED_TOAST = "Instrument published.",
  PUBLISH = "Publish",
  PUBLISH_TITLE = "Publish Instrument?",
  PUBLISH_MESSAGE = "A published version can not be changed. Changes need a new version.",
  PUBLISH_CONFIRM = "Publish",
  ROW_ACTIONS = "Instrument Actions",
  KEY_LABEL = "Key",
  TITLE_LABEL = "Title",
  KEY_HINT = "Use the same key to add a new version of an instrument.",
  KEY_REQUIRED = "Give the instrument a key.",
  TITLE_REQUIRED = "Give the instrument a title.",
  PUBLISHED = "Published",
  DRAFT = "Draft",
  MILESTONE_LABEL = "Milestone",
  MILESTONE_TITLE_LABEL = "Milestone title",
  QUESTION_LABEL = "Question",
  ADD_MILESTONE = "Add Milestone",
  ADD_QUESTION = "Add Question",
  REMOVE = "Remove",
  MOVE_UP = "Move Up",
  MOVE_DOWN = "Move Down",
  ANSWERS_TITLE = "Answer choices",
  ANSWERS_HINT = "Every question is answered with the same four choices. The points are fixed.",
  MILESTONE_REQUIRED = "Give the milestone a title.",
  QUESTION_REQUIRED = "Write the question.",
  NO_MILESTONES = "Add at least one milestone.",
  NO_QUESTIONS = "Add at least one question.",
  TOO_MANY_MILESTONES = "There are too many milestones.",
  TOO_MANY_QUESTIONS = "There are too many questions in this milestone.",
}

export enum InstrumentColumnLabel {
  TITLE = "Title",
  KEY = "Key",
  VERSION = "Version",
  QUESTIONS = "Questions",
  STATUS = "Status",
  ACTIONS = "Actions",
}

export enum StudentHistoryText {
  TITLE = "Student Observations",
  LOADING = "Loading history...",
  EMPTY = "No completed observations for this student yet.",
  FAILED_TITLE = "Could not load the history",
  DATE = "Observation Date",
  TEACHER = "Teacher",
  INSTRUMENT = "Instrument",
  TOTAL = "Total Score",
  CAPTION = "Completed observations",
  DETAILS = "Details",
}

export enum ObservationAuditText {
  TITLE = "Observation Log",
  LOADING = "Loading observation log...",
  CAPTION = "Observation changes",
  FROM_LABEL = "From",
  TO_LABEL = "To",
  ACTION_LABEL = "Action",
  SEARCH_LABEL = "Search observation log",
  SEARCH_PLACEHOLDER = "Search student, class, action, instrument, or email",
  SEARCH_SUBMIT = "Search Observation Log",
  CLEAR_SEARCH = "Clear Observation Search",
  RESET = "Reset Filters",
  NO_ENTRIES = "No entries match these filters.",
  NO_ENTRIES_MESSAGE = "Try changing or resetting the current filters.",
  PICK_RANGE = "Pick a start and an end date.",
  FAILED_TITLE = "Could not load the observation log",
}

export enum ObservationActionLabel {
  ALL = "All",
  ASSIGNED = "Assigned",
  DRAFT_SAVED = "Draft Saved",
  COMPLETED = "Completed",
  CANCELLED = "Cancelled",
  VIEWED = "Viewed",
}

export enum ObservationAuditColumnLabel {
  WHEN = "When",
  BY = "Changed By",
  ACTION = "Action",
  STUDENT = "Student",
  NIS = "NIS",
  INSTRUMENT = "Instrument",
}

export enum SchoolSummaryText {
  TITLE = "Attendance Summary",
  LOADING = "Loading attendance summary...",
  FAILED_TITLE = "Could not load the attendance summary",
  NO_CLASSES = "No classes match these filters.",
  ATTENDANCE_RATE = "Attendance Rate",
  RECORDING_COVERAGE = "Recording Coverage",
  STUDENTS = "Students",
  NOT_RECORDED = "Not Recorded",
  CLASSES = "Classes",
  HOMEROOM_TEACHERS = "Homeroom Teachers",
  SE_TEACHERS = "SE Teachers",
}

export enum SchoolHourText {
  TITLE = "School Hours",
  LOADING = "Loading school hours...",
  CAPTION = "School hours",
  ADD = "Add School Hours",
  ADD_TITLE = "Add School Hours",
  EDIT_TITLE = "Edit School Hours",
  EDIT = "Edit",
  DELETE = "Delete",
  SAVE = "Save",
  ROW_ACTIONS = "School Hours Actions",
  UNIT_LABEL = "Unit",
  PICK_UNIT = "Select Unit",
  NAME_LABEL = "Name",
  NAME_PLACEHOLDER = "Regular",
  START_LABEL = "Starts",
  END_LABEL = "Ends",
  DAYS_LABEL = "Days",
  FROM_LABEL = "From (optional)",
  TO_LABEL = "To (optional)",
  DATES_HINT = "Leave both dates empty for the regular schedule.",
  EMPTY = "No School Hours Yet",
  EMPTY_MESSAGE = "Add the regular hours for each unit to power the Dashboard clock.",
  FAILED_TITLE = "Could not load school hours",
  UNIT_REQUIRED = "Pick a unit.",
  NAME_REQUIRED = "Give the schedule a name.",
  TIME_REQUIRED = "Give a start and an end time.",
  TIME_ORDER = "School must start before it ends.",
  DAYS_REQUIRED = "Pick at least one day.",
  DATES_TOGETHER = "Give both dates, or neither.",
  DATE_ORDER = "The start date must not be after the end date.",
  TOO_LONG = "A dated schedule can be at most 366 days.",
  REGULAR = "Regular",
  DELETE_TITLE = "Delete School Hours?",
  DELETE_MESSAGE = "The unit falls back to its regular schedule.",
  DELETE_CONFIRM = "Delete",
  SAVED = "School hours saved.",
  DELETED = "School hours deleted.",
  NO_UNITS = "There are no units yet. They come from Central with the classes.",
}

export enum SchoolHourColumnLabel {
  UNIT = "Unit",
  NAME = "Name",
  DAYS = "Days",
  STARTS = "Starts",
  ENDS = "Ends",
  FROM = "From",
  TO = "To",
  ACTIONS = "Actions",
}

export enum WeekdayShort {
  MONDAY = "Mon",
  TUESDAY = "Tue",
  WEDNESDAY = "Wed",
  THURSDAY = "Thu",
  FRIDAY = "Fri",
}

export enum ClockText {
  LABEL = "School clock",
  SET_UP = "Set School Hours",
  STARTS = "Starts",
  HEADLINE_STARTS = "starts",
  HEADLINE_DISMISSAL = "dismissal",
  DISMISSAL = "Dismissal",
  DISMISSED = "Dismissed at",
  IN = "in",
  NO_SCHOOL_TODAY = "No school today",
  NO_SCHOOL_WEEKEND = "No school, it is the weekend",
  NO_SCHOOL_HOLIDAY = "No school:",
  NO_HOURS_TODAY = "No school hours today",
  HOURS = "h",
  MINUTES = "min",
  AT = "at",
  UNITS = "School hours by unit",
}

export enum ObservationSummaryText {
  TITLE = "Observation Summary",
  LOADING = "Loading observation summary...",
  FAILED_TITLE = "Could not load the observation summary",
  EMPTY = "No observations yet.",
  WAITING = "Waiting",
  IN_PROGRESS = "In Progress",
  OVERDUE = "Overdue",
  COMPLETED = "Completed",
  CANCELLED = "Cancelled",
  STATUS_CHART = "Observations by Status",
  WORKLOAD_CHART = "Workload per Teacher",
  WEEK_CHART = "Completed per Week",
  DUE_THIS_WEEK = "Due This Week",
  WITHOUT_ASSIGNMENT = "Students Without Assignment",
  TEACHERS_CAPTION = "Observations per teacher",
  TRUNCATED = "Only the teachers with the most open observations are shown.",
}

export enum AuditSummaryText {
  TITLE = "Audit Activity",
  LOADING = "Loading audit activity...",
  FAILED_TITLE = "Could not load audit activity",
  ATTENDANCE_CHART = "Attendance Audit Activity",
  OBSERVATION_CHART = "Observation Audit Activity",
  SUBMITTED = "Submitted",
  CORRECTED = "Corrected",
  ASSIGNED = "Assigned",
  DRAFT_SAVED = "Draft Saved",
  COMPLETED = "Completed",
  CANCELLED = "Cancelled",
  VIEWED = "Viewed",
}

export enum ObservationSummaryColumnLabel {
  TEACHER = "Teacher",
  EMAIL = "Email",
  WAITING = "Waiting",
  IN_PROGRESS = "In Progress",
  OVERDUE = "Overdue",
  COMPLETED = "Completed",
}

export enum ObservationChartText {
  ALL = "All observations",
  OPEN_ON_TIME = "Open",
  NO_DATA = "Nothing to show yet.",
  IN_TOTAL = "completed in total",
  BUSIEST = "most was",
  WEEK_OF = "in the week of",
  COMPLETED_VALUE = "Completed",
}

export enum IepPlanStatusLabel {
  NOT_STARTED = "Not Started",
  DRAFT = "Draft",
  READY = "Ready",
}

export enum IepGoalStatusLabel {
  ACTIVE = "Active",
  ACHIEVED = "Achieved",
}

// An open item and what it asks for, for the list a count opens.
export enum IepOutstandingLabel {
  NO_SUPPORT_TEACHER = "SE Teacher Not Assigned",
  NO_PLAN = "No Plan",
  NO_ACTIVE_GOAL = "No Active Goal",
  GOAL_WITHOUT_OWNER = "Goal Without Owner",
  NOT_READY = "Not Ready",
}

export enum IepOutstandingHint {
  NO_SUPPORT_TEACHER = "Assign an SE Teacher in Central before writing this IEP.",
  NO_PLAN = "Add the first goal to start the plan.",
  NO_ACTIVE_GOAL = "Every goal is achieved. Add a goal or reopen one.",
  GOAL_WITHOUT_OWNER = "An active goal has no responsible teacher.",
  NOT_READY = "The plan is still a draft.",
}

export enum IepColumnLabel {
  STUDENT = "Student",
  CLASS = "Class",
  NEEDS = "Needs",
  SE_TEACHER = "SE Teacher",
  STATUS = "Status",
  GOALS = "Active Goals",
  OWNERS = "Responsible",
  OPEN_ITEMS = "Open Items",
  UPDATED = "Updated",
}

export enum IepText {
  TITLE = "IEP",
  LOADING = "Loading IEP...",
  CAPTION = "Students and their IEP",
  EMPTY = "No students with an IEP to show.",
  FAILED_TITLE = "Could not load the IEP",
  STATUS_LABEL = "Status",
  ALL_STATUSES = "All Statuses",
  BACK = "Back to IEP",
  NO_PLAN = "This student has no IEP yet.",
  NO_PLAN_MESSAGE = "Add the first goal to start it.",
  ADD_GOAL = "Add Goal",
  NEW_VERSION = "New Version",
  REOPEN = "Reopen",
  HISTORY = "Version History",
  MARK_READY = "Mark Ready",
  BACK_TO_DRAFT = "Back to Draft",
  READY_MARKED = "IEP marked ready.",
  DRAFT_MARKED = "IEP is a draft again.",
  GOAL_ADDED = "Goal added.",
  GOAL_REVISED = "New version saved.",
  GOAL_REOPENED = "Goal reopened.",
  GOALS = "Goals",
  NO_GOALS = "There are no goals yet.",
  STRATEGY = "Strategy and Support",
  CRITERIA = "Success Criteria",
  EFFECTIVE = "Effective",
  FROM = "from",
  UNTIL = "until",
  OPEN_ENDED = "no end date",
  OWNERS = "Responsible Teachers",
  NO_OWNER = "Nobody is responsible yet",
  VERSION = "Version",
  STALE = "The IEP was changed by someone else. It has been reloaded.",
  ROW_ACTIONS = "Goal Actions",
  OWNERS_MANY = "Teachers",
  OWNERS_LIST = "Responsible Teachers of",
  OPEN_ONE = "Open Item",
  OPEN_MANY = "Open Items",
  OPEN_LIST = "Open items of",
  PLAN_LABEL = "IEP status",
  LEARNING_CONTEXT = "Learning Context",
  NEED_TYPES = "Need Types",
  NEED_TYPES_LIST = "Needs of",
  NEED_ONE = "Need",
  NEED_MANY = "Needs",
  SUPPORT_SUMMARY = "Learning Support Summary",
  ACCOMMODATIONS = "Classroom Accommodations",
  NOT_ASSIGNED = "Not Assigned",
  NOT_RECORDED = "Not recorded",
  ASSIGNMENT_REQUIRED = "Assign an SE Teacher in Central before writing this IEP.",
  DRAFT_TITLE = "Back to Draft",
  DRAFT_MESSAGE = "The IEP stops being ready. Weekly evidence and new reports are paused until it is marked ready again.",
}

export enum IepTabLabel {
  NAVIGATION = "Student IEP sections",
  PLAN = "Plan",
  EVIDENCE = "Weekly Evidence",
  REPORTS = "Reports",
}

export enum IepReportTypeLabel {
  WEEKLY = "Weekly",
  MONTHLY = "Monthly",
  MID_SEMESTER = "Mid Semester",
  SEMESTER = "Semester",
}

export enum IepReportStatusLabel {
  GENERATED = "Generated",
  COORDINATOR_REVIEW = "Coordinator Review",
  REVISION_REQUESTED = "Revision Requested",
  DIRECTOR_REVIEW = "Director Review",
  APPROVED = "Approved",
}

export enum IepReviewDecisionLabel {
  SUBMITTED = "Sent for review",
  COORDINATOR_APPROVED = "Approved by the coordinator",
  COORDINATOR_REVISION_REQUESTED = "Revision requested by the coordinator",
  DIRECTOR_APPROVED = "Approved by the director",
  DIRECTOR_REVISION_REQUESTED = "Revision requested by the director",
}

export enum IepReportQueueLabel {
  AWAITING = "Awaiting Review",
  REVISION_REQUESTED = "Revision Requested",
  APPROVED = "Approved",
  ALL = "All",
}

export enum IepReportStageLabel {
  COORDINATOR = "Coordinator",
  DIRECTOR = "Director",
}

export enum IepReportColumnLabel {
  STUDENT = "Student",
  TYPE = "Type",
  PERIOD = "Period",
  STATUS = "Status",
  VERSION = "Version",
  UPDATED = "Updated",
}

export enum IepReportTabLabel {
  NAVIGATION = "IEP sections",
  STUDENTS = "Students",
  REVIEWS = "Report Reviews",
}

export enum IepReportText {
  OPEN = "Reports",
  TITLE = "Reports",
  LOADING = "Loading reports...",
  FAILED_TITLE = "Could not load the reports",
  BACK_TO_STUDENT = "Back to IEP",
  BACK_TO_REPORTS = "Back to reports",
  CAPTION = "Reports of the student",
  QUEUE_CAPTION = "Reports to review",
  EMPTY = "No reports to show.",
  QUEUE_EMPTY = "Nothing waits for review.",
  GENERATE = "Generate Report",
  GENERATE_AGAIN = "Generate Again",
  SUBMIT = "Send for Review",
  APPROVE = "Approve",
  REQUEST_REVISION = "Request Revision",
  GENERATED = "Report generated.",
  GENERATED_AGAIN = "A new version was generated.",
  SUBMITTED_DONE = "Report sent for review.",
  APPROVED_DONE = "Report approved.",
  REVISION_DONE = "Revision requested.",
  STALE_MESSAGE = "The report was changed by someone else. It has been reloaded.",
  STALE_REPORT = "The weekly evidence of this period changed after the report was generated. Generate it again.",
  VERSION = "Version",
  GENERATED_BY = "Generated By",
  GOALS = "Goals",
  LATEST_SCORE = "Latest Score",
  EVIDENCE_COUNT = "Weeks of Evidence",
  ENTRIES = "Weekly Evidence",
  NO_ENTRIES = "No evidence in this report.",
  REVIEW_TRAIL = "Review Trail",
  NO_REVIEWS = "Nobody has reviewed this report yet.",
  STAGE_LABEL = "Review",
  QUEUE_LABEL = "Show",
  TYPE_LABEL = "Type",
  ALL_TYPES = "All Types",
  ACHIEVED = "Achieved",
  STALE_FLAG = "Out of date",
  CURRENT_FLAG = "Up to date",
  FRESHNESS = "Evidence",
}

export enum IepReportFormText {
  GENERATE_TITLE = "Generate Report",
  TYPE_LABEL = "Report Type",
  PERIOD_LABEL = "Period",
  NO_PERIODS = "No period of this type has started yet.",
  GENERATE_CONFIRM = "Generate Report",
  REVISION_TITLE = "Request Revision",
  APPROVE_TITLE = "Approve Report",
  APPROVE_MESSAGE = "Once approved, the report moves on and cannot be changed.",
  COMMENT_LABEL = "What Needs to Change",
  COMMENT_REQUIRED = "Write what needs to change.",
  REVISION_CONFIRM = "Request Revision",
  CLOSE = "Close",
}

export enum IepEvidenceStateLabel {
  NOT_STARTED = "Not Started",
  DRAFT = "Draft",
  SUBMITTED = "Submitted",
}

export enum IepEvidenceText {
  TITLE = "Weekly Evidence",
  OPEN = "Weekly Evidence",
  LOADING = "Loading weekly evidence...",
  FAILED_TITLE = "Could not load the weekly evidence",
  BACK = "Back to IEP",
  WEEK_LABEL = "Week",
  STATE_LABEL = "Week Status",
  NO_GOALS = "No goal is in effect during this week.",
  NOT_READY = "Weekly evidence can be written once the IEP is ready.",
  SAVE = "Save Draft",
  SUBMIT = "Submit Week",
  REOPEN = "Reopen Week",
  SAVED = "Draft saved.",
  SUBMITTED_DONE = "Week submitted.",
  REOPENED = "Week reopened.",
  STALE = "The week was changed by someone else. It has been reloaded.",
  LOCKED_NOTE = "This week was submitted and is locked.",
  LOCKED_MANAGER_NOTE = "This week was submitted and is locked. You can reopen it.",
  NOT_YOURS = "You are not responsible for this goal.",
  NOT_IN_EFFECT = "This goal is not in effect during this week.",
  NO_ENTRY_YET = "No evidence yet for this goal.",
  ADD_ENTRY = "Add Evidence",
  REMOVE_ENTRY = "Remove Evidence",
  DISCARD_ENTRY_TITLE = "Discard Entry",
  DISCARD_ENTRY_MESSAGE = "What you wrote for this goal is not saved. Remove it?",
  DISCARD_ENTRY_CONFIRM = "Remove",
  NO_ENTRY = "No evidence was written for this goal.",
  SCORE = "Score",
  ACHIEVED = "Achieved",
  AUTHOR = "Written By",
  NEED_ENTRY = "Choose at least one goal to write before submitting.",
  ACTIVITY = "Activity",
  SETTING = "Setting",
  FREQUENCY = "Frequency",
  DISCARD_TITLE = "Discard Changes",
  DISCARD_MESSAGE = "This week has changes that are not saved. Leave without saving them?",
  DISCARD_CONFIRM = "Discard",
}

export enum IepEvidenceFormText {
  SCORE_LABEL = "Score (1 to 5)",
  STATUS_LABEL = "Goal Status After This Week",
  KEEP_ACTIVE = "Keep Active",
  MARK_ACHIEVED = "Mark Achieved",
  STATUS_HINT = "Mark Achieved is for a score of 4 or 5 and takes effect when you submit the week.",
  STRATEGY_LABEL = "Strategy and Support",
  RESPONSE_LABEL = "Response and Outcome",
  STRENGTHS_LABEL = "Strengths",
  SUPPORT_NEEDS_LABEL = "Support Needs",
  HOME_SCHOOL_LABEL = "Home and School Connection",
  ACTIVITY_LABEL = "Activity (optional)",
  SETTING_LABEL = "Setting (optional)",
  FREQUENCY_LABEL = "Frequency (optional)",
  SCORE_REQUIRED = "Pick a score.",
  STRATEGY_REQUIRED = "Write the strategy and support.",
  RESPONSE_REQUIRED = "Write the response and outcome.",
  STRENGTHS_REQUIRED = "Write the strengths.",
  SUPPORT_NEEDS_REQUIRED = "Write the support needs.",
  HOME_SCHOOL_REQUIRED = "Write the home and school connection.",
  SUBMIT_TITLE = "Submit Week",
  SUBMIT_MESSAGE = "Submitting locks this week. Only a manager can reopen it.",
  SUBMIT_CONFIRM = "Submit Week",
  ACHIEVED_WARNING = "A goal marked achieved becomes achieved when the week is submitted.",
  REOPEN_TITLE = "Reopen Week",
  REOPEN_CONFIRM = "Reopen Week",
  REASON_LABEL = "Reason",
  REASON_REQUIRED = "A reason is required.",
}

export enum IepFormText {
  ADD_TITLE = "Add Goal",
  VERSION_TITLE = "New Version",
  REOPEN_TITLE = "Reopen Goal",
  HISTORY_TITLE = "Version History",
  GOAL_LABEL = "Goal",
  STRATEGY_LABEL = "Strategy and Support",
  CRITERIA_LABEL = "Success Criteria",
  FROM_LABEL = "Effective From",
  TO_LABEL = "Effective Until",
  OWNERS_LEGEND = "Responsible Teachers",
  OWNERS_PLACEHOLDER = "Select Teachers",
  NO_SUPPORTS = "This student has no support teacher to choose from.",
  SAVE = "Save Goal",
  SAVE_VERSION = "Save Version",
  REASON_LABEL = "Reason",
  REOPEN_CONFIRM = "Reopen Goal",
  KEEP = "Keep Achieved",
  GOAL_REQUIRED = "Write the goal.",
  STRATEGY_REQUIRED = "Write the strategy and support.",
  CRITERIA_REQUIRED = "Write the success criteria.",
  FROM_REQUIRED = "Pick the day the goal starts.",
  DATE_ORDER = "The end must not be before the start.",
  REASON_REQUIRED = "A reason is required.",
  CLOSE = "Close",
}

export enum GuardianText {
  BRAND = "Learnspace",
  PORTAL = "Family Portal",
  SIGN_IN_TITLE = "Sign In",
  SIGN_IN_INTRO = "Enter the email address your school has for you. We will send you a code.",
  CODE_INTRO = "We sent a six digit code to",
  CODE_HINT = "The code works for 10 minutes. Check your spam folder if you do not see it.",
  EMAIL = "Email",
  CODE = "Code",
  SEND_CODE = "Send Code",
  SIGN_IN = "Sign In",
  USE_OTHER_EMAIL = "Use Another Email",
  SEND_AGAIN = "Send Again",
  SIGN_OUT = "Sign Out",
  CODE_SENT = "If this email is on file, a code is on its way.",
  CODE_WRONG = "That code is wrong or has expired.",
  CODE_TOO_MANY = "Too many wrong codes. Ask for a new code.",
  EMAIL_INVALID = "Enter a valid email address.",
  CODE_INVALID = "Enter the six digit code.",
  SIGN_IN_FAILED = "We could not sign you in. Please try again.",
  CHECKING = "Checking your session...",
  REPORTS_TITLE = "Reports",
  ALL_CHILDREN = "All Children",
  CHILD = "Child",
  NO_REPORTS_TITLE = "No reports yet",
  NO_REPORTS_MESSAGE = "When the school shares a report about your child, it will appear here.",
  NEW = "New",
  READ = "Read",
  PUBLISHED = "Shared",
  BACK = "Back to Reports",
  GOALS = "Goals",
  PROGRESS = "How it went",
  STRENGTHS = "Strengths",
  SUPPORT_NEEDS = "What helps",
  HOME_SCHOOL = "Home and school",
  WEEKS_OF_EVIDENCE = "weeks observed",
  GOAL_ACHIEVED = "Achieved",
  GOAL_ACTIVE = "In progress",
  MARK_AS_READ = "Mark as Read",
  READ_ON = "You read this on",
  REPLACED = "The school shared a newer version of this report. This one is kept for reference.",
  LOAD_FAILED_TITLE = "Could not load",
  LOAD_FAILED_MESSAGE = "Please try again in a moment.",
  NOT_FOUND_TITLE = "Report not found",
  NOT_FOUND_MESSAGE = "This report does not exist or is not about your child.",
  MARKED_READ = "Marked as read",
  MARK_FAILED = "Could not mark this report as read.",
}

export enum IepPublishText {
  TITLE = "Shared with Guardians",
  NOT_SHARED = "Not shared with guardians yet.",
  PUBLISH = "Publish to Guardians",
  PUBLISH_AGAIN = "Publish Again",
  CONFIRM_TITLE = "Publish to Guardians",
  CONFIRM_MESSAGE = "Guardians of this student will see a summary in words: goals, how they went, strengths, and what helps. Scores, strategies, authors, and review comments are not shared. You cannot take it back, only replace it with a newer version.",
  DONE = "Report published to guardians",
  SHARED = "Shared",
  BY = "by",
  VERSION = "Report version",
  READ_COUNT = "guardians have read it",
  NEWER_NOT_SHARED = "A newer version is approved but not shared yet.",
  NO_GUARDIANS_LISTED = "No guardian is listed for this publication.",
  READ = "Read",
  NOT_READ = "Not read yet",
  COLUMN = "Shared",
  NOT_SHARED_CELL = "Not shared",
}

export enum IepStepText {
  ADD_GOAL = "Add the first goal to start the plan.",
  ALL_ACHIEVED = "Every goal is achieved. Add a goal or reopen one.",
  ASSIGN_OWNER = "Give an active goal a responsible teacher.",
  MARK_READY = "Mark the plan ready to start weekly evidence.",
  ASK_COORDINATOR = "Ask the SE coordinator to mark the plan ready.",
  REPORTS_NEED_EVIDENCE = "Reports are built from submitted weekly evidence. Submit a week first.",
  NO_PERIOD_WITH_EVIDENCE = "No submitted evidence yet. Submit a week of weekly evidence first.",
  NO_PERIOD_OF_TYPE = "No period of this type has submitted evidence yet.",
  ALL_PERIODS_TAKEN = "Every period with evidence already has a report that is in review or approved.",
}

export enum IepReportListText {
  TYPES = "Report types",
  EMPTY_WEEKLY = "No weekly reports yet.",
  EMPTY_MONTHLY = "No monthly reports yet.",
  EMPTY_MID_SEMESTER = "No mid semester reports yet.",
  EMPTY_SEMESTER = "No semester reports yet.",
  GENERATING = "Report for",
}

export enum IepOverviewText {
  BACK_TO_IEP = "Back to Student IEP",
  THIS_WEEK = "This Week",
  REPORTS = "Reports",
  PLAN = "Plan",
  WRITE_THIS_WEEK = "Write This Week's Evidence",
  VIEW_THIS_WEEK = "View This Week",
  SEE_ALL_WEEKS = "See All Weeks",
  SEE_ALL_REPORTS = "See All Reports",
  NO_REPORTS = "No reports yet.",
  SHARED = "Shared",
}
