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
  // The plan of the week looked at, for this student.
  week_status: IepWeekPlanStatus;
  week_version: number;
  // The week before, when its scores were not sent yet: the plan of this week cannot be sent before.
  needs_previous_week: string | null;
  // The active goals of the week, for the coordinator to choose from, and the notes still open from a plan sent back.
  week_goals: { id: string; goal_text: string; strategy_support: string; introduced_week: string }[];
  revision_notes: { id: string; goal_text: string | null; field: IepNoteField | null; text: string }[];
};

// Goals of the week written together for a group of students; `id` is null for goals written before groups were kept.
export type IepPlanBoardGroup = {
  id: string | null;
  is_rest: boolean;
  students: { id: string; full_name: string }[];
  goals: { goal_text: string; strategy_support: string }[];
  // True while the plan of the week of every student of the group is still a draft or sent back.
  editable: boolean;
};

// How far each week of the month is written: of the students with a plan, how many have a new goal that week, and how many plans wait or are approved.
export type IepWeekProgress = { week: string; total: number; written: number; in_review: number; approved: number };

export type IepPlanBoardResponse = { month: string; week: string | null; weeks: string[]; week_progress: IepWeekProgress[]; items: IepPlanBoardRow[]; groups: IepPlanBoardGroup[] };

export type IepPlanBoardApplied = {
  applied: { student_id: string; plan_id: string; goal_count: number }[];
  skipped: { student_id: string; reason: IepPlanBoardSkip }[];
};

