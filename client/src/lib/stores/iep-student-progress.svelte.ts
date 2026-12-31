import { fetchStudentProgress } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepProgressText } from "#lib/constants/copy.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { defaultProgressSemester, goalsIn, progressMonthOptions, progressRows, progressSemesterOptions, progressTiles, type ProgressRange } from "#lib/utils/iep-progress.ts";
import { monthYearLabel } from "#lib/utils/school-date.ts";
import { pageOf } from "#lib/utils/table.ts";
import type { IepGoal, IepStudentProgress } from "#lib/validation/iep.ts";
import { schoolToday } from "./attendance-day.svelte.ts";

// The chart starts with this many goals, so it is not a tangle of lines.
export const CHART_GOALS = 6;

// The Progress of a student: the goals of one semester, or of one month of it, with the state of each and its scores.
export class IepStudentProgressState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<IepStudentProgress | null>(null);
  semesterId = $state<string | null>(null);
  month = $state<string | null>(null);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  // The goals drawn once the person has chosen some; null is the latest few.
  private chosen = $state<Set<string> | null>(null);

  // The goals as the plan holds them, for one reopened on the same page.
  private readonly planGoals: () => readonly Pick<IepGoal, "id" | "status">[];

  constructor(readonly studentId: string, planGoals: () => readonly Pick<IepGoal, "id" | "status">[] = () => []) {
    this.planGoals = planGoals;
  }

  readonly semester = $derived(this.data?.semesters.find((semester) => semester.id === this.semesterId) ?? null);
  private readonly range = $derived<ProgressRange | null>(this.semesterId ? { semesterId: this.semesterId, month: this.month } : null);
  private readonly goals = $derived(this.data && this.range ? goalsIn(this.data, this.range) : []);
  private readonly allRows = $derived.by(() => progressRows(this.goals, this.planGoals()));
  readonly rows = $derived(pageOf(this.allRows, this.page, Number(this.pageSize)));
  readonly tiles = $derived(this.data && this.range ? progressTiles(this.data, this.range, this.allRows) : []);
  readonly semesterOptions = $derived(progressSemesterOptions(this.data?.semesters ?? []));
  readonly monthOptions = $derived(this.data && this.semesterId ? progressMonthOptions(this.data, this.semesterId) : []);

  // "Semester 1", or "December 2026" when one month is chosen.
  readonly stretch = $derived(this.month ? monthYearLabel(`${this.month}-01`) : (this.semester?.name ?? ""));
  readonly title = $derived(`${this.month ? IepProgressText.PICKED_IN : IepProgressText.GOALS_OF} ${this.stretch}`);
  readonly emptyTitle = $derived(`${this.month ? IepProgressText.NO_PICKS_IN : IepProgressText.NO_GOALS_IN} ${this.stretch}`);

  // The goals with a score in the stretch: the only ones a chart can draw.
  readonly scored = $derived(this.goals.filter((goal) => goal.points.length > 0));
  readonly drawn = $derived(this.chosen ?? new Set(this.scored.slice(-CHART_GOALS).map((goal) => goal.chain_id)));
  readonly lines = $derived(this.scored.filter((goal) => this.drawn.has(goal.chain_id)));

  // The same colour for a goal whatever else is shown with it.
  colorOf = (chain: string) => Math.max(0, (this.data?.goals ?? []).findIndex((goal) => goal.chain_id === chain));

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchStudentProgress(this.studentId);
    this.data = result.status === LoadStatus.OK ? result.data : null;
    if (this.data && !this.semester) this.pickSemester(defaultProgressSemester(this.data, schoolToday())?.id ?? null);
    this.status = result.status;
  }

  pickSemester(id: string | null) {
    this.semesterId = id;
    this.pickMonth("");
  }

  // Another stretch has its own goals, so the pages and the lines start again.
  pickMonth(month: string) {
    this.month = month || null;
    this.page = 1;
    this.chosen = null;
  }

  setPage(page: number) {
    this.page = page;
  }

  setPageSize(size: PageSize) {
    this.pageSize = size;
    this.page = 1;
  }

  toggle(chain: string) {
    const next = new Set(this.drawn);
    if (!next.delete(chain)) next.add(chain);
    this.chosen = next;
  }

  drawAll() {
    this.chosen = new Set(this.scored.map((goal) => goal.chain_id));
  }

  drawLatest() {
    this.chosen = null;
  }
}
