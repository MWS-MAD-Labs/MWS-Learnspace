import { LoadStatus } from "#lib/constants/academic.ts";
import { iepWeekGoalsPath } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { iepWeekGoalsResponseSchema, type IepWeekGoals } from "#lib/validation/iep-week-goals.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { getJsonWithRefresh, postJsonWithRefresh } from "./http.ts";

const parse = (body: unknown): IepWeekGoals | null => iepWeekGoalsResponseSchema.safeParse(body).data?.data ?? null;

// The goals of the week of a plan, and the approved ones that can still be picked for it.
export async function fetchIepWeekGoals(planId: string, week: string): Promise<ApiResult<IepWeekGoals>> {
  const response = await getJsonWithRefresh(iepWeekGoalsPath(planId, week));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const data = parse(response.body);
  return data ? { status: LoadStatus.OK, data } : { status: LoadStatus.UNAVAILABLE };
}

// New goals join the week with the ones carried over; a goal is not taken out of a week.
export async function pickIepWeekGoals(planId: string, week: string, goalIds: string[]): Promise<ChangeResult<IepWeekGoals>> {
  return change(await postJsonWithRefresh(iepWeekGoalsPath(planId, week), { goal_ids: goalIds }), [HttpStatus.OK], parse);
}
