import {
  IepColumnLabel,
  IepFormText,
  IepGoalStatusLabel,
  IepOutstandingHint,
  IepOutstandingLabel,
  IepPlanStatusLabel,
  IepTabLabel,
  ClassText,
} from "#lib/constants/copy.ts";
import { IepGoalStatus, IepOutstanding, IepPlanStatus, SpecialNeedType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { iepEvidenceRoute, iepStudentReportsRoute, iepStudentRoute } from "#lib/constants/routes.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import type { IepGoal, IepGoalBody, IepStudent } from "#lib/validation/iep.ts";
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

// ---- Tabs of one student

export type IepStudentTab = { label: IepTabLabel; href: string };

// Plan is always there. Weekly evidence and reports are for a ready IEP; a single tab is not shown (the layout checks).
export function iepStudentTabs(studentId: string, ready: boolean): IepStudentTab[] {
  return [
    { label: IepTabLabel.PLAN, href: iepStudentRoute(studentId) },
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
