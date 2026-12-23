import type { ShortGoalLink } from "../service/iep-short-goal";
import type { IepGoalReviewStatus, IepGoalStatus, IepWeekGoalSource } from "../generated/prisma/client";

// A goal of a plan as the teacher sees it when choosing the goals of a week.
export type IepWeekGoalItem = {
  id: string;
  // Goal 1, Goal 2: the same in every week.
  number: number;
  // Null for a goal not in the week yet.
  source: IepWeekGoalSource | null;
  status: IepGoalStatus;
  review_status: IepGoalReviewStatus;
  lifecycle_version: number;
  goal_points: string[];
  strategy_points: string[];
  baseline_score: number | null;
  baseline_response: string | null;
  // The short term goal of the Plan IEP it comes from and the long term goal above it; null for a goal written without one.
  short_goal: ShortGoalLink["short_goal"] | null;
  long_goal: ShortGoalLink["long_goal"] | null;
};

export type IepWeekGoalsResponse = {
  plan_id: string;
  week_starting: string;
  // Where the evidence of the week stands: goals can be picked until it is submitted.
  state: "NOT_STARTED" | "DRAFT" | "SUBMITTED";
  no_school: boolean;
  can_write: boolean;
  // The goals of the week, picked or carried over, in the order of their numbers.
  goals: IepWeekGoalItem[];
  // Approved goals that are still active and not in the week: what can be picked.
  available: IepWeekGoalItem[];
  // Goals that wait for the coordinator and cannot be picked yet.
  pending_review: number;
  // The week before, when it has to be sent before the goals it did not achieve come here; null when nothing waits.
  previous_week_to_send: string | null;
};
