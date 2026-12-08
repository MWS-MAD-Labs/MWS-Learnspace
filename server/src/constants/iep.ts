import { IepReportType } from "../generated/prisma/client";
// Where a plan stands: none yet, being written, ready (marked by the coordinator), or closed (its report was made).
export enum IepPlanStatus {
  NOT_STARTED = "NOT_STARTED",
  DRAFT = "DRAFT",
  READY = "READY",
  CLOSED = "CLOSED",
}

// The lists of /iep a coordinator or a director works from.
// Why a student was passed over when the week is submitted.
export enum IepWeekSubmitSkip {
  NOT_READY = "NOT_READY",
  ALREADY_SUBMITTED = "ALREADY_SUBMITTED",
  REFUSED = "REFUSED",
}

// Why a week was passed over when the coordinator decides on it: it is not in review, or an achievement of it is final so it cannot be reopened.
export enum IepWeekReviewSkip {
  NOT_IN_REVIEW = "NOT_IN_REVIEW",
  FINAL = "FINAL",
}

// What the coordinator decides about the plan of a week.
export enum IepWeekDecision {
  APPROVE = "APPROVE",
  REQUEST_REVISION = "REQUEST_REVISION",
}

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

// What a reviewer does with a report. The decision stored in the trail says which stage it was.
// What the SE teacher does with the delivery of an approved report to the guardians.
export enum IepDeliveryAction {
  SEND_NOW = "SEND_NOW",
}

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

export enum IepNarrativeMessage {
  NOT_FOUND = "Narrative text not found",
  INVALID_SCORE = "Score must be a whole number from 1 to 5",
}

