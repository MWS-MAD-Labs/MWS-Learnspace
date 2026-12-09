import { IepGoalListText, IepNoteText, IepText, IepPlanBoardSkipLabel, IepPlanBoardText, IepWeekPlanStatusLabel, IepWeeklySectionText } from "#lib/constants/copy.ts";
import { IepGoalReviewStatus, IepGoalStatus, IepNoteField, IepPlanBoardSkip, IepWeekPlanStatus } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { emptyGoalForm, goalFormErrors, hasGoalFormErrors, type GoalForm } from "#lib/utils/iep.ts";
import { cleanPoints, emptyPoints, splitPoints } from "#lib/utils/points.ts";
import { addCalendarMonthsClamped, monthYearLabel, todayIn } from "#lib/utils/school-date.ts";
import { IEP_PLAN_TAB } from "#lib/constants/routes.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import type { ActionMenuItem } from "#lib/components/ui/ActionsMenu.svelte";
import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
import type { IepGoal, IepPlanBoardBody, IepPlanBoardGroupBody, IepPlanBoardGroupInfo, IepPlanBoardResult, IepPlanBoardRow, IepWeekProgress } from "#lib/validation/iep.ts";

// A group of the plan of a month: the goals its students follow. The first group is the one of everyone not named; the others name the students
// whose plan is different.
export type BoardGroup = { id?: string | null; key: string; is_rest: boolean; student_ids: string[]; goals: { key: string; form: GoalForm }[] };

export const SKIP_LABEL: Record<IepPlanBoardSkip, IepPlanBoardSkipLabel> = {
  [IepPlanBoardSkip.PLAN_NOT_FILLABLE]: IepPlanBoardSkipLabel.PLAN_NOT_FILLABLE,
  [IepPlanBoardSkip.NOT_YOUR_STUDENT]: IepPlanBoardSkipLabel.NOT_YOUR_STUDENT,
  [IepPlanBoardSkip.NO_PLAN]: IepPlanBoardSkipLabel.NO_PLAN,
  [IepPlanBoardSkip.GOALS_PRESENT]: IepPlanBoardSkipLabel.GOALS_PRESENT,
};

export const newGroup = (key: string, isRest: boolean, goalKey: string): BoardGroup => ({ key, is_rest: isRest, student_ids: [], goals: [{ key: goalKey, form: emptyGoalForm() }] });

// The months the picker offers: those of the school year when it is known, else three before this month and six after it, as YYYY-MM.
// A month asked for that is outside the year is kept, so the choice is never empty.
export function monthOptions(today: string = todayIn(SCHOOL_TIME_ZONE), year: readonly string[] = [], also: string | null = null): { value: string; label: string }[] {
  if (year.length > 0) {
    const months = also && !year.includes(also) ? [...year, also].sort() : year;
    return months.map((month) => ({ value: month, label: monthYearLabel(`${month}-01`) }));
  }
  const first = `${today.slice(0, 7)}-01`;
  return Array.from({ length: 10 }, (_, index) => addCalendarMonthsClamped(first, index - 3)).map((day) => ({ value: day.slice(0, 7), label: monthYearLabel(day) }));
}

// A student named in a group leaves the group they were in, so they are in one place.
export function withStudents(groups: readonly BoardGroup[], key: string, ids: readonly string[]): BoardGroup[] {
  return groups.map((group) => (group.key === key ? { ...group, student_ids: [...ids] } : group.is_rest ? group : { ...group, student_ids: group.student_ids.filter((id) => !ids.includes(id)) }));
}

// The students a group may still take: those named in no other group.
export const availableFor = (groups: readonly BoardGroup[], key: string, rows: readonly IepPlanBoardRow[]): IepPlanBoardRow[] =>
  rows.filter((row) => !groups.some((group) => group.key !== key && !group.is_rest && group.student_ids.includes(row.student.id)));

