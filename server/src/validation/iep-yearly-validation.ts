import { z } from "zod";
import { IepErrorMessage } from "../constants/iep";
import { IepGoalDecision, IepYearlyErrorMessage } from "../constants/iep-yearly";
import { LIMITS } from "../constants/limits";

const id = () => z.uuid(IepErrorMessage.INVALID_ID);
export class IepYearlyValidation {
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

export type IepYearlyGoalReviewRequest = z.infer<typeof IepYearlyValidation.GOAL_REVIEW>;
export type IepWeekGoalsRequest = z.infer<typeof IepYearlyValidation.WEEK_GOALS>;
