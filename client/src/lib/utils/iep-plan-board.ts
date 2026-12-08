import { IepGoalListText, IepNoteText, IepText, IepPlanBoardSkipLabel, IepPlanBoardText, IepWeekPlanStatusLabel } from "#lib/constants/copy.ts";
import { IepGoalStatus, IepNoteField, IepPlanBoardSkip, IepWeekPlanStatus } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { emptyGoalForm, goalFormErrors, hasGoalFormErrors, type GoalForm } from "#lib/utils/iep.ts";
import { cleanPoints, emptyPoints, splitPoints } from "#lib/utils/points.ts";
import { addCalendarMonthsClamped, monthYearLabel, todayIn } from "#lib/utils/school-date.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import type { ActionMenuItem } from "#lib/components/ui/ActionsMenu.svelte";
import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
import type { IepGoal, IepPlanBoardBody, IepPlanBoardGroupBody, IepPlanBoardGroupInfo, IepPlanBoardResult, IepPlanBoardRow } from "#lib/validation/iep.ts";

// A group of the plan of a month: the goals its students follow. The first group is the one of everyone not named; the others name the students
// whose plan is different.
export type BoardGroup = { key: string; is_rest: boolean; student_ids: string[]; goals: { key: string; form: GoalForm }[] };

export const SKIP_LABEL: Record<IepPlanBoardSkip, IepPlanBoardSkipLabel> = {
  [IepPlanBoardSkip.PLAN_NOT_FILLABLE]: IepPlanBoardSkipLabel.PLAN_NOT_FILLABLE,
  [IepPlanBoardSkip.NOT_YOUR_STUDENT]: IepPlanBoardSkipLabel.NOT_YOUR_STUDENT,
  [IepPlanBoardSkip.NO_PLAN]: IepPlanBoardSkipLabel.NO_PLAN,
  [IepPlanBoardSkip.GOALS_PRESENT]: IepPlanBoardSkipLabel.GOALS_PRESENT,
};

export const newGroup = (key: string, isRest: boolean, goalKey: string): BoardGroup => ({ key, is_rest: isRest, student_ids: [], goals: [{ key: goalKey, form: emptyGoalForm() }] });

// The months the picker offers: three before this month and six after it, as YYYY-MM.
export function monthOptions(today: string = todayIn(SCHOOL_TIME_ZONE)): { value: string; label: string }[] {
  const first = `${today.slice(0, 7)}-01`;
  return Array.from({ length: 10 }, (_, index) => addCalendarMonthsClamped(first, index - 3)).map((day) => ({ value: day.slice(0, 7), label: monthYearLabel(day) }));
}

// A student named in a group leaves the group they were in, so they are in one place.
export function withStudents(groups: readonly BoardGroup[], key: string, ids: readonly string[]): BoardGroup[] {
  return groups.map((group) => (group.key === key ? { ...group, student_ids: [...ids] } : { ...group, student_ids: group.student_ids.filter((id) => !ids.includes(id)) }));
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
  { key: "version", label: IepGoalListText.COLUMN_VERSION },
  { key: "owners", label: IepGoalListText.COLUMN_OWNERS },
  { key: "strategy", label: IepGoalListText.COLUMN_STRATEGY },
  { key: "actions", label: "" },
];

// What can still be done to a goal from the table: a note, reopening an achieved goal, and its history. Changing the words is for the group.
export const goalMenuItems = (goal: IepGoal, canManage: boolean, plan: IepDesignState): ActionMenuItem[] => [
  ...(canManage ? [{ label: IepNoteText.ADD, action: () => plan.openNote(goal.id) }] : []),
  ...(canManage && goal.status !== IepGoalStatus.ACTIVE ? [{ label: IepText.REOPEN, action: () => plan.openReopen(goal) }] : []),
  ...(goal.history.length > 0 ? [{ label: IepText.HISTORY, action: () => plan.openHistory(goal) }] : []),
];

export const ownersList = (owners: readonly { person_id: string; name: string }[]) => [{ items: owners.map((owner) => ({ label: owner.name })) }];

// Who sees what of the plans of a week: the SE teacher writes the goals and sends the plan, the coordinator decides on it.
export const canWritePlans = (permissions: readonly string[]) => permissions.includes(Permission.IEP_WRITE);
export const canDecidePlans = (permissions: readonly string[]) => permissions.includes(Permission.IEP_MANAGE);
export const canSubmitRow = (row: Pick<IepPlanBoardRow, "week_status" | "active_goal_count">, permissions: readonly string[]) =>
  canWritePlans(permissions) && (row.week_status === IepWeekPlanStatus.DRAFT || row.week_status === IepWeekPlanStatus.REVISION_REQUESTED) && row.active_goal_count > 0;
// The goals can be written while some plan is a draft or was sent back; once all wait for a decision or are approved, nothing is written here.
export const hasEditableRow = (rows: readonly Pick<IepPlanBoardRow, "week_status">[]) => rows.some((row) => row.week_status === IepWeekPlanStatus.DRAFT || row.week_status === IepWeekPlanStatus.REVISION_REQUESTED);
// Submit All is on when a plan with a goal is a draft or was sent back; Approve All when a plan waits for a decision.
export const canSubmitAll = (rows: readonly Pick<IepPlanBoardRow, "week_status" | "active_goal_count">[], permissions: readonly string[]) => rows.some((row) => canSubmitRow(row, permissions));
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

// The group being edited is kept as a group of its own under this key, so the form of a new group is the form of an edit.
export const EDIT_GROUP_KEY = "edit";