// The students the group of everyone not named reaches: those named in no other group.
export const restRows = (groups: readonly BoardGroup[], rows: readonly IepPlanBoardRow[]): IepPlanBoardRow[] => rows.filter((row) => !groups.some((group) => !group.is_rest && group.student_ids.includes(row.student.id)));

// A group has something in it once a word is written or a student is chosen; an empty one is left out of everything below.
export const isFilled = (group: BoardGroup) =>
  group.student_ids.length > 0 || group.goals.some((goal) => [...goal.form.goal_points, ...goal.form.strategy_points].some((point) => point.trim() !== ""));
export const filledGroups = (groups: readonly BoardGroup[]) => groups.filter(isFilled);
export const hasEntries = (groups: readonly BoardGroup[]) => groups.some(isFilled);

// The students whose plan the goals would reach: those of the groups that can still be filled.
export function reachedRows(groups: readonly BoardGroup[], rows: readonly IepPlanBoardRow[]): IepPlanBoardRow[] {
  const filled = filledGroups(groups);
  const named = new Set(filled.flatMap((group) => (group.is_rest ? [] : group.student_ids)));
  return rows.filter((row) => row.fillable && (named.has(row.student.id) || filled.some((group) => group.is_rest)));
}

export type BoardProblem = IepPlanBoardText.GROUP_NEEDS_STUDENTS | IepPlanBoardText.NO_STUDENTS;

export function boardProblems(groups: readonly BoardGroup[], rows: readonly IepPlanBoardRow[]): BoardProblem[] {
  const filled = filledGroups(groups);
  const found: BoardProblem[] = [];
  if (filled.length === 0) return found;
  if (filled.some((group) => !group.is_rest && group.student_ids.length === 0)) found.push(IepPlanBoardText.GROUP_NEEDS_STUDENTS);
  if (reachedRows(groups, rows).length === 0) found.push(IepPlanBoardText.NO_STUDENTS);
  return found;
}

// A group is complete when it has goals and each of them has both texts.
export const groupHasErrors = (group: BoardGroup) => group.goals.length === 0 || group.goals.some((goal) => hasGoalFormErrors(goalFormErrors(goal.form)));

// What keeps Apply Goals off: nothing written, or a goal without its words, then whatever stands in the way of reaching students.
export function applyBlockers(groups: readonly BoardGroup[], rows: readonly IepPlanBoardRow[]): IepPlanBoardText[] {
  const filled = filledGroups(groups);
  const found: IepPlanBoardText[] = [];
  if (filled.length === 0 || filled.some(groupHasErrors)) found.push(IepPlanBoardText.GOAL_INCOMPLETE);
  return [...found, ...boardProblems(groups, rows)];
}

// A named group can go only while another stays: there is always one to write in.
export const canRemoveGroup = (groups: readonly BoardGroup[]) => groups.filter((group) => !group.is_rest).length > 1;
export const canAddGroup = (groups: readonly BoardGroup[]) => groups.length < LIMITS.IEP_PLAN_BOARD_GROUPS_MAX;
export const canAddBoardGoal = (group: BoardGroup) => group.goals.length < LIMITS.IEP_PLAN_BOARD_GOALS_MAX;

export function canApply(groups: readonly BoardGroup[], rows: readonly IepPlanBoardRow[], working: boolean): boolean {
  const filled = filledGroups(groups);
  return !working && filled.length > 0 && !filled.some(groupHasErrors) && boardProblems(groups, rows).length === 0;
}

// What is sent: the texts cleaned, a group of everyone not named with no students listed.
export const requestOf = (month: string, week: string | null, groups: readonly BoardGroup[]): IepPlanBoardBody => ({
  month,
  week,
  groups: filledGroups(groups).map((group) => ({
    student_ids: group.is_rest ? [] : group.student_ids,
    is_rest: group.is_rest,
    goals: group.goals.map((goal) => ({ goal_points: cleanPoints(goal.form.goal_points), strategy_points: cleanPoints(goal.form.strategy_points) })),
  })),
});

