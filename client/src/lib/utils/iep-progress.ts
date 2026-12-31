import { IepGoalListText, IepProgressText } from "#lib/constants/copy.ts";
import { IepGoalStatus, IepProgressStatus } from "#lib/constants/iep.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import { monthYearLabel } from "#lib/utils/school-date.ts";
import type { SelectOption } from "#lib/utils/select.ts";
import type { IepGoal, IepProgress, IepStudentProgress } from "#lib/validation/iep.ts";

type Goal = IepProgress["goals"][number];

export type GoalScoreRow = { id: string; number: number; text: string; achieved: boolean; score: number | null };

// A row for each goal: its number and first line, and its latest score, or none when the week was not written.
export const goalScoreRows = (goals: readonly Goal[]): GoalScoreRow[] =>
  goals.map((goal) => ({ id: goal.goal_id, number: goal.number, text: goal.goal_text, achieved: goal.status === "ACHIEVED", score: goal.points.at(-1)?.score ?? null }));

// "3 of 12", or a dash when the semester is not known.
export const weeksTile = (submitted: number | null, expected: number | null) =>
  submitted === null || expected === null ? IepProgressText.UNKNOWN : `${submitted} ${IepProgressText.OF} ${expected}`;

// The tiles of the overview. Only a reviewer sees what waits for their review.
export const overviewTiles = (summary: IepProgress["summary"], reviewer: boolean) => [
  { label: IepProgressText.ACTIVE_GOALS, value: String(summary.active_goals) },
  { label: IepProgressText.ACHIEVED_GOALS, value: String(summary.achieved_goals) },
  { label: IepProgressText.WEEKS_SUBMITTED, value: weeksTile(summary.weeks_submitted, summary.weeks_expected) },
  ...(reviewer ? [{ label: IepProgressText.AWAITING_REVIEW, value: String(summary.reports_awaiting_review) }] : []),
];

// ---- The progress of a student, by semester and month

type YearGoal = IepStudentProgress["goals"][number];
export type ProgressSemester = IepStudentProgress["semesters"][number];

// A semester, or one month of it.
export type ProgressRange = { semesterId: string; month: string | null };

export type ProgressRow = {
  id: string;
  goalId: string;
  number: number;
  shortNumber: string | null;
  text: string;
  status: IepProgressStatus;
  weeksPicked: number;
  lastScore: number | null;
};

const weeksIn = (data: IepStudentProgress, range: ProgressRange) => data.weeks.filter((week) => week.semester_id === range.semesterId && (range.month === null || week.month === range.month));

// The goals of a stretch with only what happened in it. A semester has every goal of its Plan IEP; a month has only those picked in it. A goal
// written without a Plan IEP belongs to the semesters it was picked in, or to any until it is.
export function goalsIn(data: IepStudentProgress, range: ProgressRange): YearGoal[] {
  const inside = new Set(weeksIn(data, range).map((week) => week.week_starting));
  return data.goals
    .filter((goal) => goal.weeks.some((week) => inside.has(week)) || (range.month === null && (goal.semester_id === null ? goal.weeks.length === 0 : goal.semester_id === range.semesterId)))
    .map((goal) => ({ ...goal, weeks: goal.weeks.filter((week) => inside.has(week)), points: goal.points.filter((point) => inside.has(point.week_starting)) }));
}

const statusOf = (goal: YearGoal): IepProgressStatus =>
  goal.status === IepGoalStatus.ACHIEVED ? IepProgressStatus.ACHIEVED : goal.weeks.length > 0 ? IepProgressStatus.IN_PROGRESS : IepProgressStatus.NOT_PICKED;

export const PROGRESS_STATUS: Record<IepProgressStatus, { label: IepProgressText; tone: BadgeTone }> = {
  [IepProgressStatus.NOT_PICKED]: { label: IepProgressText.NOT_PICKED, tone: BadgeTone.NEUTRAL },
  [IepProgressStatus.IN_PROGRESS]: { label: IepProgressText.IN_PROGRESS, tone: BadgeTone.INFO },
  [IepProgressStatus.ACHIEVED]: { label: IepProgressText.ACHIEVED, tone: BadgeTone.SUCCESS },
};

// In the order of the Plan IEP (1.1, 1.2, 2.1), and then the goals written without one.
const byNumber = (a: YearGoal, b: YearGoal) =>
  a.short_number !== null && b.short_number !== null ? a.short_number.localeCompare(b.short_number, "en", { numeric: true }) : Number(a.short_number === null) - Number(b.short_number === null) || a.number - b.number;

