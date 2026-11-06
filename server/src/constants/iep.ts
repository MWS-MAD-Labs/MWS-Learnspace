// Where a student stands: no plan yet, a plan being written, or a plan that is ready.
export enum IepPlanStatus {
  NOT_STARTED = "NOT_STARTED",
  DRAFT = "DRAFT",
  READY = "READY",
}

// What is still to do for a student, shown in the list.
export enum IepOutstanding {
  NO_SUPPORT_TEACHER = "NO_SUPPORT_TEACHER",
  NO_PLAN = "NO_PLAN",
  NO_ACTIVE_GOAL = "NO_ACTIVE_GOAL",
  GOAL_WITHOUT_OWNER = "GOAL_WITHOUT_OWNER",
  NOT_READY = "NOT_READY",
}

export enum IepErrorMessage {
  INVALID_ID = "Invalid id",
  INVALID_PAGE = "Page must be a positive whole number",
  INVALID_PAGE_SIZE = "Size must be a whole number from 1 to 100",
  INVALID_PLAN_STATUS = "Plan status must be NOT_STARTED, DRAFT or READY",
  DATE_ORDER = "The end date must not be before the start date",
  DUPLICATE_OWNER = "Each responsible teacher can appear only once",
  CONFIRM_REQUIRED = "Confirm that the goal is reopened",
  REASON_REQUIRED = "A reason is required to reopen a goal",
  STUDENT_NOT_FOUND = "Student not found",
  GOAL_NOT_FOUND = "Goal not found",
  NO_SUPPORT_TEACHER = "Assign an SE Teacher in Central before writing this IEP",
  OWNER_NOT_SUPPORTING = "A responsible teacher must be a support teacher of this student",
  GOAL_NOT_ACTIVE = "Only an active goal can get a new version",
  GOAL_NOT_ACHIEVED = "Only an achieved goal can be reopened",
  VERSION_CONFLICT = "The IEP was changed by someone else. Reload and try again.",
  NO_PLAN = "This student has no IEP yet",
  NOT_READY_YET = "An IEP is ready only with an active goal that has a responsible teacher",
}