// One line for the plans filled, and the students passed over with why.
export function resultLines(result: IepPlanBoardResult, rows: readonly IepPlanBoardRow[]) {
  const name = (id: string) => rows.find((row) => row.student.id === id)?.student.full_name ?? id;
  return {
    applied: `${IepPlanBoardText.APPLIED} ${result.applied.length} ${IepPlanBoardText.PLANS}`,
    skipped: result.skipped.map((row) => `${name(row.student_id)}: ${SKIP_LABEL[row.reason]}`),
  };
}

export const WEEK_STATUS_LABEL: Record<IepWeekPlanStatus, IepWeekPlanStatusLabel> = {
  [IepWeekPlanStatus.DRAFT]: IepWeekPlanStatusLabel.DRAFT,
  [IepWeekPlanStatus.IN_REVIEW]: IepWeekPlanStatusLabel.IN_REVIEW,
  [IepWeekPlanStatus.REVISION_REQUESTED]: IepWeekPlanStatusLabel.REVISION_REQUESTED,
  [IepWeekPlanStatus.APPROVED]: IepWeekPlanStatusLabel.APPROVED,
};

export const WEEK_STATUS_TONE: Record<IepWeekPlanStatus, BadgeTone> = {
  [IepWeekPlanStatus.DRAFT]: BadgeTone.NEUTRAL,
  [IepWeekPlanStatus.IN_REVIEW]: BadgeTone.PRIMARY,
  [IepWeekPlanStatus.REVISION_REQUESTED]: BadgeTone.WARNING,
  [IepWeekPlanStatus.APPROVED]: BadgeTone.SUCCESS,
};

export const weekOptions = (weeks: readonly string[]): { value: string; label: string }[] => weeks.map((week, index) => ({ value: week, label: `Week ${index + 1}` }));

// The goals of a student, read in a table; they are written in the Plan tab.
export const GOAL_TABLE_COLUMNS: TableColumn[] = [
  { key: "number", label: IepGoalListText.COLUMN_NUMBER },
  { key: "goal", label: IepGoalListText.COLUMN_GOAL },
  { key: "status", label: IepGoalListText.COLUMN_STATUS },
  { key: "review", label: IepGoalListText.COLUMN_REVIEW },
  { key: "baseline", label: IepGoalListText.COLUMN_BASELINE },
  { key: "version", label: IepGoalListText.COLUMN_VERSION },
  { key: "owners", label: IepGoalListText.COLUMN_OWNERS },
  { key: "strategy", label: IepGoalListText.COLUMN_STRATEGY },
  { key: "actions", label: "" },
];

// What can still be done to a goal from the table: a note, reopening an achieved goal, and its history. Changing the words is for the group.
export const goalMenuItems = (goal: IepGoal, canManage: boolean, plan: IepDesignState): ActionMenuItem[] => [
  ...(canManage && goal.review_status === IepGoalReviewStatus.PENDING_REVIEW
    ? [{ label: IepGoalListText.APPROVE, action: () => plan.approveGoal(goal) }, { label: IepGoalListText.REVISION, action: () => plan.openRevision(goal) }]
    : []),
  ...(canManage ? [{ label: IepNoteText.ADD, action: () => plan.openNote(goal.id) }] : []),
  ...(canManage && goal.status !== IepGoalStatus.ACTIVE ? [{ label: IepText.REOPEN, action: () => plan.openReopen(goal) }] : []),
  ...(goal.history.length > 0 ? [{ label: IepText.HISTORY, action: () => plan.openHistory(goal) }] : []),
];

export const ownersList = (owners: readonly { person_id: string; name: string }[]) => [{ items: owners.map((owner) => ({ label: owner.name })) }];

// Who sees what of the plans of a week: the SE teacher writes the goals and sends the plan, the coordinator decides on it.
export const canWritePlans = (permissions: readonly string[]) => permissions.includes(Permission.IEP_WRITE);
export const canDecidePlans = (permissions: readonly string[]) => permissions.includes(Permission.IEP_MANAGE);
// A plan is sent when it has a goal and the scores of the week before were sent: the server refuses it otherwise.
export const canSubmitRow = (row: Pick<IepPlanBoardRow, "week_status" | "active_goal_count" | "needs_previous_week">, permissions: readonly string[]) =>
  canWritePlans(permissions) && (row.week_status === IepWeekPlanStatus.DRAFT || row.week_status === IepWeekPlanStatus.REVISION_REQUESTED) && row.active_goal_count > 0 && row.needs_previous_week === null;

