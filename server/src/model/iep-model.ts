import type { IepGoalReviewStatus, IepNoteField, Prisma, SpecialNeedType } from "../generated/prisma/client";
import { IepEvidenceState, IepOutstanding, IepPlanStatus } from "../constants/iep";
import { formatIsoDate } from "../utils/date";
import { closingOf, daysInWeek, weekOfDay, type CalendarSemester, type CalendarWeek, type IepClosing } from "../utils/iep-calendar";
import { splitPoints } from "../utils/iep-points";

type Person = { person_id: string; name: string; email: string };

export type IepGoalVersionResponse = {
  id: string;
  version: number;
  // One entry for each point, in the order they were written.
  goal_points: string[];
  strategy_points: string[];
  // What the teacher saw before the plan; null when not written.
  baseline_score: number | null;
  baseline_response: string | null;
  // The short term goal of the IEP of the semester this goal follows, with its number (1.1); null when written without one.
  short_goal: { id: string; number: string | null } | null;
  owners: Person[];
  created_at: string;
  created_by: string;
};

export type IepGoalResponse = {
  id: string;
  // Goal 1, Goal 2: the same for a goal in every week it is carried to.
  number: number;
  status: "ACTIVE" | "ACHIEVED";
  // Where the goal stands with the coordinator.
  review_status: IepGoalReviewStatus;
  lifecycle_version: number;
  achieved_at: string | null;
  // False when the goal holds evidence or is the last active goal with someone responsible in a ready plan.
  can_delete: boolean;
  current: IepGoalVersionResponse;
  // Older versions, newest first.
  history: IepGoalVersionResponse[];
};

export type IepNoteResponse = {
  id: string;
  // Null for a note on the whole plan.
  goal_id: string | null;
  field: IepNoteField | null;
  text: string;
  author: string;
  created_at: string;
  resolved_at: string | null;
};

export type IepDesignResponse = {
  // The plan this is the design of; null while the student has none.
  plan: IepPlanInfo | null;
  student: {
    id: string;
    nis: string | null;
    full_name: string;
    special_need_types: SpecialNeedType[];
    learning_support_summary: string | null;
    classroom_accommodations: string | null;
    class: { id: string; name: string } | null;
  };
  plan_status: IepPlanStatus;
  // The week the goals are shown and written for, and where its plan stands; null while there is no plan.
  week: { starting: string } | null;
  // 0 while the student has no plan.
  version: number;
  goals: IepGoalResponse[];
  // The teachers a goal can be given to.
  supports: Person[];
  can_write: boolean;
  can_manage: boolean;
  // The coordinator's notes, oldest first, and how many of them are not resolved yet.
  notes: IepNoteResponse[];
  open_note_count: number;
  // Whether the Plan IEP of the semester of the week is approved: the weekly work and the reports wait for it.
  plan_iep_approved: boolean;
  // The semesters of the plan, and any other with an approved Plan IEP: which weeks are open is told for each week from these.
  plan_iep_semesters: { name: string; start_date: string; end_date: string; approved: boolean }[];
};

export type IepStudentItem = {
  // The plan of today, or the next one, or the last one.
  plan: IepPlanInfo | null;
  student: { id: string; nis: string | null; full_name: string };
  class: { id: string; name: string } | null;
  plan_status: IepPlanStatus;
  plan_version: number;
  open_note_count: number;
  active_goal_count: number;
  outstanding_actions: IepOutstanding[];
  owners: string[];
  need_types: SpecialNeedType[];
  support_teacher: string | null;
  // Reports waiting for the review stage of the caller (coordinator or director); 0 for anyone else.
  awaiting_review: number;
  // Weeks still empty in the days of a period whose deadline for the notes passed while its portal is yet to close.
  overdue_weeks: number;
  updated_at: string | null;
};

// `attention`: something waits for the caller, so the menu shows a dot.
// `reports_to_review` counts students, `waiting` every report, week and Plan IEP of theirs.
export type IepQueueCountsResponse = { all: number; reports_to_review: number; waiting: number; attention: boolean };

