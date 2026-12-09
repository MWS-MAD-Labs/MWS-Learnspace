import { z } from "zod";
import { IepErrorMessage } from "../constants/iep";
import { IepGoalDecision, IepYearlyErrorMessage } from "../constants/iep-yearly";
import { LIMITS } from "../constants/limits";

const id = () => z.uuid(IepErrorMessage.INVALID_ID);
const text = (max: number) => z.string().trim().min(1).max(max);

const points = () =>
  z
    .array(text(LIMITS.IEP_GOAL_POINT_MAX).refine((point) => !/[\r\n]/.test(point), IepErrorMessage.POINT_ONE_LINE))
    .min(1)
    .max(LIMITS.IEP_POINTS_MAX);

// What the teacher saw before the plan: both are optional and never needed to approve a goal.
const baselineScore = () =>
  z
    .number({ error: IepYearlyErrorMessage.INVALID_BASELINE_SCORE })
    .int({ error: IepYearlyErrorMessage.INVALID_BASELINE_SCORE })
    .min(LIMITS.IEP_SCORE_MIN, IepYearlyErrorMessage.INVALID_BASELINE_SCORE)
    .max(LIMITS.IEP_SCORE_MAX, IepYearlyErrorMessage.INVALID_BASELINE_SCORE)
    .nullable()
    .default(null);
const baselineResponse = () =>
  z
    .string()
    .trim()
    .max(LIMITS.IEP_BASELINE_RESPONSE_MAX)
    .nullable()
    .default(null)
    .transform((value) => (value ? value : null));

// What a goal also holds in the plan of a year, so every way of writing a goal takes it.
export const baselineFields = { baseline_score: baselineScore().optional(), baseline_response: baselineResponse().optional() };

const goalFields = {
  goal_points: points(),
  strategy_points: points(),
  baseline_score: baselineScore(),
  baseline_response: baselineResponse(),
};

// The points of the goal and of the strategy are kept as one text each, which holds IEP_TEXT_MAX letters.
const withinColumns = (value: { goal_points: string[]; strategy_points: string[] }, context: z.RefinementCtx) => {
  for (const field of ["goal_points", "strategy_points"] as const) {
    if (value[field].join("\n").length > LIMITS.IEP_TEXT_MAX) context.addIssue({ code: "custom", path: [field], message: IepErrorMessage.GOAL_TEXT_TOO_LONG });
  }
};

export class IepYearlyValidation {
  // A goal of the plan of the year.
  static readonly GOAL = z.object(goalFields).strict().superRefine(withinColumns);

  // A new version of a goal; it goes back to review.
  static readonly GOAL_VERSION = z
    .object({ expected_lifecycle_version: z.number().int().positive(), ...goalFields })
    .strict()
    .superRefine(withinColumns);

  // The coordinator approves a goal or sends it back with what to change.
  static readonly GOAL_REVIEW = z
    .object({
      expected_lifecycle_version: z.number().int().positive(),
      decision: z.enum(IepGoalDecision),
      comment: z.string().trim().max(LIMITS.IEP_NOTE_MAX).default(""),
    })
    .strict()
    .superRefine((value, context) => {
      if (value.decision === IepGoalDecision.REQUEST_REVISION && value.comment === "") context.addIssue({ code: "custom", path: ["comment"], message: IepYearlyErrorMessage.REVISION_COMMENT_REQUIRED });
      if (value.decision === IepGoalDecision.APPROVE && value.comment !== "") context.addIssue({ code: "custom", path: ["comment"], message: IepYearlyErrorMessage.APPROVE_NO_COMMENT });
    });

  // The goals the teacher picks for a week; a week keeps the goals carried over and the ones already picked, so this holds only new picks.
  static readonly WEEK_GOALS = z
    .object({
      goal_ids: z
        .array(id())
        .min(1, IepYearlyErrorMessage.WEEK_GOALS_REQUIRED)
        .max(LIMITS.IEP_WEEK_GOALS_MAX)
        .refine((ids) => new Set(ids).size === ids.length, { error: IepYearlyErrorMessage.DUPLICATE_WEEK_GOAL }),
    })
    .strict();
}

export type IepYearlyGoalRequest = z.infer<typeof IepYearlyValidation.GOAL>;
export type IepYearlyGoalVersionRequest = z.infer<typeof IepYearlyValidation.GOAL_VERSION>;
export type IepYearlyGoalReviewRequest = z.infer<typeof IepYearlyValidation.GOAL_REVIEW>;
export type IepWeekGoalsRequest = z.infer<typeof IepYearlyValidation.WEEK_GOALS>;