// The week whose scores hold the plans back, when a plan that is otherwise ready waits for them: the earliest one, and its name.
export function previousWeekHold(rows: readonly Pick<IepPlanBoardRow, "week_status" | "active_goal_count" | "needs_previous_week">[], weeks: readonly string[], permissions: readonly string[]): { week: string; label: string } | null {
  const held = rows.filter((row) => row.needs_previous_week !== null && canSubmitRow({ ...row, needs_previous_week: null }, permissions)).map((row) => row.needs_previous_week!);
  const week = held.sort()[0];
  if (!week) return null;
  const at = weeks.indexOf(week);
  return { week, label: at >= 0 ? `${IepPlanBoardText.WEEK} ${at + 1}` : week };
}
// The goals can be written while some plan is a draft or was sent back; once all wait for a decision or are approved, nothing is written here.
export const hasEditableRow = (rows: readonly Pick<IepPlanBoardRow, "week_status">[]) => rows.some((row) => row.week_status === IepWeekPlanStatus.DRAFT || row.week_status === IepWeekPlanStatus.REVISION_REQUESTED);
// Submit All is on when a plan with a goal is a draft or was sent back; Approve All when a plan waits for a decision.
export const canSubmitAll = (rows: readonly Pick<IepPlanBoardRow, "week_status" | "active_goal_count" | "needs_previous_week">[], permissions: readonly string[]) => rows.some((row) => canSubmitRow(row, permissions));
export const canApproveAll = (rows: readonly Pick<IepPlanBoardRow, "week_status">[], permissions: readonly string[]) => rows.some((row) => canDecideRow(row, permissions));

// One line for a toast: how many were done, and the students passed over with why.
export function bulkSummary(done: number, label: string, skipped: readonly { student_id: string; message: string }[], rows: readonly IepPlanBoardRow[]): string {
  const name = (id: string) => rows.find((row) => row.student.id === id)?.student.full_name ?? id;
  const passed = skipped.map((item) => `${name(item.student_id)}: ${item.message}`);
  return [`${label} ${done}`, ...(passed.length > 0 ? [`${IepPlanBoardText.PASSED_OVER} ${passed.join("; ")}`] : [])].join(". ");
}

export const canDecideRow = (row: Pick<IepPlanBoardRow, "week_status">, permissions: readonly string[]) => canDecidePlans(permissions) && row.week_status === IepWeekPlanStatus.IN_REVIEW;

export const NOTE_FIELD_LABEL: Record<IepNoteField, IepPlanBoardText> = {
  [IepNoteField.GOAL]: IepPlanBoardText.REVISION_GOAL,
  [IepNoteField.STRATEGY]: IepPlanBoardText.REVISION_STRATEGY,
  [IepNoteField.BOTH]: IepPlanBoardText.REVISION_BOTH,
};

export const NOTE_FIELD_OPTIONS = Object.values(IepNoteField).map((value) => ({ value, label: NOTE_FIELD_LABEL[value] }));

// What the coordinator says about each goal of a plan sent back: the part to revise (none when it stays as it is), and why.
export type RevisionForm = Record<string, { field: IepNoteField | null; text: string }>;

export const emptyRevision = (goals: readonly { id: string }[]): RevisionForm => Object.fromEntries(goals.map((goal) => [goal.id, { field: null, text: "" }]));

const chosen = (form: RevisionForm) => Object.entries(form).filter(([, item]) => item.field !== null);

// A plan can be sent back when at least one goal has a part to revise and each of those says what to change.
export const canSendBack = (form: RevisionForm, sending: boolean) => !sending && chosen(form).length > 0 && chosen(form).every(([, item]) => item.text.trim() !== "");

