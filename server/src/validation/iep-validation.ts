import { z } from "zod";
import { IepErrorMessage, IepPlanStatus, IepQueue } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { IepReadiness } from "../generated/prisma/client";
import { isoDate } from "./date-validation";

const id = () => z.uuid(IepErrorMessage.INVALID_ID);
const text = (max: number) => z.string().trim().min(1).max(max);

const wholeNumber = (message: string, min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);

// One to eight points of one line each.
const points = () =>
  z
    .array(text(LIMITS.IEP_POINT_MAX).refine((point) => !/[\r\n]/.test(point), IepErrorMessage.POINT_ONE_LINE))
    .min(1)
    .max(LIMITS.IEP_POINTS_MAX);

const goalFields = {
  goal_points: points(),
  strategy_points: points(),
  criteria_points: points(),
};


export class IepValidation {
  static readonly PARAMS = z.object({ id: id() }).strict();

  static readonly LIST_QUERY = z
    .object({
      plan_status: z.enum(IepPlanStatus, { error: IepErrorMessage.INVALID_PLAN_STATUS }).optional(),
      queue: z.enum(IepQueue, { error: IepErrorMessage.INVALID_QUEUE }).optional(),
      page: wholeNumber(IepErrorMessage.INVALID_PAGE, 1, 1_000_000).default(1),
      size: wholeNumber(IepErrorMessage.INVALID_PAGE_SIZE, 1, LIMITS.IEP_PAGE_SIZE_MAX).default(LIMITS.IEP_PAGE_SIZE_DEFAULT),
    })
    .strict();

  // A new plan: the Monday it starts, how many weeks it lasts, and whether the active goals of the plan before it are copied.
  static readonly PLAN = z
    .object({
      period_start: isoDate(),
      weeks: z.number({ error: IepErrorMessage.PLAN_WEEKS }).int(IepErrorMessage.PLAN_WEEKS).min(1, IepErrorMessage.PLAN_WEEKS).max(LIMITS.IEP_PLAN_WEEKS_MAX, IepErrorMessage.PLAN_WEEKS),
      copy_goals: z.boolean().default(false),
    })
    .strict();

  static readonly GOAL = z
    .object(goalFields)
    .strict();

  static readonly GOAL_VERSION = z
    .object({ expected_lifecycle_version: z.number().int().positive(), ...goalFields })
    .strict();

  static readonly DELETE_GOAL_QUERY = z.object({ expected_lifecycle_version: wholeNumber(IepErrorMessage.INVALID_VERSION, 1, 1_000_000) }).strict();

  static readonly DELETE_PLAN_QUERY = z.object({ expected_version: wholeNumber(IepErrorMessage.INVALID_VERSION, 1, 1_000_000) }).strict();

  static readonly NOTE = z
    .object({ goal_id: id().nullable().default(null), text: z.string({ error: IepErrorMessage.NOTE_TEXT_REQUIRED }).trim().min(1, IepErrorMessage.NOTE_TEXT_REQUIRED).max(LIMITS.IEP_NOTE_MAX) })
    .strict();

  static readonly REOPEN = z
    .object({
      expected_lifecycle_version: z.number().int().positive(),
      reason: z.string().trim().min(1, IepErrorMessage.REASON_REQUIRED).max(LIMITS.IEP_REASON_MAX),
      confirmed: z.literal(true, { error: IepErrorMessage.CONFIRM_REQUIRED }),
    })
    .strict();

  static readonly READINESS = z.object({ expected_version: z.number().int().positive(), readiness: z.enum(IepReadiness) }).strict();
}

export type IepListQuery = z.infer<typeof IepValidation.LIST_QUERY>;
export type IepPlanRequest = z.infer<typeof IepValidation.PLAN>;
export type IepGoalRequest = z.infer<typeof IepValidation.GOAL>;
export type IepGoalVersionRequest = z.infer<typeof IepValidation.GOAL_VERSION>;
export type IepDeleteGoalQuery = z.infer<typeof IepValidation.DELETE_GOAL_QUERY>;
export type IepDeletePlanQuery = z.infer<typeof IepValidation.DELETE_PLAN_QUERY>;
export type IepNoteRequest = z.infer<typeof IepValidation.NOTE>;
export type IepReopenRequest = z.infer<typeof IepValidation.REOPEN>;
export type IepReadinessRequest = z.infer<typeof IepValidation.READINESS>;
