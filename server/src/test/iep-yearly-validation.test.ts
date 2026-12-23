import { describe, expect, it } from "bun:test";
import { IepGoalDecision, IepGoalReviewStatus, IepWeekGoalSource } from "../constants/iep-yearly";
import { LIMITS } from "../constants/limits";
import { IepYearlyValidation as V } from "../validation/iep-yearly-validation";

const GOAL = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

describe("IEP yearly plan validation", () => {
  it("keeps the values of the states fixed", () => {
    expect(Object.values(IepGoalReviewStatus) as string[]).toEqual(["DRAFT", "PENDING_REVIEW", "APPROVED"]);
    expect(Object.values(IepGoalDecision) as string[]).toEqual(["APPROVE", "REQUEST_REVISION"]);
    expect(Object.values(IepWeekGoalSource) as string[]).toEqual(["PICKED", "CARRIED"]);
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