export const revisionItems = (form: RevisionForm) => chosen(form).map(([goal_id, item]) => ({ goal_id, field: item.field!, text: item.text.trim() }));

// The choice of a goal that stays as it is, then each part of it.
export const NO_CHANGE = "NONE";
export const REVISION_PART_OPTIONS: { value: IepNoteField | typeof NO_CHANGE; label: string }[] = [{ value: NO_CHANGE, label: IepPlanBoardText.REVISION_NO_CHANGE }, ...NOTE_FIELD_OPTIONS];

// The notes still open from a plan sent back, as the rows of a list popover.
export const revisionListGroups = (notes: IepPlanBoardRow["revision_notes"]) => [
  { items: notes.map((note) => ({ label: `${note.goal_text ?? IepPlanBoardText.REVISION_UNKNOWN_GOAL}${note.field ? ` (${NOTE_FIELD_LABEL[note.field]})` : ""}`, hint: note.text })) },
];

const pointsOrBlank = (text: string) => {
  const points = splitPoints(text);
  return points.length > 0 ? points : emptyPoints();
};

export const groupFormOf = (info: IepPlanBoardGroupInfo): BoardGroup => ({
  id: info.id,
  key: `saved-${info.id}`,
  is_rest: info.is_rest,
  student_ids: info.students.map((student) => student.id),
  goals: info.goals.map((goal, index) => ({ key: `saved-${info.id}-goal-${index}`, form: { goal_points: pointsOrBlank(goal.goal_text), strategy_points: pointsOrBlank(goal.strategy_support), short_goal_id: null, baseline_score: null, baseline_response: "" } })),
});

// The name of a written group: the rest, or a numbered group in the order they come.
export const savedGroupTitle = (groups: readonly IepPlanBoardGroupInfo[], index: number) =>
  groups[index]!.is_rest ? IepPlanBoardText.REST_NAME : `${IepPlanBoardText.GROUP_NAME} ${groups.slice(0, index + 1).filter((group) => !group.is_rest).length}`;

// The written groups turned sideways, as in the outcome of the week: a row for each thing written and a column for each group.
export const savedGroupKey = (group: IepPlanBoardGroupInfo, index: number) => group.id ?? `legacy-${index}`;

export const savedColumns = (groups: readonly IepPlanBoardGroupInfo[]): TableColumn[] => [
  { key: "field", label: IepPlanBoardText.COL_FIELD, width: "9rem" },
  ...groups.map((group, index) => ({ key: savedGroupKey(group, index), label: savedGroupTitle(groups, index) })),
];

export type SavedField = { key: string; kind: "students" | "status" | "goal" | "strategy"; number: number; label: string };

// Students and status first, then each goal with its strategy as far as the group with the most goals reaches, then as far as the group with the most goals reaches. What the coordinator can do to a group is in its heading.
export const savedFieldRows = (groups: readonly IepPlanBoardGroupInfo[]): SavedField[] => {
  const most = Math.max(0, ...groups.map((group) => group.goals.length));
  return [
    { key: "students", kind: "students", number: 0, label: IepPlanBoardText.COL_STUDENTS },
    { key: "status", kind: "status", number: 0, label: IepPlanBoardText.COL_STATUS },
    ...Array.from({ length: most }, (_, index) => [
      { key: `goal-${index}`, kind: "goal" as const, number: index + 1, label: IepPlanBoardText.COL_GOAL },
      { key: `strategy-${index}`, kind: "strategy" as const, number: index + 1, label: IepPlanBoardText.COL_STRATEGY },
    ]).flat(),
  ];
};

// The status that most needs attention among the students of a group: sent back first, then still a draft, then in review, then approved.
const STATUS_ATTENTION = [IepWeekPlanStatus.REVISION_REQUESTED, IepWeekPlanStatus.DRAFT, IepWeekPlanStatus.IN_REVIEW, IepWeekPlanStatus.APPROVED];

