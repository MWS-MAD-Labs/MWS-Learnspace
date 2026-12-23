// The plan of a year: a goal is reviewed one by one, and the teacher picks the goals of a week.

// Where a goal stands with the coordinator.
export enum IepGoalReviewStatus {
  DRAFT = "DRAFT",
  PENDING_REVIEW = "PENDING_REVIEW",
  APPROVED = "APPROVED",
}

// What the coordinator decides about one goal.
export enum IepGoalDecision {
  APPROVE = "APPROVE",
  REQUEST_REVISION = "REQUEST_REVISION",
}

// How a goal came into a week: picked by the teacher, or carried because it was not achieved.
export enum IepWeekGoalSource {
  PICKED = "PICKED",
  CARRIED = "CARRIED",
}

export enum IepYearlyErrorMessage {
  INVALID_BASELINE_SCORE = "Baseline score must be a whole number from 1 to 5",
  REVISION_COMMENT_REQUIRED = "Write what to revise",
  APPROVE_NO_COMMENT = "A comment is only for a revision",
  WEEK_GOALS_REQUIRED = "Pick at least one goal",
  DUPLICATE_WEEK_GOAL = "A goal can be picked only once in a week",
  GOAL_NOT_APPROVED = "The goal is not approved yet",
  GOAL_NOT_IN_PLAN_IEP = "The goal is not in the Plan IEP of this semester",
  GOAL_NOT_PICKED = "The goal is not picked for this week",
  PREVIOUS_WEEK_NOT_SUBMITTED = "Send the week before first: the goals it did not achieve come to this week",
  WEEK_HAS_NO_GOALS = "Pick the goals of this week first",
  GOAL_UNSCORED = "Score every goal of the week before it is sent",
  GOAL_REVIEW_PENDING = "The goal is waiting for review",
  GOAL_NOT_PENDING_REVIEW = "Only a goal waiting for review can be decided",
}