// `now` has the goals as the plan holds them, so one reopened a moment ago is not still told as achieved.
export const progressRows = (goals: readonly YearGoal[], now: readonly Pick<IepGoal, "id" | "status">[] = []): ProgressRow[] =>
  [...goals].sort(byNumber).map((goal) => ({
    id: goal.chain_id,
    goalId: goal.goal_id,
    number: goal.number,
    shortNumber: goal.short_number,
    text: goal.goal_text,
    status: statusOf({ ...goal, status: now.find((item) => item.id === goal.goal_id)?.status ?? goal.status }),
    weeksPicked: goal.weeks.length,
    lastScore: goal.points.at(-1)?.score ?? null,
  }));

// The semester opened first: the one that holds today when it has goals, else the last that has some, else the one of today or the last.
export function defaultProgressSemester(data: IepStudentProgress, today: string): ProgressSemester | null {
  const current = data.semesters.find((semester) => semester.start_date <= today && today <= semester.end_date);
  const hasGoals = (semester: ProgressSemester) => data.goals.some((goal) => goal.semester_id === semester.id) || weeksIn(data, { semesterId: semester.id, month: null }).some((week) => data.goals.some((goal) => goal.weeks.includes(week.week_starting)));
  if (current && hasGoals(current)) return current;
  return data.semesters.findLast(hasGoals) ?? current ?? data.semesters.at(-1) ?? null;
}

export const progressSemesterOptions = (semesters: readonly ProgressSemester[]): SelectOption[] =>
  semesters.map((semester) => ({ value: semester.id, label: semester.name, detail: `${semester.start_date} ${IepProgressText.TO} ${semester.end_date}` }));

// The months of the semester that have begun.
export const progressMonthOptions = (data: IepStudentProgress, semesterId: string): SelectOption[] => [
  { value: "", label: IepProgressText.ALL_MONTHS },
  ...[...new Set(weeksIn(data, { semesterId, month: null }).map((week) => week.month))].sort().map((month) => ({ value: month, label: monthYearLabel(`${month}-01`) })),
];

// Weeks sent of the weeks asked for, and how many goals stand where. A month has no goal that is not picked.
export function progressTiles(data: IepStudentProgress, range: ProgressRange, rows: readonly ProgressRow[]) {
  const asked = weeksIn(data, range).filter((week) => week.asked);
  const count = (status: IepProgressStatus) => String(rows.filter((row) => row.status === status).length);
  return [
    { label: IepProgressText.WEEKS_SUBMITTED, value: asked.length === 0 ? IepProgressText.UNKNOWN : weeksTile(asked.filter((week) => week.submitted).length, asked.length) },
    { label: IepProgressText.ACHIEVED, value: count(IepProgressStatus.ACHIEVED) },
    { label: IepProgressText.IN_PROGRESS, value: count(IepProgressStatus.IN_PROGRESS) },
    ...(range.month === null ? [{ label: IepProgressText.NOT_PICKED, value: count(IepProgressStatus.NOT_PICKED) }] : []),
  ];
}

// The weeks any of the goals was written in, oldest first: the columns of the chart.
export const weeksOfGoals = (goals: readonly Pick<YearGoal, "points">[]): string[] => [...new Set(goals.flatMap((goal) => goal.points.map((point) => point.week_starting)))].sort();

export const PROGRESS_COLUMNS: TableColumn[] = [
  { key: "number", label: IepGoalListText.COLUMN_NUMBER },
  { key: "goal", label: IepProgressText.COLUMN_GOAL },
  { key: "status", label: IepGoalListText.COLUMN_STATUS },
  { key: "weeks", label: IepProgressText.COLUMN_WEEKS },
  { key: "score", label: IepProgressText.COLUMN_SCORE },
];

// The column of the actions is there only when a goal shown has one.
export const progressColumns = (hasActions: boolean): TableColumn[] => (hasActions ? [...PROGRESS_COLUMNS, { key: "actions", label: "" }] : PROGRESS_COLUMNS);

// The colours the goals of the chart take in turn, from the tokens of the brand.
export const GOAL_COLORS = ["var(--color-primary)", "var(--color-info)", "var(--color-success)", "var(--color-warning)", "var(--color-danger)", "var(--color-text)", "var(--color-text-muted)"];
