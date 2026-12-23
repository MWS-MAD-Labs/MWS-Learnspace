import { z } from "zod";
import { IepBoardErrorMessage, IepErrorMessage, IepPlanStatus, IepQueue } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { isoDate } from "./date-validation";

const id = () => z.uuid(IepErrorMessage.INVALID_ID);

const wholeNumber = (message: string, min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);

export class IepValidation {
  static readonly PARAMS = z.object({ id: id() }).strict();
  static readonly WEEK_QUERY = z.object({ week: isoDate(IepErrorMessage.INVALID_WEEK).optional() }).strict();
  static readonly WEEK_PARAMS = z.object({ id: id(), week: isoDate(IepErrorMessage.INVALID_WEEK) }).strict();
  static readonly LIST_QUERY = z
    .object({
      plan_status: z.enum(IepPlanStatus, { error: IepErrorMessage.INVALID_PLAN_STATUS }).optional(),
      queue: z.enum(IepQueue, { error: IepErrorMessage.INVALID_QUEUE }).optional(),
      search: z.string().trim().max(LIMITS.IEP_SEARCH_MAX, IepErrorMessage.INVALID_SEARCH).optional(),
      page: wholeNumber(IepErrorMessage.INVALID_PAGE, 1, 1_000_000).default(1),
      size: wholeNumber(IepErrorMessage.INVALID_PAGE_SIZE, 1, LIMITS.IEP_PAGE_SIZE_MAX).default(LIMITS.IEP_PAGE_SIZE_DEFAULT),
    })
    .strict();

  static readonly DELETE_GOAL_QUERY = z.object({ expected_lifecycle_version: wholeNumber(IepErrorMessage.INVALID_VERSION, 1, 1_000_000) }).strict();

  static readonly REOPEN = z
    .object({
      expected_lifecycle_version: z.number().int().positive(),
      reason: z.string().trim().min(1, IepErrorMessage.REASON_REQUIRED).max(LIMITS.IEP_REASON_MAX),
      confirmed: z.literal(true, { error: IepErrorMessage.CONFIRM_REQUIRED }),
    })
    .strict();

}

// The days of a month: YYYY-MM.
const month = () => z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, IepBoardErrorMessage.INVALID_MONTH);

export class IepBoardValidation {
  static readonly OVERVIEW_QUERY = z
    .object({ month: month().optional(), semester_id: z.uuid(IepBoardErrorMessage.INVALID_SEMESTER).optional() })
    .strict()
    .refine((value) => !(value.month && value.semester_id), IepBoardErrorMessage.PERIOD_ONE_OF);
}

export type IepOverviewQuery = z.infer<typeof IepBoardValidation.OVERVIEW_QUERY>;
export type IepListQuery = z.infer<typeof IepValidation.LIST_QUERY>;
export type IepDeleteGoalQuery = z.infer<typeof IepValidation.DELETE_GOAL_QUERY>;
export type IepReopenRequest = z.infer<typeof IepValidation.REOPEN>;
