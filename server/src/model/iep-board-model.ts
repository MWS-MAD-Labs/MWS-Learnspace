import type { IepOverviewReason, IepPlanBoardSkip, IepPlanStatus } from "../constants/iep";
import type { IepReportStatus, IepReportType, IepWeekPlanStatus } from "../generated/prisma/client";

export type IepOverviewResponse = {
  period: { start: string; end: string };
  students: number;
  goals: { active: number; achieved: number };
  weeks: { submitted: number; expected: number };
  reports: { report_type: IepReportType; status: IepReportStatus; count: number }[];
  trend: { week_starting: string; average_score: number; scored: number }[];
  distribution: { score: number; count: number }[];
  attention: { student: { id: string; full_name: string }; reasons: IepOverviewReason[] }[];
};

export type IepPlanBoardRow = {
  student: { id: string; full_name: string };
  plan_id: string;
  plan_status: IepPlanStatus;
  active_goal_count: number;
  fillable: boolean;
  previous_goal_count: number;
  // The plan of the week looked at, for this student.
  week_status: IepWeekPlanStatus;
  week_version: number;
};

export type IepPlanBoardResponse = { month: string; week: string | null; weeks: string[]; items: IepPlanBoardRow[] };

export type IepPlanBoardApplied = {
  applied: { student_id: string; plan_id: string; goal_count: number }[];
  skipped: { student_id: string; reason: IepPlanBoardSkip }[];
};

