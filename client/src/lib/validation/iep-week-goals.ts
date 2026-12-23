import { z } from "zod";
import { IepGoalReviewStatus, IepGoalStatus, IepWeekGoalSource } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/iep-yearly-plan.md, "Goal per minggu".
export const iepWeekGoalItemSchema = z.object({
  id: z.uuid(),
  number: z.number().int().positive(),
  source: z.enum(IepWeekGoalSource).nullable(),
  status: z.enum(IepGoalStatus),
  review_status: z.enum(IepGoalReviewStatus),
  lifecycle_version: z.number().int().positive(),
  goal_points: z.array(z.string()),
  strategy_points: z.array(z.string()),
  baseline_score: z.number().int().min(1).max(5).nullable(),
  baseline_response: z.string().max(LIMITS.IEP_BASELINE_RESPONSE_MAX).nullable(),
  // Where the goal sits in the Plan IEP; null for one written without it.
  short_goal: z.object({ id: z.uuid(), number: z.string() }).nullable(),
  long_goal: z.object({ id: z.uuid(), number: z.string(), area: z.string(), statement: z.string() }).nullable(),
});

export const iepWeekGoalsResponseSchema = z.object({
  data: z.object({
    plan_id: z.uuid(),
    week_starting: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    state: z.enum(["NOT_STARTED", "DRAFT", "SUBMITTED"]),
    no_school: z.boolean(),
    can_write: z.boolean(),
    goals: z.array(iepWeekGoalItemSchema),
    available: z.array(iepWeekGoalItemSchema),
    pending_review: z.number().int().min(0),
    previous_week_to_send: z.string().nullable(),
  }),
});

export type IepWeekGoals = z.infer<typeof iepWeekGoalsResponseSchema>["data"];
export type IepWeekGoalItem = z.infer<typeof iepWeekGoalItemSchema>;