export const groupRows = (info: IepPlanBoardGroupInfo, rows: readonly IepPlanBoardRow[]) => rows.filter((row) => info.students.some((student) => student.id === row.student.id));

// The groups a reader sees: the SE teacher sees every group written; the coordinator only those with a plan that was sent, so a draft is not theirs yet.
export const groupsForReader = (groups: readonly IepPlanBoardGroupInfo[], rows: readonly IepPlanBoardRow[], writes: boolean): IepPlanBoardGroupInfo[] =>
  writes ? [...groups] : groups.filter((group) => groupRows(group, rows).some((row) => row.week_status !== IepWeekPlanStatus.DRAFT));

export const groupStatus = (info: IepPlanBoardGroupInfo, rows: readonly IepPlanBoardRow[]): IepWeekPlanStatus => {
  const held = groupRows(info, rows);
  return STATUS_ATTENTION.find((status) => held.some((row) => row.week_status === status)) ?? IepWeekPlanStatus.DRAFT;
};

// The students of a group as the rows of a list popover: each with the status of the plan and, when sent back, what was asked.
export const savedStudentsList = (info: IepPlanBoardGroupInfo, rows: readonly IepPlanBoardRow[]) => [
  {
    items: info.students.map((student) => {
      const row = rows.find((item) => item.student.id === student.id);
      const asked = row?.revision_notes.map((note) => note.text).join("; ");
      return { label: student.full_name, hint: row ? `${WEEK_STATUS_LABEL[row.week_status]}${asked ? `: ${asked}` : ""}` : undefined };
    }),
  },
];

// Students with nothing for the week, and those who only follow goals written in earlier weeks: neither is in a group written this week.
export const withoutGoals = (rows: readonly IepPlanBoardRow[]) => rows.filter((row) => row.week_goals.length === 0);
// The goals of earlier weeks that still go on this week, each told once with the week it began in and the students who follow it.
export type CarriedGoal = { key: string; goal_text: string; strategy_support: string; since: string; students: IepPlanBoardRow["student"][] };
export function carriedGoals(rows: readonly IepPlanBoardRow[], week: string | null): CarriedGoal[] {
  if (!week) return [];
  const found = new Map<string, CarriedGoal>();
  for (const row of rows) {
    for (const goal of row.week_goals) {
      if (goal.introduced_week >= week) continue;
      const key = `${goal.introduced_week}\n${goal.goal_text}\n${goal.strategy_support}`;
      const known = found.get(key);
      if (known) known.students.push(row.student);
      else found.set(key, { key, goal_text: goal.goal_text, strategy_support: goal.strategy_support, since: goal.introduced_week, students: [row.student] });
    }
  }
  return [...found.values()].sort((a, b) => a.since.localeCompare(b.since));
}
export const namesList = (rows: readonly IepPlanBoardRow[]) => [{ items: rows.map((row) => ({ label: row.student.full_name })) }];

// What a coordinator decides on for a group: the plans of its students that wait for it.
export const groupDecidable = (info: IepPlanBoardGroupInfo, rows: readonly IepPlanBoardRow[], permissions: readonly string[]) => groupRows(info, rows).filter((row) => canDecideRow(row, permissions));

// A group sent back: its goals are asked about once, and the notes go to the plan of each student in it.
export type GroupRevision = { title: string; goals: { id: string; goal_text: string; strategy_support: string }[]; rows: IepPlanBoardRow[] };
export const groupRevisionOf = (title: string, info: IepPlanBoardGroupInfo, rows: IepPlanBoardRow[]): GroupRevision => ({
  title,
  goals: info.goals.map((goal, index) => ({ id: `goal-${index}`, ...goal })),
  rows,
});

// The notes of a group for one student: each goal is the student's goal with the same words; a student who has none of them is left out.
export const itemsForRow = (items: ReturnType<typeof revisionItems>, group: GroupRevision, row: IepPlanBoardRow) =>
  items.flatMap((item) => {
    const goal = group.goals.find((candidate) => candidate.id === item.goal_id);
    const mine = goal && row.week_goals.find((own) => own.goal_text === goal.goal_text && own.strategy_support === goal.strategy_support);
    return mine ? [{ ...item, goal_id: mine.id }] : [];
  });