const pointsOrBlank = (text: string) => {
  const points = splitPoints(text);
  return points.length > 0 ? points : emptyPoints();
};

export const groupFormOf = (info: IepPlanBoardGroupInfo): BoardGroup => ({
  key: EDIT_GROUP_KEY,
  is_rest: info.is_rest,
  student_ids: info.students.map((student) => student.id),
  goals: info.goals.map((goal, index) => ({ key: `edit-goal-${index}`, form: { goal_points: pointsOrBlank(goal.goal_text), strategy_points: pointsOrBlank(goal.strategy_support), short_goal_id: null } })),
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

// `index` is the place of the goal in its group; `number` is only what it is called, the one it has for the student in every week.
export type SavedField = { key: string; kind: "students" | "status" | "goal" | "strategy" | "actions"; number: number; index: number; label: string };

// Students and status first, then each goal with its strategy as far as the group with the most goals reaches, then what can be done to a group.
export const savedFieldRows = (groups: readonly IepPlanBoardGroupInfo[], writes: boolean, decides: boolean): SavedField[] => {
  // The row of actions is there only when some group has one: an edit for the teacher, the menu of the coordinator.
  const withActions = decides || (writes && groups.some((group) => group.editable && group.id));
  const most = Math.max(0, ...groups.map((group) => group.goals.length));
  return [
    { key: "students", kind: "students", number: 0, index: 0, label: IepPlanBoardText.COL_STUDENTS },
    { key: "status", kind: "status", number: 0, index: 0, label: IepPlanBoardText.COL_STATUS },
    ...Array.from({ length: most }, (_, index) => {
      // A goal keeps the number it has for the student in every week, so the row is told by it, and by its place only when none is known.
      const number = groups.find((group) => group.goals[index]?.number !== undefined)?.goals[index]?.number ?? index + 1;
      return [
        { key: `goal-${index}`, kind: "goal" as const, number, index, label: `${IepPlanBoardText.COL_GOAL} ${number}` },
        { key: `strategy-${index}`, kind: "strategy" as const, number, index, label: `${IepPlanBoardText.COL_STRATEGY} ${number}` },
      ];
    }).flat(),
    ...(withActions ? [{ key: "actions", kind: "actions" as const, number: 0, index: 0, label: IepPlanBoardText.COL_ACTIONS }] : []),
  ];
};

// The status that most needs attention among the students of a group: sent back first, then still a draft, then in review, then approved.
const STATUS_ATTENTION = [IepWeekPlanStatus.REVISION_REQUESTED, IepWeekPlanStatus.DRAFT, IepWeekPlanStatus.IN_REVIEW, IepWeekPlanStatus.APPROVED];

export const groupRows = (info: IepPlanBoardGroupInfo, rows: readonly IepPlanBoardRow[]) => rows.filter((row) => info.students.some((student) => student.id === row.student.id));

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
// The number the first goal of a group is called: the smallest next number among its students, or that of the first goal already saved when the
// group is being edited. Each student keeps their own number, so a group of students with different histories says so.
export function groupNumbering(group: BoardGroup, rows: readonly IepPlanBoardRow[], groups: readonly BoardGroup[], saved: IepPlanBoardGroupInfo | null): { start: number; differs: boolean } {
  const students = group.is_rest ? restRows(groups, rows) : rows.filter((row) => group.student_ids.includes(row.student.id));
  const starts = students.map((row) => row.next_goal_number);
  const first = saved?.goals[0]?.number;
  const start = first ?? (starts.length > 0 ? Math.min(...starts) : 1);
  return { start, differs: first === undefined && new Set(starts).size > 1 };
}

// The goals of earlier weeks that still go on this week, each told once with the week it began in and the students who follow it.
export type CarriedGoal = { key: string; number: number; goal_text: string; strategy_support: string; since: string; students: IepPlanBoardRow["student"][] };
export function carriedGoals(rows: readonly IepPlanBoardRow[], week: string | null): CarriedGoal[] {
  if (!week) return [];
  const found = new Map<string, CarriedGoal>();
  for (const row of rows) {
    for (const goal of row.week_goals) {
      if (goal.introduced_week >= week) continue;
      const key = `${goal.introduced_week}\n${goal.goal_text}\n${goal.strategy_support}`;
      const known = found.get(key);
      if (known) {
        known.students.push(row.student);
        known.number = Math.min(known.number, goal.number);
      } else found.set(key, { key, number: goal.number, goal_text: goal.goal_text, strategy_support: goal.strategy_support, since: goal.introduced_week, students: [row.student] });
    }
  }
  return [...found.values()].sort((a, b) => a.number - b.number || a.since.localeCompare(b.since));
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

// The students an edited group may hold: any whose plan of the week can be filled; a student may follow goals of several groups.
export const availableForEdit = (rows: readonly IepPlanBoardRow[]): IepPlanBoardRow[] => rows.filter((row) => row.fillable);

// Save Goals waits for a change, and for goals with their words and a group with students.
export const canSaveGroup = (group: BoardGroup | null, changed: boolean, working: boolean) =>
  group !== null && changed && !working && !groupHasErrors(group) && group.student_ids.length > 0;

export const groupRequestOf = (month: string, group: BoardGroup): IepPlanBoardGroupBody => ({
  month,
  student_ids: group.student_ids,
  goals: group.goals.map((goal) => ({ goal_points: cleanPoints(goal.form.goal_points), strategy_points: cleanPoints(goal.form.strategy_points) })),
});
