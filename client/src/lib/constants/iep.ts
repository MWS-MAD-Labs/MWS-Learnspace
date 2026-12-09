// Same values as the server (server/src/constants/iep.ts and the Prisma enums).
export enum IepPlanStatus {
  NOT_STARTED = "NOT_STARTED",
  DRAFT = "DRAFT",
  READY = "READY",
  CLOSED = "CLOSED",
}

// The plan of one week: written, sent to the coordinator, sent back, approved.
export enum IepWeekPlanStatus {
  DRAFT = "DRAFT",
  IN_REVIEW = "IN_REVIEW",
  REVISION_REQUESTED = "REVISION_REQUESTED",
  APPROVED = "APPROVED",
}

// The part of a goal a note asks to change.
export enum IepNoteField {
  GOAL = "GOAL",
  STRATEGY = "STRATEGY",
  BOTH = "BOTH",
}

// Which form of new goals is shown: those for everyone, or those for named groups.
export enum IepBoardMode {
  EVERYONE = "EVERYONE",
  GROUPS = "GROUPS",
}

export enum IepWeekDecision {
  APPROVE = "APPROVE",
  REQUEST_REVISION = "REQUEST_REVISION",
}

export enum IepOutstanding {
  NO_SUPPORT_TEACHER = "NO_SUPPORT_TEACHER",
  NO_PLAN = "NO_PLAN",
  NO_ACTIVE_GOAL = "NO_ACTIVE_GOAL",
  GOAL_WITHOUT_OWNER = "GOAL_WITHOUT_OWNER",
  NOT_READY = "NOT_READY",
}

export enum SpecialNeedType {
  LEARNING = "LEARNING",
  COGNITIVE = "COGNITIVE",
  COMMUNICATION = "COMMUNICATION",
  SOCIAL_EMOTIONAL = "SOCIAL_EMOTIONAL",
  PHYSICAL = "PHYSICAL",
  SENSORY = "SENSORY",
  OTHER = "OTHER",
}

// What made a version of the evidence of a week: a save, a submit, or an older version written again.
export enum IepEvidenceVersionAction {
  SAVED = "SAVED",
  SUBMITTED = "SUBMITTED",
  RESTORED = "RESTORED",
}

// How an approved weekly report goes to the guardians, and what the coordinator does about it.
export enum IepDeliveryState {
  SCHEDULED = "SCHEDULED",
  HELD = "HELD",
  SENT = "SENT",
  FAILED = "FAILED",
}

export enum IepDeliveryAction {
  SEND_NOW = "SEND_NOW",
}

// What became of the email that told a guardian address a report was waiting.
export enum IepNoticeState {
  SENT = "SENT",
  FAILED = "FAILED",
  SKIPPED = "SKIPPED",
}

// Where a goal stands with the coordinator: written, waiting for review, or approved.
export enum IepGoalReviewStatus {
  DRAFT = "DRAFT",
  PENDING_REVIEW = "PENDING_REVIEW",
  APPROVED = "APPROVED",
}

export enum IepGoalDecision {
  APPROVE = "APPROVE",
  REQUEST_REVISION = "REQUEST_REVISION",
}

export enum IepGoalStatus {
  ACTIVE = "ACTIVE",
  ACHIEVED = "ACHIEVED",
}

export enum IepReadiness {
  DRAFT = "DRAFT",
  READY = "READY",
}

// Where one week of evidence stands (same values as the server).
// What a file of the evidence can be, as the server says.
export enum IepAttachmentType {
  JPEG = "JPEG",
  PNG = "PNG",
  WEBP = "WEBP",
  PDF = "PDF",
}

export enum IepEvidenceState {
  NOT_STARTED = "NOT_STARTED",
  DRAFT = "DRAFT",
  SUBMITTED = "SUBMITTED",
}

// Same values as the server (Prisma enums and server/src/constants/iep.ts).
export enum IepReportType {
  WEEKLY = "WEEKLY",
  MONTHLY = "MONTHLY",
  MID_SEMESTER = "MID_SEMESTER",
  SEMESTER = "SEMESTER",
}

