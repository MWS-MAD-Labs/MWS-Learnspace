import type { IepWeekPlanStatus } from "../generated/prisma/client";

export type IepWeekPlanResponse = {
  week_starting: string;
  status: IepWeekPlanStatus;
  version: number;
  goal_count: number;
  submitted_at: string | null;
  decided_at: string | null;
};

// What a plan of every student sent or approved at once came to: who was done, and who was passed over with why.
export type IepWeekBulkResponse = { done: string[]; skipped: { student_id: string; message: string }[] };

export type IepWeekPlanListResponse = { plan_id: string; weeks: IepWeekPlanResponse[] };