export type IepStudentListResponse = {
  items: IepStudentItem[];
  paging: { page: number; size: number; total: number; total_pages: number };
};

export const goalVersionInclude = {
  owners: { orderBy: { member_name: "asc" } },
  created_by: { select: { email: true } },
} as const satisfies Prisma.IepGoalVersionInclude;

export const planInclude = {
  goals: { orderBy: { created_at: "asc" }, include: { versions: { orderBy: { version: "desc" }, include: goalVersionInclude } } },
} as const satisfies Prisma.IepPlanInclude;

type VersionRow = Prisma.IepGoalVersionGetPayload<{ include: typeof goalVersionInclude }>;
export type PlanRow = Prisma.IepPlanGetPayload<{ include: typeof planInclude }>;

export const toPerson = (member: { member_person_id: string; member_name: string; member_email: string }): Person => ({
  person_id: member.member_person_id,
  name: member.member_name,
  email: member.member_email,
});

export const toVersionResponse = (row: VersionRow, shortGoals: ReadonlyMap<string, string> = new Map()): IepGoalVersionResponse => ({
  id: row.id,
  version: row.version,
  goal_points: splitPoints(row.goal_text),
  strategy_points: splitPoints(row.strategy_support),
  baseline_score: row.baseline_score,
  baseline_response: row.baseline_response,
  short_goal: row.short_goal_id ? { id: row.short_goal_id, number: shortGoals.get(row.short_goal_id) ?? null } : null,
  owners: row.owners.map(toPerson),
  created_at: row.created_at.toISOString(),
  created_by: row.created_by.email,
});

const sameWords = (a: VersionRow, b: VersionRow) => a.goal_text === b.goal_text && a.strategy_support === b.strategy_support;

// The versions of a goal, newest first, with those of the goals it carries on before its own (`earlier`, oldest first). A copy starts
// from the words of the goal before it, so a version that only repeats the one before it is left out. The numbers run on from the first
// goal of the chain: a goal carried into the third week and changed there is "Version 2", not "Version 1" again.
export function chainedVersions(own: readonly VersionRow[], earlier: readonly VersionRow[], shortGoals: ReadonlyMap<string, string> = new Map()): IepGoalVersionResponse[] {
  const oldestFirst = [...earlier, ...[...own].reverse()];
  const distinct = oldestFirst.filter((row, index) => index === 0 || !sameWords(row, oldestFirst[index - 1]!));
  return distinct.map((row, index) => ({ ...toVersionResponse(row, shortGoals), version: index + 1 })).reverse();
}

export const toGoalResponse = (goal: PlanRow["goals"][number], number: number, canDelete = false, earlier: readonly VersionRow[] = [], shortGoals: ReadonlyMap<string, string> = new Map()): IepGoalResponse => {
  const versions = earlier.length > 0 ? chainedVersions(goal.versions, earlier, shortGoals) : goal.versions.map((row) => toVersionResponse(row, shortGoals));
  return {
    id: goal.id,
    number,
    status: goal.status,
    review_status: goal.review_status,
    lifecycle_version: goal.lifecycle_version,
    achieved_at: goal.achieved_at?.toISOString() ?? null,
    can_delete: canDelete,
    current: versions[0]!,
    history: versions.slice(1),
  };
};

export type { VersionRow };

export const planStatusOf = (plan: { readiness: "DRAFT" | "READY"; closed_at: Date | null } | null): IepPlanStatus =>
  plan === null ? IepPlanStatus.NOT_STARTED : plan.closed_at !== null ? IepPlanStatus.CLOSED : plan.readiness === "READY" ? IepPlanStatus.READY : IepPlanStatus.DRAFT;

// The period of a plan, as every response names it.
// `month` is the month the plan counts for, `week_number` its place in that month, `days` how many days it lasts (the last week of a
// month runs to the end of it), and `closing` what the week closes: the month, the first half of the semester, the semester.
export type IepPlanInfo = { id: string; period_start: string; period_end: string; weeks: number; copied_from_id: string | null; month: string; week_number: number; days: number; closing: IepClosing[] };

