import {
  IepColumnLabel,
  IepFormText,
  IepGoalStatusLabel,
  IepOutstandingHint,
  IepOutstandingLabel,
  IepPlanStatusLabel,
  IepStepText,
  IepTabLabel,
  ClassText,
} from "#lib/constants/copy.ts";
import { IepGoalStatus, IepOutstanding, IepPlanStatus, SpecialNeedType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { iepEvidenceRoute, iepStudentReportsRoute, iepStudentRoute } from "#lib/constants/routes.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import type { IepDesign, IepGoal, IepGoalBody, IepStudent } from "#lib/validation/iep.ts";
import { formatSchoolDateTime } from "./school-date.ts";

export enum IepColumn {
  STUDENT = "student",
  CLASS = "class",
  NEEDS = "needs",
  SE_TEACHER = "se-teacher",
  STATUS = "status",
  GOALS = "goals",
  OWNERS = "owners",
  OPEN_ITEMS = "open-items",
  UPDATED = "updated",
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

export const PLAN_STATUS_TONE: Record<IepPlanStatus, BadgeTone> = {
  [IepPlanStatus.READY]: BadgeTone.SUCCESS,
  [IepPlanStatus.DRAFT]: BadgeTone.WARNING,
  [IepPlanStatus.NOT_STARTED]: BadgeTone.NEUTRAL,
};

export const GOAL_STATUS_TONE: Record<IepGoalStatus, BadgeTone> = {
  [IepGoalStatus.ACTIVE]: BadgeTone.INFO,
  [IepGoalStatus.ACHIEVED]: BadgeTone.SUCCESS,
};

export const PLAN_STATUS_LABEL: Record<IepPlanStatus, IepPlanStatusLabel> = {
  [IepPlanStatus.NOT_STARTED]: IepPlanStatusLabel.NOT_STARTED,
  [IepPlanStatus.DRAFT]: IepPlanStatusLabel.DRAFT,
  [IepPlanStatus.READY]: IepPlanStatusLabel.READY,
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
    case IepColumn.UPDATED:
      return item.updated_at ? formatSchoolDateTime(item.updated_at, SCHOOL_TIME_ZONE) : ClassText.EMPTY_VALUE;
    default:
      return "";
  }
}

// ---- Goal form

export type GoalForm = {
  goal_text: string;
  strategy_support: string;
  success_criteria: string;
  effective_from: string;
  effective_to: string;
  owner_person_ids: string[];
};

export type GoalFormErrors = { goal_text?: string; strategy_support?: string; success_criteria?: string; effective_from?: string; effective_to?: string };

export const emptyGoalForm = (today: string): GoalForm => ({ goal_text: "", strategy_support: "", success_criteria: "", effective_from: today, effective_to: "", owner_person_ids: [] });

// The form of a goal as it stands now, to write the next version from.
export const goalFormOf = (goal: IepGoal): GoalForm => ({
  goal_text: goal.current.goal_text,
  strategy_support: goal.current.strategy_support,
  success_criteria: goal.current.success_criteria,
  effective_from: goal.current.effective_from,
  effective_to: goal.current.effective_to ?? "",
  owner_person_ids: goal.current.owners.map((owner) => owner.person_id),
});

const blankOrTooLong = (value: string) => value.trim() === "" || value.length > LIMITS.IEP_TEXT_MAX;

export function goalFormErrors(form: GoalForm): GoalFormErrors {
  const errors: GoalFormErrors = {};
  if (blankOrTooLong(form.goal_text)) errors.goal_text = IepFormText.GOAL_REQUIRED;
  if (blankOrTooLong(form.strategy_support)) errors.strategy_support = IepFormText.STRATEGY_REQUIRED;
  if (blankOrTooLong(form.success_criteria)) errors.success_criteria = IepFormText.CRITERIA_REQUIRED;
  if (form.effective_from === "") errors.effective_from = IepFormText.FROM_REQUIRED;
  else if (form.effective_to !== "" && form.effective_to < form.effective_from) errors.effective_to = IepFormText.DATE_ORDER;
  return errors;
}

export const hasGoalFormErrors = (errors: GoalFormErrors) => Object.keys(errors).length > 0;

export const toGoalBody = (form: GoalForm): IepGoalBody => ({
  goal_text: form.goal_text.trim(),
  strategy_support: form.strategy_support.trim(),
  success_criteria: form.success_criteria.trim(),
  effective_from: form.effective_from,
  effective_to: form.effective_to === "" ? null : form.effective_to,
  owner_person_ids: form.owner_person_ids,
});

// ---- Steps of one student: Plan, then Weekly Evidence, then Reports

export enum IepStepKey {
  PLAN = "plan",
  EVIDENCE = "evidence",
  REPORTS = "reports",
}

export enum IepStepState {
  DONE = "done",
  TODO = "todo",
  LOCKED = "locked",
}

export type IepStep = { key: IepStepKey; label: IepTabLabel; href: string; state: IepStepState; reason?: IepStepText };

// All three steps always show. Evidence and reports wait for a ready plan, and say so. submittedWeeks is how many weeks
// of evidence were submitted and reportCount how many reports were made (approved or not), or null while not known.
export function iepSteps(studentId: string, status: IepPlanStatus, submittedWeeks: number | null, reportCount: number | null = null): IepStep[] {
  const ready = status === IepPlanStatus.READY;
  const locked = { state: IepStepState.LOCKED, reason: IepStepText.LOCKED_PLAN } as const;
  return [
    { key: IepStepKey.PLAN, label: IepTabLabel.PLAN, href: iepStudentRoute(studentId), state: ready ? IepStepState.DONE : IepStepState.TODO },
    {
      key: IepStepKey.EVIDENCE,
      label: IepTabLabel.EVIDENCE,
      href: iepEvidenceRoute(studentId),
      ...(ready ? { state: submittedWeeks !== null && submittedWeeks > 0 ? IepStepState.DONE : IepStepState.TODO } : locked),
    },
    { key: IepStepKey.REPORTS, label: IepTabLabel.REPORTS, href: iepStudentReportsRoute(studentId), ...(ready ? { state: reportCount !== null && reportCount > 0 ? IepStepState.DONE : IepStepState.TODO } : locked) },
  ];
}

// The step that holds a page: the longest step address the path starts with, so a report keeps Reports lit.
export function activeStepHref(pathname: string, steps: readonly IepStep[]): string | undefined {
  return steps
    .filter((step) => pathname === step.href || pathname.startsWith(`${step.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

export type IepNextStep = { message: IepStepText; link?: { label: IepTabLabel; href: string } };

// What to do next, said on the step the person is on. null: nothing to add.
export function iepNextStep(key: IepStepKey, design: IepDesign, submittedWeeks: number | null): IepNextStep | null {
  const ready = design.plan_status === IepPlanStatus.READY;
  const evidence = { label: IepTabLabel.EVIDENCE, href: iepEvidenceRoute(design.student.id) };
  const reports = { label: IepTabLabel.REPORTS, href: iepStudentReportsRoute(design.student.id) };
  const collected = submittedWeeks !== null && submittedWeeks > 0;
  const empty = submittedWeeks === 0;

  switch (key) {
    case IepStepKey.PLAN:
      if (ready) return collected ? { message: IepStepText.NEXT_REPORT, link: reports } : { message: IepStepText.NEXT_EVIDENCE, link: evidence };
      if (design.goals.length === 0) return { message: IepStepText.ADD_GOAL };
      if (!design.goals.some((goal) => goal.status === IepGoalStatus.ACTIVE)) return { message: IepStepText.ALL_ACHIEVED };
      if (!design.goals.some((goal) => goal.status === IepGoalStatus.ACTIVE && goal.current.owners.length > 0)) return { message: IepStepText.ASSIGN_OWNER };
      return { message: design.can_manage ? IepStepText.MARK_READY : IepStepText.ASK_COORDINATOR };
    case IepStepKey.EVIDENCE:
      if (!ready) return null;
      return collected ? { message: IepStepText.NEXT_REPORT, link: reports } : empty ? { message: IepStepText.EVIDENCE_FIRST } : null;
    case IepStepKey.REPORTS:
      return ready && empty ? { message: IepStepText.REPORTS_NEED_EVIDENCE, link: evidence } : null;
  }
}
