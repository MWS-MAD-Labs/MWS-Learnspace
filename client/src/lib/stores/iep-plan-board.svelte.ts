import { applyIepPlanBoard, fetchIepPlanBoard } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepPlanBoardText } from "#lib/constants/copy.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { emptyGoalForm } from "#lib/utils/iep.ts";
import { availableFor, boardProblems, canAddBoardGoal, canAddGroup, canApply, newGroup, reachedRows, requestOf, resultLines, restRows, withStudents, type BoardGroup } from "#lib/utils/iep-plan-board.ts";
import { todayIn } from "#lib/utils/school-date.ts";
import type { IepPlanBoardResult, IepPlanBoardRow } from "#lib/validation/iep.ts";
import { confirm } from "./confirm.svelte.ts";

// The plan of a month for all the students of the SE teacher: the students with the state of their plan, and the groups of goals that are written once and
// applied to many of them.
export class IepPlanBoardState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  month = $state(todayIn(SCHOOL_TIME_ZONE).slice(0, 7));
  rows = $state<IepPlanBoardRow[]>([]);
  groups = $state<BoardGroup[]>([newGroup("group-0", true, "goal-0")]);
  working = $state(false);
  refusal = $state<string | null>(null);
  result = $state<IepPlanBoardResult | null>(null);
  #next = 1;
  #request = 0;

  readonly canApply = $derived(canApply(this.groups, this.rows, this.working));
  readonly problems = $derived(boardProblems(this.groups, this.rows));
  readonly reached = $derived(reachedRows(this.groups, this.rows));
  readonly outcome = $derived(this.result ? resultLines(this.result, this.rows) : null);

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchIepPlanBoard(this.month);
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.rows = result.data.items;
    this.status = LoadStatus.OK;
  }

  setMonth(month: string) {
    this.month = month;
    this.result = null;
    return this.load();
  }

  available(key: string) {
    return availableFor(this.groups, key, this.rows);
  }

  restCount() {
    return restRows(this.groups, this.rows).length;
  }

  addGroup() {
    if (!canAddGroup(this.groups)) return;
    this.groups = [...this.groups, newGroup(`group-${this.#next++}`, false, `goal-${this.#next++}`)];
  }

  removeGroup(key: string) {
    this.groups = this.groups.filter((group) => group.key !== key || group.is_rest);
  }

  setStudents(key: string, ids: readonly string[]) {
    this.groups = withStudents(this.groups, key, ids);
  }

  addGoal(key: string) {
    this.groups = this.groups.map((group) => (group.key === key && canAddBoardGoal(group) ? { ...group, goals: [...group.goals, { key: `goal-${this.#next++}`, form: emptyGoalForm() }] } : group));
  }

  removeGoal(key: string, goalKey: string) {
    this.groups = this.groups.map((group) => (group.key === key && group.goals.length > 1 ? { ...group, goals: group.goals.filter((goal) => goal.key !== goalKey) } : group));
  }

  setPoints(key: string, goalKey: string, field: "goal_points" | "strategy_points", points: string[]) {
    this.groups = this.groups.map((group) => (group.key === key ? { ...group, goals: group.goals.map((goal) => (goal.key === goalKey ? { ...goal, form: { ...goal.form, [field]: points } } : goal)) } : group));
  }

  // Asks before the plans are written, since many plans change at once; then applies and reads the month again.
  async apply() {
    if (!this.canApply) return;
    const sure = await confirm.ask({ title: IepPlanBoardText.APPLY_TITLE, message: `${IepPlanBoardText.APPLY_MESSAGE} (${this.reached.length})`, confirmLabel: IepPlanBoardText.APPLY_CONFIRM });
    if (!sure) return;
    this.working = true;
    this.refusal = null;
    const result = await applyIepPlanBoard(requestOf(this.month, this.groups));
    this.working = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = "message" in result ? result.message : IepPlanBoardText.NOT_APPLIED;
      return;
    }
    this.result = result.data;
    this.groups = [newGroup("group-0", true, "goal-0")];
    this.#next = 1;
    await this.load();
  }
}