export enum IepErrorMessage {
  INVALID_ID = "Invalid id",
  INVALID_PAGE = "Page must be a positive whole number",
  INVALID_PAGE_SIZE = "Size must be a whole number from 1 to 100",
  INVALID_PLAN_STATUS = "Plan status must be NOT_STARTED, DRAFT, READY or CLOSED",
  INVALID_QUEUE = "Queue must be ALL, READY_TO_MARK or REPORTS_TO_REVIEW",
  INVALID_SEARCH = "Search must be at most 100 characters",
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
  GOAL_TEXT_TOO_LONG = "The points together are too long: keep the goal and the strategy each within 2000 letters",
  SHORT_GOAL_NOT_FOUND = "Short term goal not found",
  SHORT_GOAL_TWICE = "A short term goal can start only one goal at a time",
  GOAL_DELETE_DENIED = "A goal of a week whose plan is approved cannot be deleted. Ask the SE coordinator to send that week back first",
  GOAL_NOT_IN_WEEK = "This goal was written for a later week",
  GOAL_NOT_ACTIVE = "Only an active goal can get a new version",
  GOAL_NOT_ACHIEVED = "Only an achieved goal can be reopened",
  GOAL_HAS_EVIDENCE = "This goal has weekly evidence. It cannot be deleted",
  VERSION_CONFLICT = "The IEP was changed by someone else. Reload and try again.",
  NO_PLAN = "This student has no IEP yet",
  PLAN_NOT_FOUND = "Plan not found",
  WEEK_NOT_FOUND = "Week not found",
  WEEK_OUTSIDE_SEMESTER = "The week must stay inside its semester",
  WEEK_STARTED = "A week that has started keeps its dates",
  WEEK_IN_PAST = "A week cannot start today or before",
  WEEK_SEMESTER_EDGE = "The first day of the semester and its last day stay",
  WEEK_NEIGHBOR_LOCKED = "The week beside it has started or is locked, so its day stays",
  WEEK_NEIGHBOR_EMPTY = "The week beside it would be left with no day",
  WEEK_LOCKED = "A plan of this week already has submitted evidence or a report",
  WEEK_DATES_ORDER = "The week must end on or after its first day",
  PLAN_CLOSED = "This plan is closed: its report was made",
  PLAN_NOT_DRAFT = "A plan that is ready cannot be changed. Ask the SE coordinator to put it back to draft first",
  PLAN_NOT_ENDED = "The report is made once the weeks of the plan are over",
  EVIDENCE_WEEK_OUTSIDE_PLAN = "This week is not one of the weeks of the plan",
  NOT_READY_YET = "An IEP is ready only with an active goal that has a responsible teacher",
  INVALID_DATE = "Write the date as YYYY-MM-DD",
  INVALID_WEEK = "Week starting must be a date, written as YYYY-MM-DD",
  WEEK_IN_FUTURE = "Evidence cannot be written for a week that has not started",
  INVALID_SCORE = "Score must be a whole number from 1 to 5",
  MONTH_NOTES_NOT_LAST_WEEK = "The observation and the recommendations for the month are written in the last week of the month",
  MONTH_NOTES_REQUIRED = "The last week of the month needs its observation and its recommendations",
  SCORE_BELOW_PREVIOUS = "A score cannot be lower than the week before",
  ACHIEVEMENT_SCORE = "Only a score of 4 or 5 can confirm that a goal is achieved",
  DUPLICATE_GOAL_ENTRY = "A goal can appear only once in a week",
  EVIDENCE_NEEDS_READY_PLAN = "Evidence can be written once the IEP is ready",
  EVIDENCE_NEEDS_APPROVED_WEEK = "The plan of this week must be approved before it is scored",
  WEEK_PLAN_NOT_OPEN = "The plan of this week is in review or approved, so its goals cannot be changed",
  WEEK_PLAN_NOT_SUBMITTABLE = "The plan of this week is not a draft or a revision",
  WEEK_PLAN_NOT_IN_REVIEW = "The plan of this week is not waiting for a decision",
  WEEK_PLAN_NEEDS_GOAL = "Write at least one active goal that someone is responsible for before sending the plan",
  WEEK_PLAN_OPEN_NOTES = "Resolve the notes of the coordinator before sending the plan",
  NARRATIVE_STUDENT_TWICE = "A student can be in one group only",
  NARRATIVE_ONE_REST = "Only one group can be for everyone",
  NARRATIVE_STUDENT_UNKNOWN = "A student of the groups has no approved plan this week",
  REVISION_NEEDS_ITEMS = "Say what to revise: choose a goal, the part to change, and write a note",
  REVISION_ONLY_ON_REQUEST = "Only a request for revision names goals to revise",
  REVISION_GOAL_UNKNOWN = "A goal to revise is not an active goal of this week",
  WEEK_PLAN_NEEDS_PREVIOUS_WEEK = "Submit the scores of the week before first",
  EVIDENCE_NEEDS_ENTRY = "Add at least one goal before submitting",
  EVIDENCE_NEEDS_WEEK_NOTES = "Write the strengths, the challenges and at least one point for the home before submitting",
  EVIDENCE_NOT_FOUND = "No draft was saved for this week",
  EVIDENCE_LOCKED = "This week was submitted. A manager can reopen it",
  ATTACHMENT_NOT_FOUND = "Attachment not found",
  ATTACHMENT_NO_FILE = "Choose a file to add",
  ATTACHMENT_TOO_BIG = "A photo may be 10 MB at most",
  ATTACHMENT_TYPE = "Only JPEG, PNG and WebP photos can be added",
  EVIDENCE_PHOTO_REQUIRED = "Add at least one photo of the week before sending",
  PHOTO_STUDENT_UNKNOWN = "A student of the photo has no open plan this week",
  PHOTO_NOT_FOUND = "Photo not found",
  PHOTO_NEEDS_STUDENT = "A photo needs at least one student. Remove it instead",
  ATTACHMENT_TOO_MANY = "A week may have 6 photos at most",
  ATTACHMENT_IMAGE_UNREADABLE = "The photo could not be read. Choose another one",
  ATTACHMENT_IMAGE_TOO_SMALL = "The photo is too small. Use one of at least 800 x 600 pixels",
  EVIDENCE_VERSION_NOT_FOUND = "This version of the week was not found",
  EVIDENCE_NOT_DRAFT = "Only a draft can be discarded. A submitted week is reopened instead",
  EVIDENCE_NOT_SUBMITTED = "Only a submitted week can be reopened",
  EVIDENCE_GOAL_UNKNOWN = "A goal in this week is not an active goal of this student",
  EVIDENCE_GOAL_STALE = "A goal was changed after you opened it. Reload and try again.",
  EVIDENCE_GOAL_NOT_YOURS = "You are not responsible for one of these goals",
  EVIDENCE_REOPEN_ACHIEVED = "This week achieved a goal that is still achieved. Reopen the goal first",
  INVALID_REPORT_TYPE = "Report type must be WEEKLY, MONTHLY, MID_SEMESTER or SEMESTER",
  INVALID_REPORT_STATUS = "Status must be GENERATED, EDITOR_REVIEW, REVISION_REQUESTED or APPROVED",
  INVALID_REPORT_QUEUE = "Queue must be AWAITING, REVISION_REQUESTED, APPROVED or ALL",
  INVALID_REPORT_SIZE = "Size must be a whole number from 1 to 100",
  COMMENT_REQUIRED = "A comment is required to ask for a revision",
  REPORT_NOT_FOUND = "Report not found",
  REPORT_COVERAGE_INCOMPLETE = "Some weeks of this period still have no submitted evidence",
  REPORT_SUMMARY_NOT_READY = "The weekly reports of these weeks are not approved yet:",
  WEEK_NO_SCHOOL = "There is no school this week",
  REPORT_STALE = "The evidence changed since this report was generated. Generate it again",
  REPORT_NOT_APPROVED = "Only an approved report can be published",
  REPORT_ALREADY_PUBLISHED = "This version of the report is already published",
  REPORT_NO_GUARDIAN = "This student has no guardian with an email in Central",
  NOTICE_NOT_PUBLISHED = "This report is not shared with the guardians yet",
  NOTICE_NOTHING_TO_RESEND = "Every guardian already got the email",
  NOTICE_PORTAL_CLOSED = "The family portal is closed. The email goes when it opens",
  DELIVERY_NOT_ALLOWED = "Only an approved weekly report or one of the semester can be sent to the guardians on a schedule",
  DELIVERY_DATE_INVALID = "Choose a day from today to 60 days ahead",
  DELIVERY_NOTE_NO_GUARDIAN = "The student has no active guardian to send it to",
  DELIVERY_NOTE_STALE = "The report changed after it was approved",
  DELIVERY_NOTE_FAILED = "The report could not be sent",
  REVISION_REASON_PREFIX = "Revision requested:",
  REPORT_NARRATIVE_NOT_ALLOWED = "Only a monthly, mid semester or semester report that was not sent for review can have a narrative",
  REPORT_NARRATIVE_REQUIRED = "The narrative is required",
  REPORT_GOAL_NOTES_NOT_ALLOWED = "Only a mid semester report can have a note for each goal",
  REPORT_GOAL_NOTE_UNKNOWN = "A note is for a goal that is not in the report",
  REPORT_MID_NEEDS_MONTHS = "The monthly reports of these months are not approved yet:",
  REPORT_NOT_SUBMITTABLE = "Only a generated report, or one that needs a revision, can be sent for review",
  REPORT_NOT_IN_REVIEW = "This report is not waiting for this review",
  REPORT_VERSION_MISMATCH = "The report was generated again. Reload and try again.",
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

// How a sheet of a report words itself: a week says "this week", a month or a semester says "this period".
export type IepReportWords = { when: string; progress: string; observation: string; recommendations: string; addressed: string; earlier: string; strengths: string; challenges: string };

const WEEK_WORDS: IepReportWords = { when: "Week/Date", progress: "Progress Monitoring", observation: "Narrative Summary", recommendations: "Recommendations for Parents", addressed: "IEP Goal(s) addressed this week", earlier: "Earlier Weeks", strengths: "Strengths Observed This Week", challenges: "Challenges / Areas Needing Support" };
const PERIOD_WORDS: IepReportWords = { when: "Period", progress: "Quantitative Progress Monitoring", observation: "Narrative Summary", recommendations: "Recommendations for Parents", addressed: "IEP Goal(s) addressed this period", earlier: "Progress by Week", strengths: "Strengths Observed This Period", challenges: "Challenges / Areas Needing Support" };

// The month is told as the school writes it: what the teacher saw of the month is its descriptive observation.
const MONTH_WORDS: IepReportWords = { ...PERIOD_WORDS, observation: "Descriptive Observation" };

export const IEP_REPORT_WORDS: Record<"WEEKLY" | "MONTHLY" | "MID_SEMESTER" | "SEMESTER", IepReportWords> = { WEEKLY: WEEK_WORDS, MONTHLY: MONTH_WORDS, MID_SEMESTER: PERIOD_WORDS, SEMESTER: PERIOD_WORDS };

// The reports that go to the guardians on their own day: the weekly one when its week ends, the monthly one when its month ends, the one of
// the middle of the semester when it ends, and the one of the semester when the semester ends.
export const DELIVERED_BY_SCHEDULE: readonly IepReportType[] = [IepReportType.WEEKLY, IepReportType.MONTHLY, IepReportType.MID_SEMESTER, IepReportType.SEMESTER];

// What is said under each goal of the mid semester report: how it began, what was done, where it stands.
export const IEP_GOAL_ACHIEVEMENT_TITLE = "Goal Achievement";
export const isDeliveredBySchedule = (type: IepReportType) => DELIVERED_BY_SCHEDULE.includes(type);

// Why a student is named in the overview of all students.
export enum IepOverviewReason {
  OVERDUE_WEEKS = "OVERDUE_WEEKS",
  PLAN_NOT_READY = "PLAN_NOT_READY",
  REPORT_WAITING = "REPORT_WAITING",
}

// Why the goals of the plan written for many students did not reach one of them.
export enum IepPlanBoardSkip {
  PLAN_NOT_FILLABLE = "PLAN_NOT_FILLABLE",
  NOT_YOUR_STUDENT = "NOT_YOUR_STUDENT",
  NO_PLAN = "NO_PLAN",
  GOALS_PRESENT = "GOALS_PRESENT",
}

export enum IepBoardErrorMessage {
  INVALID_MONTH = "Month must be YYYY-MM",
  INVALID_SEMESTER = "Semester must be an id",
  PERIOD_ONE_OF = "Give a month or a semester, not both",
  STUDENT_TWICE = "A student can be in only one group",
  ONE_REST = "Only one group can be for everyone",
  GROUP_NEEDS_STUDENTS = "A group that is not for everyone needs students",
  INVALID_PERIOD_START = "Period start must be YYYY-MM-DD",
  GROUP_NOT_FOUND = "Group of goals not found",
  GROUP_NOT_YOURS = "Only the SE teacher of the students of a group can change it",
  GROUP_LOCKED = "The plan of the week of a student of this group is in review or approved",
  GROUP_NO_PLAN = "A student of the group has no plan for the week",
}