// The form of the week: the groups already written, to change in place, and the group of everyone to write in when none was written.
export function boardFromSaved(saved: readonly IepPlanBoardGroupInfo[]): BoardGroup[] {
  const written = saved.filter((info) => info.id !== null && info.editable).map(groupFormOf);
  return written.some((group) => group.is_rest) ? written : [newGroup("group-0", true, "goal-0"), ...written];
}

const isSaved = (group: BoardGroup) => !!group.id;
export const newGroups = (groups: readonly BoardGroup[]) => groups.filter((group) => !isSaved(group));

// The groups already written that differ from how they were read, by what would be sent.
export const changedGroups = (groups: readonly BoardGroup[], initial: Readonly<Record<string, string>>, month: string) =>
  groups.filter((group) => isSaved(group) && JSON.stringify(groupRequestOf(month, group)) !== initial[group.id!]);

// What keeps Save Goals off: nothing changed or written, a goal without its words, a named group without students, or no student to reach.
export function saveBlockers(groups: readonly BoardGroup[], changed: readonly BoardGroup[], rows: readonly IepPlanBoardRow[]): IepPlanBoardText[] {
  const fresh = filledGroups(newGroups(groups));
  const touched = [...changed, ...fresh];
  const found: IepPlanBoardText[] = [];
  if (touched.length === 0 || touched.some(groupHasErrors)) found.push(IepPlanBoardText.GOAL_INCOMPLETE);
  if (changed.some((group) => !group.is_rest && group.student_ids.length === 0)) found.push(IepPlanBoardText.GROUP_NEEDS_STUDENTS);
  return [...found, ...boardProblems(newGroups(groups), rows)];
}

export const groupRequestOf = (month: string, group: BoardGroup): IepPlanBoardGroupBody => ({
  month,
  student_ids: group.student_ids,
  goals: group.goals.map((goal) => ({ goal_points: cleanPoints(goal.form.goal_points), strategy_points: cleanPoints(goal.form.strategy_points) })),
});

// The goals of a week are written on a page of their own under the Plan tab; it carries the month and the week looked at.
export const planStepRoute = (step: "goals" | "scores" | "outcome", month: string, week: string | null) => `${IEP_PLAN_TAB}/${step}?month=${encodeURIComponent(month)}${week ? `&week=${encodeURIComponent(week)}` : ""}`;
export const planGoalsRoute = (month: string, week: string | null) => planStepRoute("goals", month, week);
export const planRoute = (month: string, week: string | null) => `${IEP_PLAN_TAB}?month=${encodeURIComponent(month)}${week ? `&week=${encodeURIComponent(week)}` : ""}`;

// The month and the week an address asks for; what is not a month or a day is left out.
export function planQuery(params: { get(name: string): string | null }): { month: string | null; week: string | null } {
  const month = params.get("month");
  const week = params.get("week");
  return { month: month && /^\d{4}-\d{2}$/.test(month) ? month : null, week: week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? week : null };
}

// Nothing new is written for the week while some student has goals carried in.
export const noNewGoals = (saved: readonly unknown[], rows: readonly Pick<IepPlanBoardRow, "active_goal_count">[]) => saved.length === 0 && rows.some((row) => row.active_goal_count > 0);

export type WeekState = "EMPTY" | "DRAFT" | "IN_REVIEW" | "APPROVED";
export type WeekSegment = { week: string; label: string; state: WeekState; tone: BadgeTone; status: string };
const WEEK_STATE_STATUS: Record<WeekState, string> = { EMPTY: IepPlanBoardText.WEEK_EMPTY, DRAFT: IepPlanBoardText.WEEK_DRAFT, IN_REVIEW: IepPlanBoardText.WEEK_IN_REVIEW, APPROVED: IepPlanBoardText.WEEK_APPROVED };
const WEEK_STATE_TONE: Record<WeekState, BadgeTone> = { EMPTY: BadgeTone.NEUTRAL, DRAFT: BadgeTone.WARNING, IN_REVIEW: BadgeTone.INFO, APPROVED: BadgeTone.SUCCESS };

