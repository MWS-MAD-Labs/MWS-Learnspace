import {
  GoalTagText,
  IepColumnLabel,
  IepGoalStatusLabel,
  IepIncompleteText,
  IepListText,
  IepOutstandingHint,
  IepOutstandingLabel,
  IepPlanStatusLabel,
  IepPlanText,
  IepOverviewStep,
  IepJourneyText,
  IepStepText,
  IepTabLabel,
  ClassText,
} from "#lib/constants/copy.ts";
import { ALL_GOAL_STATUSES, IepEvidenceState, IepGoalStatus, IepOutstanding, IepPlanStatus, IepQueue, IepReportStatus, IepReportType, SpecialNeedType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { iepMidSemesterRoute, iepMonthlyRoute, iepPlanIepRoute, iepProgramRoute, iepReportViewRoute, iepReviewRoute, iepWeeklyRoute, iepStudentReportsRoute, iepStudentRoute, IEP_STUDENTS_TAB } from "#lib/constants/routes.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import type { IepDesign, IepGoal, IepNote, IepPlanInfo, IepPlanItem, IepQueueCounts, IepStudent } from "#lib/validation/iep.ts";
import { weekLabel } from "./iep-evidence.ts";
import { monthYearLabel, shortDateLabel, shortMonthLabel } from "./school-date.ts";

export enum IepColumn {
  STUDENT = "student",
  NIS = "nis",
  CLASS = "class",
  NEEDS = "needs",
  SE_TEACHER = "se-teacher",
  STATUS = "status",
  GOALS = "goals",
  OPEN_ITEMS = "open-items",
  AWAITING = "awaiting",
  OVERDUE = "overdue",
  WAITING_PLAN = "waiting-plan",
}

export const IEP_COLUMNS: readonly TableColumn[] = [
  { key: IepColumn.STUDENT, label: IepColumnLabel.STUDENT },
  { key: IepColumn.NIS, label: IepColumnLabel.NIS },
  { key: IepColumn.CLASS, label: IepColumnLabel.CLASS },
  { key: IepColumn.NEEDS, label: IepColumnLabel.NEEDS },
  { key: IepColumn.SE_TEACHER, label: IepColumnLabel.SE_TEACHER },
  { key: IepColumn.STATUS, label: IepColumnLabel.STATUS },
  { key: IepColumn.GOALS, label: IepColumnLabel.GOALS },
  { key: IepColumn.OPEN_ITEMS, label: IepColumnLabel.OPEN_ITEMS },
];

// Reviewers also see how many reports of each student wait for them, and the coordinator gets the action to mark a plan ready.
// In the list of plans to mark, the week of the plan that waits comes right after the student.
// The columns that only say something for some students (the reports waiting, the weeks late, the open items) are left out of a
// list where none of the students has a value in them. Without rows, every column is there.
const EMPTY_WHEN_NONE: Partial<Record<string, (item: IepStudent) => boolean>> = {
  [IepColumn.AWAITING]: (item) => item.awaiting_review > 0,
  [IepColumn.OVERDUE]: (item) => item.overdue_weeks > 0,
  [IepColumn.OPEN_ITEMS]: (item) => item.outstanding_actions.length > 0,
};

export const iepColumns = (reviewer: boolean, queue: IepQueue = IepQueue.ALL, rows?: readonly IepStudent[]): readonly TableColumn[] => {
  const base =
    queue === IepQueue.READY_TO_MARK
      ? IEP_COLUMNS.flatMap((column) => (column.key === IepColumn.STUDENT ? [column, { key: IepColumn.WAITING_PLAN, label: IepColumnLabel.WAITING_PLAN }] : [column]))
      : IEP_COLUMNS;
  const columns = reviewer
    ? base.flatMap((column) =>
        column.key === IepColumn.STATUS ? [column, { key: IepColumn.AWAITING, label: IepListText.AWAITING_REVIEW }, { key: IepColumn.OVERDUE, label: IepIncompleteText.OVERDUE }] : [column],
      )
    : base;
  return rows ? columns.filter((column) => !EMPTY_WHEN_NONE[column.key] || rows.some(EMPTY_WHEN_NONE[column.key]!)) : columns;
};

// A draft that can be marked ready says so in its status; every other plan keeps the name of its state.
export const iepListStatus = (item: IepStudent): { label: string; tone: BadgeTone } =>
  item.ready_to_mark ? { label: IepListText.READY_TO_MARK, tone: BadgeTone.PRIMARY } : { label: PLAN_STATUS_LABEL[item.plan_status], tone: PLAN_STATUS_TONE[item.plan_status] };

// `dot` marks a list that has something waiting for the person.
export type IepQueueTab = { value: IepQueue; label: string; count: number; dot: boolean };

// The lists of students a person works from: everyone, and for the coordinator the plans waiting to be marked ready. Reports to review are in the
// Narrative tab. Someone who has only one list has no tabs.
export function iepQueueTabs(permissions: readonly string[], counts: IepQueueCounts | null): IepQueueTab[] {
  const manager = permissions.includes(Permission.IEP_MANAGE);
  if (!manager) return [];
  return [
    { value: IepQueue.ALL, label: IepListText.ALL_STUDENTS, count: counts?.all ?? 0, dot: false },
    ...(manager ? [{ value: IepQueue.READY_TO_MARK, label: IepListText.READY_TO_MARK, count: counts?.ready_to_mark ?? 0, dot: (counts?.ready_to_mark ?? 0) > 0 }] : []),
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

// "Goal 1": the short name of a goal, or "Goal 1.1" by its number in the Plan IEP.
export const goalTagLabel = (number: number, short: string | null = null) => `${GoalTagText.NAME} ${short ?? number}`;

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

// "November 2026" for a plan: a plan is the weeks of a month.
export const planMonthName = (plan: Pick<IepPlanInfo, "month">) => monthYearLabel(`${plan.month}-01`);

// A plan of a month is named by its month; a plan of the school year, by its dates, since its first month is not its name.
export const planName = (plan: Pick<IepPlanInfo, "month" | "days" | "period_start" | "period_end">) => (plan.days > LIMITS.IEP_WEEK_DAYS_MAX ? planPeriodLabel(plan) : planMonthName(plan));

// The plan that waits to be marked, with how many more wait after it: "Jun 2026" or "Jun 2026 +2".
export function waitingPlanLabel(item: Pick<IepStudent, "plan" | "ready_plan_count">): string {
  if (!item.plan) return ClassText.EMPTY_VALUE;
  return item.ready_plan_count > 1 ? `${planName(item.plan)} +${item.ready_plan_count - 1}` : planName(item.plan);
}

// The plain cells. The student, status and open items have their own markup.
export function iepCell(item: IepStudent, key: string): string {
  switch (key) {
    case IepColumn.NIS:
      return item.student.nis ?? ClassText.EMPTY_VALUE;
    case IepColumn.CLASS:
      return item.class?.name ?? ClassText.EMPTY_VALUE;
    case IepColumn.GOALS:
      return String(item.active_goal_count);
    case IepColumn.AWAITING:
      return item.awaiting_review > 0 ? String(item.awaiting_review) : ClassText.EMPTY_VALUE;
    case IepColumn.OVERDUE:
      return item.overdue_weeks > 0 ? `${item.overdue_weeks} ${item.overdue_weeks === 1 ? IepIncompleteText.OVERDUE_ONE : IepIncompleteText.OVERDUE_WEEKS}` : ClassText.EMPTY_VALUE;
    case IepColumn.WAITING_PLAN:
      return waitingPlanLabel(item);
    default:
      return "";
  }
}

// ---- Tabs of one student

export type IepStudentTab = { label: IepTabLabel; href: string; locked?: boolean; title?: string };

// Reviewing the plans that wait to be marked ready, one after the other: a page of its own, on the week that waits, apart from the tabs
// of the IEP of the student.
export const reviewHref = (item: Pick<IepStudent, "student" | "plan">) => withWeek(iepReviewRoute(item.student.id), item.plan?.period_start ?? null);

// The IEP of a student: the Plan IEP of the semester first, where its goals are written, then the documents, one for each stretch, and at the end
// how the student moves (Progress). The weeks and the months are always there; until the plan is ready they say so and where to go.
// The weeks and the reports wait for the Plan IEP of the semester: until it is approved their tabs are shown with a lock and lead nowhere.
export function iepStudentTabs(studentId: string, planIepApproved = true): IepStudentTab[] {
  const waits = (tab: IepStudentTab): IepStudentTab => (planIepApproved ? tab : { ...tab, locked: true, title: IepTabLabel.LOCKED });
  return [
    { label: IepTabLabel.PLAN_IEP, href: iepPlanIepRoute(studentId) },
    waits({ label: IepTabLabel.WEEKLY, href: iepWeeklyRoute(studentId) }),
    waits({ label: IepTabLabel.MONTHLY, href: iepMonthlyRoute(studentId) }),
    waits({ label: IepTabLabel.MID_SEMESTER, href: iepMidSemesterRoute(studentId) }),
    waits({ label: IepTabLabel.PROGRAM, href: iepProgramRoute(studentId) }),
    { label: IepTabLabel.PROGRESS, href: iepStudentRoute(studentId) },
  ];
}

// The page looked at is under a locked tab, or is a report of the student: its address goes to the Plan IEP instead.
export function lockedRedirect(pathname: string, tabs: readonly IepStudentTab[], studentId: string): string | null {
  if (!tabs.some((tab) => tab.locked)) return null;
  const under = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const locked = tabs.some((tab) => tab.locked && under(tab.href)) || under(iepStudentReportsRoute(studentId));
  return locked ? iepPlanIepRoute(studentId) : null;
}

// The tab a report belongs to: the weekly report to the weeks, the monthly one to the months, the mid semester report to its own tab and the semester report to the semester.
// Until the report is read its type is not known, and no tab is held.
const reportTab = (type: IepReportType | null, studentId: string): string | undefined =>
  type === IepReportType.WEEKLY ? iepWeeklyRoute(studentId) : type === IepReportType.MONTHLY ? iepMonthlyRoute(studentId) : type === null ? undefined : type === IepReportType.MID_SEMESTER ? iepMidSemesterRoute(studentId) : iepProgramRoute(studentId);

// The pages that belong to a tab without being under its address: a report to the tab of its type, the evidence to the weeks.
const tabOf = (pathname: string, studentId: string, reportType: IepReportType | null): string | undefined => {
  const under = (route: string) => pathname === route || pathname.startsWith(`${route}/`);
  if (under(iepStudentReportsRoute(studentId))) return reportTab(reportType, studentId);
  return undefined;
};

// The tab that holds a page: the tab it belongs to, else the longest tab address the path starts with. The address of the student is the
// overview and also the start of every other address, so it holds only what no other tab does.
export function activeTabHref(pathname: string, tabs: readonly IepStudentTab[], studentId = "", reportType: IepReportType | null = null): string | undefined {
  const other = studentId ? tabOf(pathname, studentId, reportType) : undefined;
  if (other && tabs.some((tab) => tab.href === other)) return other;
  // A report whose type is not read yet holds no tab, not the overview that every address starts with.
  if (studentId && pathname.startsWith(iepStudentReportsRoute(studentId))) return undefined;
  return tabs
    .filter((tab) => pathname === tab.href || pathname.startsWith(`${tab.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

// A page of a report, and the sheet of it for print: the report is a page of its own, whatever its type.
export const onReportPage = (pathname: string, studentId: string) => pathname === iepStudentReportsRoute(studentId) || pathname.startsWith(`${iepStudentReportsRoute(studentId)}/`);
export const onPrintPage = (pathname: string, studentId: string) => onReportPage(pathname, studentId) && pathname.endsWith("/view");

// Where a week of the card of weeks leads from a report: the weekly report of that week when it has one, else the page of the week.
export function weekReportTarget(plans: readonly IepPlanItem[], studentId: string, start: string, sheet = false): string {
  const unit = planHolding(plans, start)?.units.find((item) => item.week_starting === start);
  if (!unit?.report) return withWeek(iepWeeklyRoute(studentId), start);
  return sheet ? iepReportViewRoute(studentId, unit.report.id) : withWeek(iepWeeklyRoute(studentId), start);
}

// The page where a report is told, decided on and sent: there is no page of the report itself. A weekly report is on the page of its week, a
// monthly one on the page of its month, and the mid semester report on its own tab and the semester report under the IEP of the semester.
export function reportHomeRoute(studentId: string, report: { id: string; report_type: IepReportType; period_start: string }): string {
  if (report.report_type === IepReportType.WEEKLY) return withWeek(iepWeeklyRoute(studentId), report.period_start);
  if (report.report_type === IepReportType.MONTHLY) return withWeek(iepMonthlyRoute(studentId), report.period_start);
  return report.report_type === IepReportType.MID_SEMESTER ? iepMidSemesterRoute(studentId) : `${iepProgramRoute(studentId)}#report-${report.id}`;
}

// The pages of a week, with the picker of weeks above them: the overview, the weeks, the evidence of the week, and its report. Not the
// semester or the months, which move by their own stretch.
export const onWeekPage = (pathname: string, studentId: string) => {
  const under = (route: string) => pathname === route || pathname.startsWith(`${route}/`);
  return pathname === iepStudentRoute(studentId) || [iepWeeklyRoute(studentId), iepStudentReportsRoute(studentId)].some(under);
};

// The pages of a month: the months of the school year are beside them, in place of the weeks.
export const onMonthPage = (pathname: string, studentId: string) => pathname === iepMonthlyRoute(studentId) || pathname.startsWith(`${iepMonthlyRoute(studentId)}/`);

// The pages that wait for a ready plan: the weeks, the evidence, the months and the reports. Until then the address goes to the plan.
export const leavesForPlan = (pathname: string, studentId: string) =>
  [iepWeeklyRoute(studentId), iepMonthlyRoute(studentId), iepStudentReportsRoute(studentId)].some((route) => pathname === route || pathname.startsWith(`${route}/`));

// ---- What to do next on the plan

export type IepNextStep = { message: IepStepText };

// While the plan is not ready: what it waits for. Its goals come from the Plan IEP, whose approval also makes it ready; a plan that was put back to
// a draft is marked by the coordinator. A ready plan needs no hint, because the cards for this week and the reports say what comes next.
export function iepNextStep(design: Pick<IepDesign, "plan_status" | "plan_iep_approved" | "goals" | "can_manage">): IepNextStep | null {
  if (design.plan_status === IepPlanStatus.READY || design.plan_status === IepPlanStatus.CLOSED) return null;
  if (!design.plan_iep_approved) return { message: IepStepText.PLAN_IEP_FIRST };
  if (design.goals.length === 0) return { message: IepStepText.PREPARING };
  return { message: design.can_manage ? IepStepText.MARK_READY : IepStepText.ASK_COORDINATOR };
}

// Why a plan cannot be marked ready yet, the same rules as the server: an active goal with someone responsible for it, and no note of
// the coordinator left open. Null when it can.
export function readyBlock(design: IepDesign): IepStepText | null {
  if (design.goals.length === 0) return IepStepText.ADD_GOAL;
  if (!design.goals.some((goal) => goal.status === IepGoalStatus.ACTIVE)) return IepStepText.ALL_ACHIEVED;
  if (!design.goals.some((goal) => goal.status === IepGoalStatus.ACTIVE && goal.current.owners.length > 0)) return IepStepText.ASSIGN_OWNER;
  if (design.open_note_count > 0) return design.can_write ? IepStepText.RESOLVE_NOTES : IepStepText.WAIT_FOR_NOTES;
  return null;
}

// ---- The way through the IEP

export enum JourneyState {
  DONE = "done",
  NOW = "now",
  LOCKED = "locked",
}

export type JourneyStep = { title: string; detail: string; state: JourneyState };

// The steps from the Plan IEP to the reports, each with where it stands: told while the plan is not ready, so a page that is not open yet says why
// and what comes first.
export function iepJourney(design: Pick<IepDesign, "plan_status" | "plan_iep_approved">): JourneyStep[] {
  const ready = planHasWeeks(design.plan_status);
  const approved = ready || design.plan_iep_approved;
  return [
    { title: IepJourneyText.PLAN_IEP_TITLE, detail: approved ? IepJourneyText.PLAN_IEP_APPROVED : IepJourneyText.PLAN_IEP_DETAIL, state: approved ? JourneyState.DONE : JourneyState.NOW },
    { title: IepJourneyText.WEEKLY_TITLE, detail: IepJourneyText.WEEKLY_DETAIL, state: ready ? JourneyState.NOW : JourneyState.LOCKED },
    { title: IepJourneyText.MONTHLY_TITLE, detail: IepJourneyText.MONTHLY_DETAIL, state: JourneyState.LOCKED },
  ];
}

// ---- What the Overview says comes next

export type IepOverviewNext = { message: IepOverviewStep | IepStepText; href: string | null; label: IepOverviewStep | null };

// Where the student stands and what comes next for the person looking: the Plan IEP and the plan it makes ready, then the week to write, the report
// to send, and the review of it. `plan` is the plan item of the week looked at, with its evidence and its report.
export function overviewNext(design: IepDesign, plan: Pick<IepPlanItem, "evidence_state" | "report"> | null, canReview: boolean): IepOverviewNext | null {
  const step = iepNextStep(design);
  if (step) {
    const href = step.message === IepStepText.PLAN_IEP_FIRST ? iepPlanIepRoute(design.student.id) : step.message === IepStepText.MARK_READY ? reviewHref(design) : null;
    return { message: step.message, href, label: href ? IepOverviewStep.OPEN : null };
  }
  if (design.plan_status === IepPlanStatus.NOT_STARTED) return null;
  const weekly = iepWeeklyRoute(design.student.id);
  const to = (message: IepOverviewStep, href: string | null): IepOverviewNext => ({ message, href, label: href ? IepOverviewStep.OPEN : null });
  const report = plan?.report ?? null;
  if (!report) {
    if (plan?.evidence_state === IepEvidenceState.DRAFT) return design.can_write ? to(IepOverviewStep.CONTINUE_WEEK, weekly) : to(IepOverviewStep.WAIT_WEEK, null);
    if (plan?.evidence_state === IepEvidenceState.SUBMITTED) return design.can_write ? to(IepOverviewStep.SEND_REPORT, weekly) : to(IepOverviewStep.WAIT_SEND, null);
    return design.can_write ? to(IepOverviewStep.WRITE_WEEK, weekly) : to(IepOverviewStep.WAIT_WEEK, null);
  }
  switch (report.status) {
    case IepReportStatus.GENERATED:
      return design.can_write ? to(IepOverviewStep.SEND_REPORT, weekly) : to(IepOverviewStep.WAIT_SEND, null);
    case IepReportStatus.REVISION_REQUESTED:
      return design.can_write ? to(IepOverviewStep.REVISE_REPORT, weekly) : to(IepOverviewStep.WAIT_SEND, null);
    case IepReportStatus.EDITOR_REVIEW:
      return canReview ? to(IepOverviewStep.REVIEW_REPORT, weekly) : to(IepOverviewStep.WAIT_REVIEW, null);
    default:
      return to(IepOverviewStep.REPORT_APPROVED, weekly);
  }
}

// ---- Goals of a plan

export type GoalFilter = IepGoalStatus | typeof ALL_GOAL_STATUSES;

// The filter of the goals of a plan is for a plan that has both active and achieved goals.
export const hasBothGoalStatuses = (goals: readonly IepGoal[]) => goals.some((goal) => goal.status === IepGoalStatus.ACTIVE) && goals.some((goal) => goal.status === IepGoalStatus.ACHIEVED);

export const visibleGoals = (goals: readonly IepGoal[], filter: GoalFilter): IepGoal[] => (filter === ALL_GOAL_STATUSES ? [...goals] : goals.filter((goal) => goal.status === filter));

// Where Back goes from a page of a student: the page before it when that was another page of the same student, with its
// filters, and the list of students otherwise (a page opened by its address, or from somewhere else).
export function iepBackTarget(previous: { pathname: string; search: string } | null, current: string, studentId: string): string {
  const base = iepStudentRoute(studentId);
  const inside = previous !== null && (previous.pathname === base || previous.pathname.startsWith(`${base}/`)) && previous.pathname !== current;
  return inside ? `${previous.pathname}${previous.search}` : IEP_STUDENTS_TAB;
}

// ---- Notes of the coordinator

// The notes of one goal, or of the plan as a whole when no goal is given.
export const notesOf = (notes: readonly IepNote[], goalId: string | null) => notes.filter((note) => note.goal_id === goalId);

// The SE Teacher resolves an open note; the coordinator who wrote it can take it back while it is open.
export const canResolveNote = (note: Pick<IepNote, "resolved_at">, canWrite: boolean) => canWrite && note.resolved_at === null;
export const canWithdrawNote = (note: Pick<IepNote, "resolved_at" | "author">, canManage: boolean, email: string | undefined) => canManage && note.resolved_at === null && email !== undefined && note.author === email;

// ---- The plans of a student

// A plan or a report can be written for or read once the plan is ready, and after it closed.
export const planHasWeeks = (status: IepPlanStatus) => status === IepPlanStatus.READY || status === IepPlanStatus.CLOSED;

// "1 Nov to 30 Nov": the days of a plan.
export const planPeriodLabel = (plan: Pick<IepPlanInfo, "period_start" | "period_end">) => `${shortDateLabel(plan.period_start)} to ${shortDateLabel(plan.period_end)}`;


// "9-15 Nov", or "30 Nov-6 Dec" when the week crosses a month.
const planRange = (plan: Pick<IepPlanInfo, "period_start" | "period_end">) =>
  plan.period_start.slice(0, 7) === plan.period_end.slice(0, 7)
    ? `${Number(plan.period_start.slice(8))}-${Number(plan.period_end.slice(8))} ${shortMonthLabel(plan.period_end)}`
    : `${shortDateLabel(plan.period_start)}-${shortDateLabel(plan.period_end)}`;

// What a week of the strip says: "W2, 9-15 Nov". The whole name and the status are in its tooltip.
export const planChipLabel = (plan: Pick<IepPlanInfo, "period_start" | "period_end" | "week_number">) => `W${plan.week_number}, ${planRange(plan)}`;
export const planChipTitle = (plan: Pick<IepPlanItem, "period_start" | "plan_status">) => `${weekLabel(plan.period_start)}, ${PLAN_STATUS_LABEL[plan.plan_status]}`;

export type PlanMonth = { value: string; label: string };

// A week of the picker: a week of the school year, with the plan of the student for it when there is one.
export type PickerWeek = { start: string; end: string; weekNumber: number; plan: IepPlanItem | null };

type PickerCalendarWeek = { month: string; week_number: number; start_date: string; end_date: string };

// The months of the school year, oldest first. Before the calendar is known, the months the plans are in.
export function planMonths(calendar: readonly Pick<PickerCalendarWeek, "month">[], plans: readonly Pick<IepPlanInfo, "month">[]): PlanMonth[] {
  const months = calendar.length > 0 ? calendar.map((week) => week.month) : plans.map((plan) => plan.month);
  return [...new Set(months)].sort().map((value) => ({ value, label: monthYearLabel(`${value}-01`) }));
}

// The plan that holds a day: a plan is the weeks of a month.
export const planHolding = <T extends Pick<IepPlanInfo, "period_start" | "period_end">>(plans: readonly T[], day: string): T | null => plans.find((plan) => plan.period_start <= day && day <= plan.period_end) ?? null;

// The week a student opens on when the address names none: today's week, except for a reviewer, who opens on the latest week with a report waiting
// for review wherever it is, so what waits is found without hunting for its month. Null is today's week. The ones who write keep today's week even
// when its plan is a draft, because that is the plan they have to make ready.
export function defaultPlanWeek(plans: readonly IepPlanItem[], reviewer: boolean): string | null {
  if (!reviewer) return null;
  const waiting = plans
    .flatMap((plan) => plan.units)
    .filter((unit) => unit.report?.status === IepReportStatus.EDITOR_REVIEW)
    .sort((a, b) => b.week_starting.localeCompare(a.week_starting));
  return waiting[0]?.week_starting ?? null;
}

// The first day of the week of a plan that holds a day, or the first week of the plan when the day is before it.
export const planWeekOf = (plan: Pick<IepPlanItem, "units" | "period_start">, day: string): string => [...plan.units].reverse().find((unit) => unit.week_starting <= day)?.week_starting ?? plan.units[0]?.week_starting ?? plan.period_start;

// The last day of a week of a plan: the day before the next week begins, the end of the plan for the last one.
export const planWeekEnd = (plan: Pick<IepPlanItem, "units" | "period_end">, start: string): string => {
  const next = plan.units.find((unit) => unit.week_starting > start);
  return next ? addDaysIso(next.week_starting, -1) : plan.period_end;
};

const addDaysIso = (day: string, days: number): string => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

// The weeks of one month, oldest first, each with the plan that holds it, as that week stands: the evidence and the report of the week.
export function weeksOfMonth(calendar: readonly PickerCalendarWeek[], plans: readonly IepPlanItem[], month: string): PickerWeek[] {
  const stand = (plan: IepPlanItem | null, start: string): IepPlanItem | null => {
    if (!plan) return null;
    const unit = plan.units.find((item) => item.week_starting === start);
    return unit ? { ...plan, evidence_state: unit.evidence_state, report: unit.report } : plan;
  };
  const weeks: PickerWeek[] =
    calendar.length > 0
      ? calendar.filter((week) => week.month === month).map((week) => ({ start: week.start_date, end: week.end_date, weekNumber: week.week_number, plan: stand(planHolding(plans, week.start_date), week.start_date) }))
      : plans.filter((plan) => plan.month === month).flatMap((plan) => plan.units.map((unit) => ({ start: unit.week_starting, end: planWeekEnd(plan, unit.week_starting), weekNumber: unit.week_number, plan: stand(plan, unit.week_starting) })));
  return weeks.sort((a, b) => a.start.localeCompare(b.start));
}

// "W2, 9-15 Nov" for a week of the picker.
export const pickerChipLabel = (week: PickerWeek) => planChipLabel({ period_start: week.start, period_end: week.end, week_number: week.weekNumber });

// The whole name of a week and where its plan stands, or that it has no plan.
export const pickerChipTitle = (week: PickerWeek) => `${weekLabel(week.start)}, ${week.plan ? PLAN_STATUS_LABEL[week.plan.plan_status] : IepPlanText.NO_PLAN}`;

// The address of a page of the student, kept on the week that is looked at: the first day of its plan, none for this week.
export const withWeek = (href: string, week: string | null): string => (week ? `${href}?${IEP_WEEK_PARAM}=${week}` : href);
export const IEP_WEEK_PARAM = "week";

// The week an address names, when it is a date.
export const weekOfSearch = (search: Pick<URLSearchParams, "get">): string | null => {
  const week = search.get(IEP_WEEK_PARAM);
  return week !== null && /^\d{4}-\d{2}-\d{2}$/.test(week) ? week : null;
};
