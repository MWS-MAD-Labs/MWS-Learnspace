// Where a plan stands: none yet, being written, ready (marked by the coordinator), or closed (its report was made).
export enum IepPlanStatus {
  NOT_STARTED = "NOT_STARTED",
  DRAFT = "DRAFT",
  READY = "READY",
  CLOSED = "CLOSED",
}

// The lists of /iep a coordinator or a director works from.
export enum IepQueue {
  ALL = "ALL",
  READY_TO_MARK = "READY_TO_MARK",
  REPORTS_TO_REVIEW = "REPORTS_TO_REVIEW",
}

// What is still to do for a student, shown in the list.
export enum IepOutstanding {
  NO_SUPPORT_TEACHER = "NO_SUPPORT_TEACHER",
  NO_PLAN = "NO_PLAN",
  NO_ACTIVE_GOAL = "NO_ACTIVE_GOAL",
  GOAL_WITHOUT_OWNER = "GOAL_WITHOUT_OWNER",
  NOT_READY = "NOT_READY",
}

// Where one week of evidence stands. Nothing is stored until the first save.
export enum IepEvidenceState {
  NOT_STARTED = "NOT_STARTED",
  DRAFT = "DRAFT",
  SUBMITTED = "SUBMITTED",
}

// Which review a queue is for: the coordinator's or the director's.
export enum IepReviewStage {
  COORDINATOR = "COORDINATOR",
  DIRECTOR = "DIRECTOR",
}

// What a reviewer does with a report. The decision stored in the trail says which stage it was.
export enum IepReviewCommand {
  APPROVE = "APPROVE",
  REQUEST_REVISION = "REQUEST_REVISION",
}

// The filter of a review queue.
export enum IepReportQueue {
  AWAITING = "AWAITING",
  REVISION_REQUESTED = "REVISION_REQUESTED",
  APPROVED = "APPROVED",
  ALL = "ALL",
}