export enum IepReportStatus {
  GENERATED = "GENERATED",
  EDITOR_REVIEW = "EDITOR_REVIEW",
  REVISION_REQUESTED = "REVISION_REQUESTED",
  APPROVED = "APPROVED",
}

export enum IepReviewDecision {
  SUBMITTED = "SUBMITTED",
  COORDINATOR_APPROVED = "COORDINATOR_APPROVED",
  COORDINATOR_REVISION_REQUESTED = "COORDINATOR_REVISION_REQUESTED",
  DIRECTOR_APPROVED = "DIRECTOR_APPROVED",
  DIRECTOR_REVISION_REQUESTED = "DIRECTOR_REVISION_REQUESTED",
}

export enum IepReviewCommand {
  APPROVE = "APPROVE",
  REQUEST_REVISION = "REQUEST_REVISION",
}

export enum IepReportQueue {
  AWAITING = "AWAITING",
  REVISION_REQUESTED = "REVISION_REQUESTED",
  APPROVED = "APPROVED",
  ALL = "ALL",
}

// Why a student is named in the overview of all students (same values as the server).
export enum IepOverviewReason {
  OVERDUE_WEEKS = "OVERDUE_WEEKS",
  PLAN_NOT_READY = "PLAN_NOT_READY",
  REPORT_WAITING = "REPORT_WAITING",
}

// Why the goals of the plan written for many did not reach a student (same values as the server).
export enum IepPlanBoardSkip {
  PLAN_NOT_FILLABLE = "PLAN_NOT_FILLABLE",
  NOT_YOUR_STUDENT = "NOT_YOUR_STUDENT",
  NO_PLAN = "NO_PLAN",
  GOALS_PRESENT = "GOALS_PRESENT",
}

// Stands for "every plan" in the status select, which works with text values.
export const ALL_PLAN_STATUSES = "ALL";

// The lists of students a coordinator or a director works from, as the server names them.
// The lists of reports a reviewer works from, as the server names them.
export enum IepReviewQueue {
  AWAITING = "AWAITING",
  REVISION_REQUESTED = "REVISION_REQUESTED",
  APPROVED = "APPROVED",
  ALL = "ALL",
}

export enum IepQueue {
  ALL = "ALL",
  READY_TO_MARK = "READY_TO_MARK",
  REPORTS_TO_REVIEW = "REPORTS_TO_REVIEW",
}

// The same for every type and every status of report.
export const ALL_REPORT_TYPES = "ALL";

// And for the goals of a plan, besides active and achieved.
export const ALL_GOAL_STATUSES = "ALL";
export const ALL_REPORT_STATUSES = "ALL";

// What a week of a report period came to, as the server says it (docs/server/api-iep.md, "Kelengkapan periode").
export enum IepCoverageStatus {
  SUBMITTED = "SUBMITTED",
  DRAFT = "DRAFT",
  MISSING = "MISSING",
  HOLIDAY = "HOLIDAY",
  NO_GOAL = "NO_GOAL",
  NOT_READY = "NOT_READY",
  EXCUSED = "EXCUSED",
  UPCOMING = "UPCOMING",
}

// The reports that go to the guardians by themselves once approved, the weekly one, the monthly one, the one of the middle of the semester and the one of the semester.
export const DELIVERED_BY_SCHEDULE: readonly IepReportType[] = [IepReportType.WEEKLY, IepReportType.MONTHLY, IepReportType.MID_SEMESTER, IepReportType.SEMESTER];

// The fields of the week a revision of a weekly report can name. The ones that name a goal, a point or a photo say which with `ref`.
export enum IepRevisionTarget {
  SCORE = "SCORE",
  STRATEGY = "STRATEGY",
  RESPONSE = "RESPONSE",
  STRENGTHS = "STRENGTHS",
  CHALLENGES = "CHALLENGES",
  SPECIAL_NOTE = "SPECIAL_NOTE",
  HOME_POINT = "HOME_POINT",
  PHOTO = "PHOTO",
}
