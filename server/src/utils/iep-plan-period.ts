import { IepErrorMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { addDays, parseIsoDate } from "./date";

const MONDAY = 1;
const WEEK_DAYS = 7;

export type PlanPeriod = { start: string; end: string };

// The days of a plan: from a Monday, a whole number of weeks, ending on a Sunday. Asked of a request, so it refuses what is not.
export function planPeriodOf(start: string, weeks: number): PlanPeriod {
  if (parseIsoDate(start).getUTCDay() !== MONDAY) throw new ResponseError(400, IepErrorMessage.PLAN_START_NOT_MONDAY);
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > LIMITS.IEP_PLAN_WEEKS_MAX) throw new ResponseError(400, IepErrorMessage.PLAN_WEEKS);
  return { start, end: addDays(start, weeks * WEEK_DAYS - 1) };
}

// The Mondays of the weeks of a plan, first to last.
export const planMondays = (start: string, weeks: number): string[] => Array.from({ length: weeks }, (_, index) => addDays(start, index * WEEK_DAYS));
