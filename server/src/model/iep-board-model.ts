import type { IepOverviewReason, IepPlanBoardSkip, IepPlanStatus } from "../constants/iep";
import type { IepNoteField, IepReportStatus, IepReportType, IepWeekPlanStatus } from "../generated/prisma/client";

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
  // The number the next goal written for the student gets: one after the goals they have had in every plan.
  next_goal_number: number;
  // The plan of the week looked at, for this student.
  week_status: IepWeekPlanStatus;
  week_version: number;
  // The active goals of the week, for the coordinator to choose from, and the notes still open from a plan sent back.
  week_goals: { id: string; goal_text: string; strategy_support: string; introduced_week: string; number: number }[];
  revision_notes: { id: string; goal_text: string | null; field: IepNoteField | null; text: string }[];
};

// Goals of the week written together for a group of students; `id` is null for goals written before groups were kept.
export type IepPlanBoardGroup = {
  id: string | null;
  is_rest: boolean;
  students: { id: string; full_name: string }[];
  goals: { goal_text: string; strategy_support: string; number: number }[];
  // True while the plan of the week of every student of the group is still a draft or sent back.
  editable: boolean;
};

export type IepPlanBoardResponse = { month: string; week: string | null; weeks: string[]; items: IepPlanBoardRow[]; groups: IepPlanBoardGroup[] };

export type IepPlanBoardApplied = {
  applied: { student_id: string; plan_id: string; goal_count: number }[];
  skipped: { student_id: string; reason: IepPlanBoardSkip }[];
};