export type IepCalendar = { weeks: CalendarWeek[]; semesters: CalendarSemester[] };

export const toPlanInfo = (plan: { id: string; period_start: Date; period_end: Date; weeks: number; copied_from_id: string | null }, calendar: IepCalendar): IepPlanInfo => {
  const start = formatIsoDate(plan.period_start);
  const end = formatIsoDate(plan.period_end);
  const week = weekOfDay(calendar.weeks, start) ?? { month: start.slice(0, 7), week_number: 1, start, end };
  // What the plan closes is what its last week closes: a plan that holds the weeks of a month closes the month.
  const last = weekOfDay(calendar.weeks, end) ?? week;
  return {
    id: plan.id,
    period_start: start,
    period_end: end,
    weeks: plan.weeks,
    copied_from_id: plan.copied_from_id,
    month: week.month,
    week_number: week.week_number,
    days: daysInWeek({ start, end }),
    closing: closingOf(last, calendar.weeks, calendar.semesters),
  };
};

// One plan of a student in the list of their plans, newest period first.
// `evidence_state` is where the evidence of the week of the plan stands; the week asks for it once the plan is ready.
// `units` are the weeks the plan holds, each with where its evidence stands and its weekly report; `evidence_state` and `report` are those of
// the first week (the only one of a plan of one week).
export type IepPlanUnit = { week_starting: string; week_number: number; evidence_state: IepEvidenceState; report: { id: string; status: string } | null };
export type IepPlanItem = IepPlanInfo & { plan_status: IepPlanStatus; goal_count: number; evidence_state: IepEvidenceState; report: { id: string; status: string } | null; units: IepPlanUnit[] };
export type IepPlanListResponse = { items: IepPlanItem[] };

// What is still to do. Late work is named by the first thing missing, never twice.
export function outstandingOf(plan: PlanRow | null, hasSupportTeacher = true): IepOutstanding[] {
  const missingSupport = hasSupportTeacher ? [] : [IepOutstanding.NO_SUPPORT_TEACHER];
  if (plan === null) return [...missingSupport, IepOutstanding.NO_PLAN];
  const active = plan.goals.filter((goal) => goal.status === "ACTIVE");
  const outstanding: IepOutstanding[] = [];
  if (active.length === 0) outstanding.push(IepOutstanding.NO_ACTIVE_GOAL);
  if (active.some((goal) => goal.versions[0]!.owners.length === 0)) outstanding.push(IepOutstanding.GOAL_WITHOUT_OWNER);
  if (plan.readiness === "DRAFT") outstanding.push(IepOutstanding.NOT_READY);
  return [...missingSupport, ...outstanding];
}

export type IepProgressGoal = {
  goal_id: string;
  number: number;
  goal_text: string;
  status: "ACTIVE" | "ACHIEVED";
  // The score of each submitted week, oldest first.
  points: { week_starting: string; score: number }[];
};

// How the goals of a student went: a goal carried from one plan to the next is one series. `short_number` and `semester_id` come from the
// Plan IEP it was written in and are null for a goal without one; `weeks` are those it was picked for.
export type IepStudentProgressResponse = {
  goals: { chain_id: string; goal_id: string; number: number; short_number: string | null; semester_id: string | null; goal_text: string; status: "ACTIVE" | "ACHIEVED"; weeks: string[]; points: { week_starting: string; score: number }[] }[];
  semesters: { id: string; name: string; start_date: string; end_date: string }[];
  // The weeks that have begun: the month and the semester each counts for, and whether it was asked for and sent.
  weeks: { week_starting: string; month: string; semester_id: string | null; asked: boolean; submitted: boolean }[];
};

export type IepProgressResponse = {
  goals: IepProgressGoal[];
  summary: {
    active_goals: number;
    achieved_goals: number;
    // Weeks of the plan up to this week: written, and asked for.
    weeks_submitted: number;
    weeks_expected: number;
    reports_awaiting_review: number;
  };
};
