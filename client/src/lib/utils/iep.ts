import {
  IepColumnLabel,
  IepFormText,
  IepGoalStatusLabel,
  IepIncompleteText,
  IepListText,
  IepOutstandingHint,
  IepOutstandingLabel,
  IepPlanStatusLabel,
  IepPlanText,
  IepStepText,
  IepTabLabel,
  ClassText,
} from "#lib/constants/copy.ts";
import { ALL_GOAL_STATUSES, IepGoalStatus, IepOutstanding, IepPlanStatus, IepQueue, SpecialNeedType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { iepEvidenceRoute, iepStudentReportsRoute, iepStudentRoute, Route } from "#lib/constants/routes.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import type { IepDesign, IepGoal, IepGoalBody, IepNote, IepPlanInfo, IepPlanItem, IepQueueCounts, IepStudent } from "#lib/validation/iep.ts";
import type { SelectOption } from "./select.ts";
import { cleanPoints, emptyPoints } from "./points.ts";
import { mondayOf } from "./iep-evidence.ts";
import { addDays, formatSchoolDateTime, shortDateLabel } from "./school-date.ts";

export enum IepColumn {
  STUDENT = "student",
  CLASS = "class",
  NEEDS = "needs",
  SE_TEACHER = "se-teacher",
  STATUS = "status",
  GOALS = "goals",
  OWNERS = "owners",
  OPEN_ITEMS = "open-items",
  AWAITING = "awaiting",
  OVERDUE = "overdue",
  UPDATED = "updated",
  ACTIONS = "actions",
}

export const IEP_COLUMNS: readonly TableColumn[] = [
  { key: IepColumn.STUDENT, label: IepColumnLabel.STUDENT },
  { key: IepColumn.CLASS, label: IepColumnLabel.CLASS },
  { key: IepColumn.NEEDS, label: IepColumnLabel.NEEDS },
  { key: IepColumn.SE_TEACHER, label: IepColumnLabel.SE_TEACHER },
  { key: IepColumn.STATUS, label: IepColumnLabel.STATUS },
  { key: IepColumn.GOALS, label: IepColumnLabel.GOALS },
  { key: IepColumn.OWNERS, label: IepColumnLabel.OWNERS },
  { key: IepColumn.OPEN_ITEMS, label: IepColumnLabel.OPEN_ITEMS },
  { key: IepColumn.UPDATED, label: IepColumnLabel.UPDATED },
];

// Reviewers also see how many reports of each student wait for them, and the coordinator gets the action to mark a plan ready.
export const iepColumns = (reviewer: boolean, coordinator = false): readonly TableColumn[] => {
  const columns = reviewer
    ? IEP_COLUMNS.flatMap((column) =>
        column.key === IepColumn.STATUS ? [column, { key: IepColumn.AWAITING, label: IepListText.AWAITING_REVIEW }, { key: IepColumn.OVERDUE, label: IepIncompleteText.OVERDUE }] : [column],
      )
    : IEP_COLUMNS;
  return coordinator ? [...columns, { key: IepColumn.ACTIONS, label: IepColumnLabel.ACTIONS }] : columns;
};

// A draft that can be marked ready says so in its status; every other plan keeps the name of its state.
export const iepListStatus = (item: IepStudent): { label: string; tone: BadgeTone } =>
  item.ready_to_mark ? { label: IepListText.READY_TO_MARK, tone: BadgeTone.PRIMARY } : { label: PLAN_STATUS_LABEL[item.plan_status], tone: PLAN_STATUS_TONE[item.plan_status] };

export type IepQueueTab = { value: IepQueue; label: string; count: number };

// The lists a person works from: the coordinator marks plans ready and reviews reports, the director only reviews. Someone who
// has only one list has no tabs.
export function iepQueueTabs(permissions: readonly string[], counts: IepQueueCounts | null): IepQueueTab[] {
  const manager = permissions.includes(Permission.IEP_MANAGE);
  const reviewer = manager || permissions.includes(Permission.IEP_APPROVE);
  if (!reviewer) return [];
  return [
    { value: IepQueue.ALL, label: IepListText.ALL_STUDENTS, count: counts?.all ?? 0 },
    ...(manager ? [{ value: IepQueue.READY_TO_MARK, label: IepListText.READY_TO_MARK, count: counts?.ready_to_mark ?? 0 }] : []),
    { value: IepQueue.REPORTS_TO_REVIEW, label: IepListText.REPORTS_TO_REVIEW, count: counts?.reports_to_review ?? 0 },
  ];
}

export const PLAN_STATUS_TONE: Record<IepPlanStatus, BadgeTone> = {
  [IepPlanStatus.READY]: BadgeTone.SUCCESS,
  [IepPlanStatus.DRAFT]: BadgeTone.INFO,
  [IepPlanStatus.NOT_STARTED]: BadgeTone.NEUTRAL,
  [IepPlanStatus.CLOSED]: BadgeTone.NEUTRAL,
};

export const GOAL_STATUS_TONE: Record<IepGoalStatus, BadgeTone> = {
  [IepGoalStatus.ACTIVE]: BadgeTone.INFO,
  [IepGoalStatus.ACHIEVED]: BadgeTone.ACCENT,
};

export const goalCardTone = (status: IepGoalStatus) => GOAL_STATUS_TONE[status];

export const PLAN_STATUS_LABEL: Record<IepPlanStatus, IepPlanStatusLabel> = {
  [IepPlanStatus.NOT_STARTED]: IepPlanStatusLabel.NOT_STARTED,
  [IepPlanStatus.DRAFT]: IepPlanStatusLabel.DRAFT,
  [IepPlanStatus.READY]: IepPlanStatusLabel.READY,
  [IepPlanStatus.CLOSED]: IepPlanStatusLabel.CLOSED,
};

export const GOAL_STATUS_LABEL: Record<IepGoalStatus, IepGoalStatusLabel> = {
  [IepGoalStatus.ACTIVE]: IepGoalStatusLabel.ACTIVE,
  [IepGoalStatus.ACHIEVED]: IepGoalStatusLabel.ACHIEVED,
};

const OUTSTANDING: Record<IepOutstanding, { label: IepOutstandingLabel; hint: IepOutstandingHint }> = {
  [IepOutstanding.NO_SUPPORT_TEACHER]: { label: IepOutstandingLabel.NO_SUPPORT_TEACHER, hint: IepOutstandingHint.NO_SUPPORT_TEACHER },
  [IepOutstanding.NO_PLAN]: { label: IepOutstandingLabel.NO_PLAN, hint: IepOutstandingHint.NO_PLAN },
  [IepOutstanding.NO_ACTIVE_GOAL]: { label: IepOutstandingLabel.NO_ACTIVE_GOAL, hint: IepOutstandingHint.NO_ACTIVE_GOAL },
  [IepOutstanding.GOAL_WITHOUT_OWNER]: { label: IepOutstandingLabel.GOAL_WITHOUT_OWNER, hint: IepOutstandingHint.GOAL_WITHOUT_OWNER },
  [IepOutstanding.NOT_READY]: { label: IepOutstandingLabel.NOT_READY, hint: IepOutstandingHint.NOT_READY },
};

export const SPECIAL_NEED_LABEL: Record<SpecialNeedType, string> = {
  [SpecialNeedType.LEARNING]: "Learning",
  [SpecialNeedType.COGNITIVE]: "Cognitive",
  [SpecialNeedType.COMMUNICATION]: "Communication",
  [SpecialNeedType.SOCIAL_EMOTIONAL]: "Social Emotional",
  [SpecialNeedType.PHYSICAL]: "Physical",
  [SpecialNeedType.SENSORY]: "Sensory",
  [SpecialNeedType.OTHER]: "Other",
};

export const outstandingItems = (actions: readonly IepOutstanding[]) => actions.map((action) => OUTSTANDING[action]);

// The plain cells. The student, status, owners and open items have their own markup.
export function iepCell(item: IepStudent, key: string): string {
  switch (key) {
    case IepColumn.CLASS:
      return item.class?.name ?? ClassText.EMPTY_VALUE;
    case IepColumn.GOALS:
      return String(item.active_goal_count);
    case IepColumn.AWAITING:
      return item.awaiting_review > 0 ? String(item.awaiting_review) : ClassText.EMPTY_VALUE;
    case IepColumn.OVERDUE:
      return item.overdue_weeks > 0 ? `${item.overdue_weeks} ${item.overdue_weeks === 1 ? IepIncompleteText.OVERDUE_ONE : IepIncompleteText.OVERDUE_WEEKS}` : ClassText.EMPTY_VALUE;
    case IepColumn.UPDATED:
      return item.updated_at ? formatSchoolDateTime(item.updated_at, SCHOOL_TIME_ZONE) : ClassText.EMPTY_VALUE;
    default:
      return "";
  }
}

// ---- Goal form

export type GoalForm = {
  goal_points: string[];
  strategy_points: string[];
  criteria_points: string[];
};

export type GoalFormErrors = { goal_points?: string; strategy_points?: string; criteria_points?: string };

export const emptyGoalForm = (): GoalForm => ({ goal_points: emptyPoints(), strategy_points: emptyPoints(), criteria_points: emptyPoints() });

// The form of a goal as it stands now, to write the next version from.
export const goalFormOf = (goal: IepGoal): GoalForm => ({
  goal_points: [...goal.current.goal_points],
  strategy_points: [...goal.current.strategy_points],
  criteria_points: [...goal.current.criteria_points],
});

// At least one point with something in it, and none past the limit of a point.
const noPoints = (points: readonly string[]) => cleanPoints(points).length === 0 || points.some((point) => point.length > LIMITS.IEP_POINT_MAX);

export function goalFormErrors(form: GoalForm): GoalFormErrors {
  const errors: GoalFormErrors = {};
  if (noPoints(form.goal_points)) errors.goal_points = IepFormText.GOAL_REQUIRED;
  if (noPoints(form.strategy_points)) errors.strategy_points = IepFormText.STRATEGY_REQUIRED;
  if (noPoints(form.criteria_points)) errors.criteria_points = IepFormText.CRITERIA_REQUIRED;
  return errors;
}

export const hasGoalFormErrors = (errors: GoalFormErrors) => Object.keys(errors).length > 0;

export const toGoalBody = (form: GoalForm): IepGoalBody => ({
  goal_points: cleanPoints(form.goal_points),
  strategy_points: cleanPoints(form.strategy_points),
  criteria_points: cleanPoints(form.criteria_points),
});

// ---- Tabs of one student

export type IepStudentTab = { label: IepTabLabel; href: string };

export const iepPlanRoute = (studentId: string) => `${iepStudentRoute(studentId)}/plan`;

// Overview and Plan are always there. Weekly evidence and the report are for a plan that is ready or closed.
export function iepStudentTabs(studentId: string, ready: boolean): IepStudentTab[] {
  return [
    { label: IepTabLabel.OVERVIEW, href: iepStudentRoute(studentId) },
    { label: IepTabLabel.PLAN, href: iepPlanRoute(studentId) },
    ...(ready
      ? [
          { label: IepTabLabel.EVIDENCE, href: iepEvidenceRoute(studentId) },
          { label: IepTabLabel.REPORTS, href: iepStudentReportsRoute(studentId) },
        ]
      : []),
  ];
}

// The tab that holds a page: the longest tab address the path starts with, so a report keeps Reports lit.
export function activeTabHref(pathname: string, tabs: readonly IepStudentTab[]): string | undefined {
  return tabs
    .filter((tab) => pathname === tab.href || pathname.startsWith(`${tab.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

// The pages that wait for a ready plan.
export const needsReadyPlan = (pathname: string, studentId: string) =>
  [iepEvidenceRoute(studentId), iepStudentReportsRoute(studentId)].some((route) => pathname === route || pathname.startsWith(`${route}/`));

// ---- What to do next on the plan

export type IepNextStep = { message: IepStepText };

// While the plan is a draft: the next thing it needs before it can be marked ready. A ready plan needs no hint, because
// the cards for this week and the reports say what comes next.
export function iepNextStep(design: IepDesign): IepNextStep | null {
  if (design.plan_status === IepPlanStatus.READY) return null;
  if (design.goals.length === 0) return { message: IepStepText.ADD_GOAL };
  if (!design.goals.some((goal) => goal.status === IepGoalStatus.ACTIVE)) return { message: IepStepText.ALL_ACHIEVED };
  if (!design.goals.some((goal) => goal.status === IepGoalStatus.ACTIVE && goal.current.owners.length > 0)) return { message: IepStepText.ASSIGN_OWNER };
  if (design.open_note_count > 0) return { message: design.can_write ? IepStepText.RESOLVE_NOTES : IepStepText.WAIT_FOR_NOTES };
  return { message: design.can_manage ? IepStepText.MARK_READY : IepStepText.ASK_COORDINATOR };
}

// ---- Goals of a plan

export type GoalFilter = IepGoalStatus | typeof ALL_GOAL_STATUSES;

export const visibleGoals = (goals: readonly IepGoal[], filter: GoalFilter): IepGoal[] => (filter === ALL_GOAL_STATUSES ? [...goals] : goals.filter((goal) => goal.status === filter));

// Where Back goes from a page of a student: the page before it when that was another page of the same student, with its
// filters, and the list of students otherwise (a page opened by its address, or from somewhere else).
export function iepBackTarget(previous: { pathname: string; search: string } | null, current: string, studentId: string): string {
  const base = iepStudentRoute(studentId);
  const inside = previous !== null && (previous.pathname === base || previous.pathname.startsWith(`${base}/`)) && previous.pathname !== current;
  return inside ? `${previous.pathname}${previous.search}` : Route.IEP;
}

// ---- Notes of the coordinator

// The notes of one goal, or of the plan as a whole when no goal is given.
export const notesOf = (notes: readonly IepNote[], goalId: string | null) => notes.filter((note) => note.goal_id === goalId);

// The SE Teacher resolves an open note; the coordinator who wrote it can take it back while it is open.
export const canResolveNote = (note: IepNote, canWrite: boolean) => canWrite && note.resolved_at === null;
export const canWithdrawNote = (note: IepNote, canManage: boolean, email: string | undefined) => canManage && note.resolved_at === null && email !== undefined && note.author === email;

// ---- The plans of a student

// A plan or a report can be written for or read once the plan is ready, and after it closed.
export const planHasWeeks = (status: IepPlanStatus) => status === IepPlanStatus.READY || status === IepPlanStatus.CLOSED;

// "14 Sept to 4 Oct 2026 (3 weeks)".
export const planPeriodLabel = (plan: Pick<IepPlanInfo, "period_start" | "period_end" | "weeks">) =>
  `${shortDateLabel(plan.period_start)} to ${shortDateLabel(plan.period_end)} ${plan.period_end.slice(0, 4)} (${plan.weeks} ${plan.weeks === 1 ? IepPlanText.WEEK : IepPlanText.WEEKS_COUNT})`;

export const planOptions = (plans: readonly IepPlanItem[]): SelectOption[] => plans.map((plan) => ({ value: plan.id, label: `${planPeriodLabel(plan)}, ${PLAN_STATUS_LABEL[plan.plan_status]}` }));

// Monday to start a plan on, and the weeks it can last.
export const PLAN_WEEK_CHOICES: SelectOption[] = Array.from({ length: LIMITS.IEP_PLAN_WEEKS_MAX }, (_, index) => ({ value: String(index + 1), label: String(index + 1) }));

export type PlanForm = { period_start: string; weeks: string; copy_goals: boolean };
export type PlanFormErrors = { period_start?: string; weeks?: string };

// The Monday to offer: this week, or the week after the last plan when this week is taken.
export function defaultPlanStart(plans: readonly Pick<IepPlanInfo, "period_start" | "period_end">[], today: string): string {
  const start = mondayOf(today);
  const taken = plans.some((plan) => plan.period_start <= addDays(start, 6) && plan.period_end >= start);
  if (!taken) return start;
  const lastEnd = plans.reduce((latest, plan) => (plan.period_end > latest ? plan.period_end : latest), start);
  return addDays(lastEnd, 1);
}

export const emptyPlanForm = (plans: readonly Pick<IepPlanInfo, "period_start" | "period_end">[], today: string, copyGoals: boolean): PlanForm => ({
  period_start: defaultPlanStart(plans, today),
  weeks: "1",
  copy_goals: copyGoals,
});

export function planFormErrors(form: PlanForm): PlanFormErrors {
  const errors: PlanFormErrors = {};
  if (form.period_start === "") errors.period_start = IepPlanText.START_REQUIRED;
  else if (mondayOf(form.period_start) !== form.period_start) errors.period_start = IepPlanText.START_NOT_MONDAY;
  const weeks = Number(form.weeks);
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > LIMITS.IEP_PLAN_WEEKS_MAX) errors.weeks = IepPlanText.WEEKS_INVALID;
  return errors;
}

export const toPlanBody = (form: PlanForm) => ({ period_start: form.period_start, weeks: Number(form.weeks), copy_goals: form.copy_goals });
