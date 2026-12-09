import { describe, expect, it } from "bun:test";
import { IepGoalDecision, IepGoalReviewStatus, IepWeekGoalSource } from "../constants/iep-yearly";
import { LIMITS } from "../constants/limits";
import { IepYearlyValidation as V } from "../validation/iep-yearly-validation";

const GOAL = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const goal = { goal_points: ["Reads a short text"], strategy_points: ["Guided reading"] };

describe("IEP yearly plan validation", () => {
  it("keeps the values of the states fixed", () => {
    expect(Object.values(IepGoalReviewStatus) as string[]).toEqual(["DRAFT", "PENDING_REVIEW", "APPROVED"]);
    expect(Object.values(IepGoalDecision) as string[]).toEqual(["APPROVE", "REQUEST_REVISION"]);
    expect(Object.values(IepWeekGoalSource) as string[]).toEqual(["PICKED", "CARRIED"]);
  });

  it("takes a goal without a baseline and never asks for one", () => {
    const parsed = V.GOAL.parse(goal);
    expect(parsed.baseline_score).toBeNull();
    expect(parsed.baseline_response).toBeNull();
  });

  it("takes a baseline score from 1 to 5 and a baseline response within its limit", () => {
    expect(V.GOAL.safeParse({ ...goal, baseline_score: 3, baseline_response: "Reads with help." }).success).toBe(true);
    expect(V.GOAL.safeParse({ ...goal, baseline_score: 0 }).success).toBe(false);
    expect(V.GOAL.safeParse({ ...goal, baseline_score: 6 }).success).toBe(false);
    expect(V.GOAL.safeParse({ ...goal, baseline_score: 2.5 }).success).toBe(false);
    expect(V.GOAL.safeParse({ ...goal, baseline_response: "x".repeat(LIMITS.IEP_BASELINE_RESPONSE_MAX + 1) }).success).toBe(false);
    expect(V.GOAL.parse({ ...goal, baseline_response: "   " }).baseline_response).toBeNull();
  });

  it("keeps the limits of the points of a goal and refuses unknown fields", () => {
    expect(V.GOAL.safeParse({ ...goal, goal_points: [] }).success).toBe(false);
    expect(V.GOAL.safeParse({ ...goal, goal_points: ["two\nlines"] }).success).toBe(false);
    expect(V.GOAL.safeParse({ ...goal, strategy_points: Array.from({ length: LIMITS.IEP_POINTS_MAX + 1 }, () => "x") }).success).toBe(false);
    expect(V.GOAL.safeParse({ ...goal, week_starting: "2026-12-07" }).success).toBe(false);
    expect(V.GOAL.safeParse({ ...goal, owner_person_ids: [] }).success).toBe(false);
  });

  it("needs the lifecycle version to write a new version of a goal", () => {
    expect(V.GOAL_VERSION.safeParse({ ...goal, expected_lifecycle_version: 1 }).success).toBe(true);
    expect(V.GOAL_VERSION.safeParse(goal).success).toBe(false);
  });

  it("asks for a comment only on a revision", () => {
    expect(V.GOAL_REVIEW.safeParse({ expected_lifecycle_version: 1, decision: IepGoalDecision.APPROVE }).success).toBe(true);
    expect(V.GOAL_REVIEW.safeParse({ expected_lifecycle_version: 1, decision: IepGoalDecision.APPROVE, comment: "Fine" }).success).toBe(false);
    expect(V.GOAL_REVIEW.safeParse({ expected_lifecycle_version: 1, decision: IepGoalDecision.REQUEST_REVISION }).success).toBe(false);
    expect(V.GOAL_REVIEW.safeParse({ expected_lifecycle_version: 1, decision: IepGoalDecision.REQUEST_REVISION, comment: "Make it measurable" }).success).toBe(true);
    expect(V.GOAL_REVIEW.safeParse({ expected_lifecycle_version: 1, decision: IepGoalDecision.REQUEST_REVISION, comment: "x".repeat(LIMITS.IEP_NOTE_MAX + 1) }).success).toBe(false);
    expect(V.GOAL_REVIEW.safeParse({ expected_lifecycle_version: 1, decision: "MAYBE" }).success).toBe(false);
  });

  it("takes the goals picked for a week, at least one and each once", () => {
    expect(V.WEEK_GOALS.safeParse({ goal_ids: [GOAL, OTHER] }).success).toBe(true);
    expect(V.WEEK_GOALS.safeParse({ goal_ids: [] }).success).toBe(false);
    expect(V.WEEK_GOALS.safeParse({ goal_ids: [GOAL, GOAL] }).success).toBe(false);
    expect(V.WEEK_GOALS.safeParse({ goal_ids: ["x"] }).success).toBe(false);
    expect(V.WEEK_GOALS.safeParse({ expected_version: 0, goal_ids: [GOAL] }).success).toBe(false);
    expect(V.WEEK_GOALS.safeParse({ goal_ids: Array.from({ length: LIMITS.IEP_WEEK_GOALS_MAX + 1 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`) }).success).toBe(false);
    expect(V.WEEK_GOALS.safeParse({ goal_ids: [GOAL], source: "CARRIED" }).success).toBe(false);
  });
});
