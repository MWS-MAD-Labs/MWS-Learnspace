import { z } from "zod";
import { IepErrorMessage, IepPlanStatus } from "../constants/iep";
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

const goalFields = {
  goal_text: text(LIMITS.IEP_TEXT_MAX),
  strategy_support: text(LIMITS.IEP_TEXT_MAX),
  success_criteria: text(LIMITS.IEP_TEXT_MAX),
  effective_from: isoDate(),
  // Every goal has an end, so it never runs on without anyone deciding to keep it.
  effective_to: z.string({ error: IepErrorMessage.EFFECTIVE_TO_REQUIRED }).pipe(isoDate()),
  owner_person_ids: z.array(text(LIMITS.CENTRAL_ID_MAX)).max(LIMITS.IEP_OWNERS_MAX).default([]),
};

const dateOrder = (goal: { effective_from: string; effective_to: string }) => goal.effective_to >= goal.effective_from;
const uniqueOwners = (goal: { owner_person_ids: string[] }) => new Set(goal.owner_person_ids).size === goal.owner_person_ids.length;

export class IepValidation {
  static readonly PARAMS = z.object({ id: id() }).strict();

  static readonly LIST_QUERY = z
    .object({
      plan_status: z.enum(IepPlanStatus, { error: IepErrorMessage.INVALID_PLAN_STATUS }).optional(),
      awaiting_review: z.enum(["true", "false"], { error: IepErrorMessage.INVALID_AWAITING_REVIEW }).transform((value) => value === "true").optional(),
      page: wholeNumber(IepErrorMessage.INVALID_PAGE, 1, 1_000_000).default(1),
      size: wholeNumber(IepErrorMessage.INVALID_PAGE_SIZE, 1, LIMITS.IEP_PAGE_SIZE_MAX).default(LIMITS.IEP_PAGE_SIZE_DEFAULT),
    })
    .strict();

  static readonly GOAL = z
    .object(goalFields)
    .strict()
    .refine(dateOrder, { error: IepErrorMessage.DATE_ORDER, path: ["effective_to"] })
    .refine(uniqueOwners, { error: IepErrorMessage.DUPLICATE_OWNER, path: ["owner_person_ids"] });

  static readonly GOAL_VERSION = z
    .object({ expected_lifecycle_version: z.number().int().positive(), ...goalFields })
    .strict()
    .refine(dateOrder, { error: IepErrorMessage.DATE_ORDER, path: ["effective_to"] })
    .refine(uniqueOwners, { error: IepErrorMessage.DUPLICATE_OWNER, path: ["owner_person_ids"] });

  static readonly DELETE_GOAL_QUERY = z.object({ expected_lifecycle_version: wholeNumber(IepErrorMessage.INVALID_VERSION, 1, 1_000_000) }).strict();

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
export type IepGoalRequest = z.infer<typeof IepValidation.GOAL>;
export type IepGoalVersionRequest = z.infer<typeof IepValidation.GOAL_VERSION>;
export type IepDeleteGoalQuery = z.infer<typeof IepValidation.DELETE_GOAL_QUERY>;
export type IepReopenRequest = z.infer<typeof IepValidation.REOPEN>;
export type IepReadinessRequest = z.infer<typeof IepValidation.READINESS>;