// The state of a week from how far it is written: approved when every plan is, in review when one waits, a draft when goals are written, else empty.
export const weekStateOf = (progress: Pick<IepWeekProgress, "total" | "written" | "in_review" | "approved"> | undefined): WeekState => {
  if (!progress) return "EMPTY";
  if (progress.total > 0 && progress.approved >= progress.total) return "APPROVED";
  if (progress.in_review > 0) return "IN_REVIEW";
  return progress.written > 0 ? "DRAFT" : "EMPTY";
};
export const weekSegments = (weeks: readonly string[], progress: readonly IepWeekProgress[]): WeekSegment[] =>
  weeks.map((week, index) => {
    const state = weekStateOf(progress.find((item) => item.week === week));
    return { week, label: `${IepPlanBoardText.WEEK} ${index + 1}`, state, tone: WEEK_STATE_TONE[state], status: WEEK_STATE_STATUS[state] };
  });

// The carried goals read as rows, as the week is: each goal with its strategy, since when and who follows it, one under the other; only the goal is numbered.
export type CarriedField = { key: string; label: string; kind: "text" | "since" | "students"; text: string; start: boolean; goal: CarriedGoal };
export const carriedFieldRows = (goals: readonly CarriedGoal[]): CarriedField[] =>
  goals.flatMap((goal, index) => {
    const n = goals.length > 1 ? ` ${index + 1}` : "";
    return [
      { key: `goal-${goal.key}`, label: `${IepWeeklySectionText.COL_GOAL}${n}`, kind: "text" as const, text: goal.goal_text, start: index > 0, goal },
      { key: `strategy-${goal.key}`, label: IepWeeklySectionText.COL_STRATEGY, kind: "text" as const, text: goal.strategy_support, start: false, goal },
      { key: `since-${goal.key}`, label: IepPlanBoardText.CARRIED_SINCE, kind: "since" as const, text: "", start: false, goal },
      { key: `students-${goal.key}`, label: IepPlanBoardText.CARRIED_STUDENTS, kind: "students" as const, text: "", start: false, goal },
    ];
  });

// The written groups one under the other in one column, as the goals carried in are read: a row with the group and where its plans stand, then its students and each
// of its goals with the strategy. Only the goal is numbered, and only when the group has more than one; `start` marks where a group begins, after the first.
export type SavedRow = { key: string; kind: "title" | "students" | "goal" | "strategy"; label: string; group: IepPlanBoardGroupInfo; title: string; goal: number; start: boolean };
export const savedStackedRows = (groups: readonly IepPlanBoardGroupInfo[]): SavedRow[] =>
  groups.flatMap((group, index) => {
    const key = savedGroupKey(group, index);
    const title = savedGroupTitle(groups, index);
    const base = { group, title, goal: 0, start: false };
    return [
      { ...base, key: `${key}:title`, kind: "title" as const, label: title, start: index > 0 },
      { ...base, key: `${key}:students`, kind: "students" as const, label: IepPlanBoardText.COL_STUDENTS },
      ...group.goals.flatMap((_goal, at) => [
        { ...base, key: `${key}:goal-${at}`, kind: "goal" as const, label: group.goals.length > 1 ? `${IepPlanBoardText.COL_GOAL} ${at + 1}` : IepPlanBoardText.COL_GOAL, goal: at },
        { ...base, key: `${key}:strategy-${at}`, kind: "strategy" as const, label: IepPlanBoardText.COL_STRATEGY, goal: at },
      ]),
    ];
  });
export const SAVED_STACKED_COLUMNS: TableColumn[] = [
  { key: "field", label: IepPlanBoardText.COL_FIELD, width: "9rem" },
  { key: "value", label: IepPlanBoardText.COL_GOALS },
];