export enum IepErrorMessage {
  INVALID_ID = "Invalid id",
  INVALID_PAGE = "Page must be a positive whole number",
  INVALID_PAGE_SIZE = "Size must be a whole number from 1 to 100",
  INVALID_PLAN_STATUS = "Plan status must be NOT_STARTED, DRAFT, READY or CLOSED",
  INVALID_QUEUE = "Queue must be ALL, READY_TO_MARK or REPORTS_TO_REVIEW",
  INVALID_VERSION = "The version must be a whole number",
  CONFIRM_REQUIRED = "Confirm that the goal is reopened",
  REASON_REQUIRED = "A reason is required to reopen a goal",
  STUDENT_NOT_FOUND = "Student not found",
  GOAL_NOT_FOUND = "Goal not found",
  NOTE_NOT_FOUND = "Note not found",
  NOTE_TEXT_REQUIRED = "Write the note",
  NOTE_RESOLVED = "This note was already resolved",
  NOTE_NOT_YOURS = "Only the coordinator who wrote a note can withdraw it",
  PLAN_HAS_OPEN_NOTES = "The plan has notes that are not resolved yet. The SE Teacher resolves them first",
  NO_SUPPORT_TEACHER = "Assign an SE Teacher in Central before writing this IEP",
  POINT_ONE_LINE = "A point is one line",
  PLAN_HAS_ACTIVITY = "Evidence or reports were already made. The plan cannot be deleted.",
  GOAL_DELETE_DENIED = "A goal of a plan that is ready cannot be deleted. Ask the SE coordinator to put the plan back to draft first",
  PLAN_DELETE_DENIED = "A plan that is ready cannot be deleted. Ask the SE coordinator to put it back to draft first",
  GOAL_NOT_ACTIVE = "Only an active goal can get a new version",
  GOAL_NOT_ACHIEVED = "Only an achieved goal can be reopened",
  GOAL_HAS_EVIDENCE = "This goal has weekly evidence. It cannot be deleted",
  VERSION_CONFLICT = "The IEP was changed by someone else. Reload and try again.",
  NO_PLAN = "This student has no IEP yet",
  PLAN_NOT_FOUND = "Plan not found",
  PLAN_START_NOT_MONDAY = "A plan starts on a Monday",
  PLAN_WEEKS = "A plan lasts one week",
  PLAN_OVERLAP = "This student already has a plan in these weeks",
  PLAN_CLOSED = "This plan is closed: its report was made",
  PLAN_NOT_DRAFT = "A plan that is ready cannot be changed. Ask the SE coordinator to put it back to draft first",
  NO_PLAN_TO_COPY = "There is no earlier plan to copy goals from",
  NO_GOAL_TO_COPY = "The earlier plan has no active goal to copy",
  PLAN_NOT_ENDED = "The report is made once the weeks of the plan are over",
  EVIDENCE_WEEK_OUTSIDE_PLAN = "This week is not one of the weeks of the plan",
  NOT_READY_YET = "An IEP is ready only with an active goal that has a responsible teacher",
  INVALID_DATE = "Write the date as YYYY-MM-DD",
  INVALID_WEEK = "Week starting must be a Monday, written as YYYY-MM-DD",
  WEEK_IN_FUTURE = "Evidence cannot be written for a week that has not started",
  INVALID_SCORE = "Score must be a whole number from 1 to 5",
  ACHIEVEMENT_SCORE = "Only a score of 4 or 5 can confirm that a goal is achieved",
  DUPLICATE_GOAL_ENTRY = "A goal can appear only once in a week",
  EVIDENCE_NEEDS_READY_PLAN = "Evidence can be written once the IEP is ready",
  EVIDENCE_NEEDS_ENTRY = "Add at least one goal before submitting",
  EVIDENCE_NOT_FOUND = "No draft was saved for this week",
  EVIDENCE_LOCKED = "This week was submitted. A manager can reopen it",
  EVIDENCE_NOT_DRAFT = "Only a draft can be discarded. A submitted week is reopened instead",
  EVIDENCE_NOT_SUBMITTED = "Only a submitted week can be reopened",
  EVIDENCE_GOAL_UNKNOWN = "A goal in this week is not an active goal of this student",
  EVIDENCE_GOAL_STALE = "A goal was changed after you opened it. Reload and try again.",
  EVIDENCE_GOAL_NOT_YOURS = "You are not responsible for one of these goals",
  EVIDENCE_REOPEN_ACHIEVED = "This week achieved a goal that is still achieved. Reopen the goal first",
  INVALID_REPORT_TYPE = "Report type must be WEEKLY, MONTHLY, MID_SEMESTER or SEMESTER",
  INVALID_REPORT_STATUS = "Status must be GENERATED, COORDINATOR_REVIEW, REVISION_REQUESTED, DIRECTOR_REVIEW or APPROVED",
  INVALID_REPORT_QUEUE = "Queue must be AWAITING, REVISION_REQUESTED, APPROVED or ALL",
  INVALID_REPORT_STAGE = "Stage must be COORDINATOR or DIRECTOR",
  INVALID_REPORT_SIZE = "Size must be a whole number from 1 to 100",
  COMMENT_REQUIRED = "A comment is required to ask for a revision",
  REPORT_NOT_FOUND = "Report not found",
  REPORT_NO_EVIDENCE = "No submitted weekly evidence was found in this period",
  ALLOWANCE_NOT_NEEDED = "Nothing to allow: every week asked for is written, or none was written yet",
  ALLOWANCE_REASON_REQUIRED = "Say why the report goes on before every week was written",
  REPORT_COVERAGE_INCOMPLETE = "Some weeks of this period still have no submitted evidence",
  REPORT_PERIOD_NOT_ENDED = "This period has not ended yet",
  SUMMARY_TYPE = "A summary is made for a month, a mid semester or a semester",
  MONTH_NOT_FIRST = "A month starts on its first day",
  MONTH_OUTSIDE_YEAR = "This month is not in an academic year",
  SEMESTER_NOT_FOUND = "No semester starts on this day",
  SEMESTER_NO_HALF = "Central has not sent the middle of this semester yet",
  SUMMARY_NO_PLAN_REPORT = "No approved plan report ends in this period",
  WEEK_NO_SCHOOL = "There is no school this week",
  REPORT_NEEDS_READY_PLAN = "Reports can be made once the IEP is ready",
  REPORT_STALE = "The evidence changed since this report was generated. Generate it again",
  REPORT_NOT_APPROVED = "Only an approved report can be published",
  REPORT_ALREADY_PUBLISHED = "This version of the report is already published",
  REPORT_NO_GUARDIAN = "This student has no guardian with an email in Central",
  REPORT_NOT_SUBMITTABLE = "Only a generated report, or one that needs a revision, can be sent for review",
  REPORT_NOT_IN_REVIEW = "This report is not waiting for this review",
  REPORT_VERSION_MISMATCH = "The report was generated again. Reload and try again.",
  REPORT_IN_REVIEW = "This report is in review. Ask the reviewer for a revision first",
  REPORT_APPROVED_CURRENT = "This report is approved and its evidence has not changed",
  REPORT_UNCHANGED = "Nothing changed since this report was generated",
  REPORT_NOT_DELETABLE = "Only a report that was never sent for review or published can be deleted",
}

// What a week of a report period came to: written, or why it is not asked for, or missing.
export enum IepCoverageStatus {
  SUBMITTED = "SUBMITTED",
  DRAFT = "DRAFT",
  MISSING = "MISSING",
  HOLIDAY = "HOLIDAY",
  NO_GOAL = "NO_GOAL",
  EXCUSED = "EXCUSED",
  UPCOMING = "UPCOMING",
}
