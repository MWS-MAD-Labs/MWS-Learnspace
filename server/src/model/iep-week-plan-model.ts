import type { IepWeekPlanStatus } from "../generated/prisma/client";

export type IepWeekPlanResponse = {
  week_starting: string;
  status: IepWeekPlanStatus;
  version: number;
  goal_count: number;
  submitted_at: string | null;
  decided_at: string | null;
};

export type IepWeekPlanListResponse = { plan_id: string; weeks: IepWeekPlanResponse[] };
