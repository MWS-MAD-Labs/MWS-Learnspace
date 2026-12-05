import { applyIepPlanBoard, bulkIepWeekPlans, decideIepWeekPlan, fetchIepPlanBoard } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepPlanBoardText } from "#lib/constants/copy.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { IepWeekDecision } from "#lib/constants/iep.ts";
import { emptyGoalForm } from "#lib/utils/iep.ts";
import { bulkSummary, canSendBack, emptyRevision, revisionItems, type RevisionForm } from "#lib/utils/iep-plan-board.ts";
import { applyBlockers, availableFor, boardProblems, canAddBoardGoal, canAddGroup, canApply, newGroup, reachedRows, requestOf, resultLines, restRows, withStudents, type BoardGroup } from "#lib/utils/iep-plan-board.ts";
import { todayIn } from "#lib/utils/school-date.ts";
import type { IepPlanBoardResult, IepPlanBoardRow } from "#lib/validation/iep.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// The plan of a month for all the students of the SE teacher: the students with the state of their plan, and the groups of goals that are written once and
// applied to many of them.
export class IepPlanBoardState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  month = $state(todayIn(SCHOOL_TIME_ZONE).slice(0, 7));
  week = $state<string | null>(null);
  weeks = $state<string[]>([]);
  rows = $state<IepPlanBoardRow[]>([]);
  acting = $state<string | null>(null);
  // The plan a coordinator is sending back, and what is to be revised in it.
  revising = $state<IepPlanBoardRow | null>(null);
  revision = $state<RevisionForm>({});
  groups = $state<BoardGroup[]>([newGroup("group-0", true, "goal-0")]);
  working = $state(false);
  refusal = $state<string | null>(null);
  result = $state<IepPlanBoardResult | null>(null);
  #next = 1;
  #request = 0;

  readonly canSendBack = $derived(canSendBack(this.revision, this.acting !== null));
  readonly canApply = $derived(canApply(this.groups, this.rows, this.working));
  readonly problems = $derived(boardProblems(this.groups, this.rows));
  // Why Apply Goals is off, so a click that does nothing is never a mystery.
  readonly blockers = $derived(applyBlockers(this.groups, this.rows));
  readonly reached = $derived(reachedRows(this.groups, this.rows));
  readonly outcome = $derived(this.result ? resultLines(this.result, this.rows) : null);

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchIepPlanBoard(this.month, this.week ?? undefined);
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.rows = result.data.items;
    this.week = result.data.week;
    this.weeks = result.data.weeks;
    this.status = LoadStatus.OK;
  }

  // A week of another month does not exist, so the month starts at the week the server picks.
  setMonth(month: string) {
    this.month = month;
    this.week = null;
    this.result = null;
    return this.load();
  }

  setWeek(week: string) {
    this.week = week;
    this.result = null;
    return this.load();
  }

  // The SE teacher sends the plans of all their students for the week; the coordinator approves all that wait. Both ask first.
  async bulk(action: "submit" | "approve") {
    if (!this.week || this.acting) return;
    const submit = action === "submit";
    const sure = await confirm.ask({
      title: submit ? IepPlanBoardText.SUBMIT_ALL_TITLE : IepPlanBoardText.APPROVE_ALL_TITLE,
      message: submit ? IepPlanBoardText.SUBMIT_ALL_MESSAGE : IepPlanBoardText.APPROVE_ALL_MESSAGE,
      confirmLabel: submit ? IepPlanBoardText.SUBMIT_ALL : IepPlanBoardText.APPROVE_ALL,
    });
    if (!sure) return;
    this.acting = action;
    this.refusal = null;
    const result = await bulkIepWeekPlans(action, this.week);
    this.acting = null;
    if (result.status !== LoadStatus.OK) {
      this.refusal = "message" in result ? result.message : IepPlanBoardText.SUBMIT_FAILED;
      toast.error(this.refusal);
      return;
    }
    const line = bulkSummary(result.data.done.length, submit ? IepPlanBoardText.SENT_COUNT : IepPlanBoardText.APPROVED_COUNT, result.data.skipped, this.rows);
    if (result.data.done.length === 0) toast.error(result.data.skipped.length > 0 ? line : IepPlanBoardText.NOTHING_DONE);
    else toast.success(line);
    await this.load();
  }

  // The coordinator approves the plan of the week.
  async approve(row: IepPlanBoardRow) {
    if (!this.week || this.acting) return;
    await this.#act(row, () => decideIepWeekPlan(row.plan_id, this.week!, IepWeekDecision.APPROVE, row.week_version), IepPlanBoardText.DECIDE_FAILED, IepPlanBoardText.APPROVED);
  }

  // Sending a plan back says what to revise, so it opens the form before anything is sent.
  openRevision(row: IepPlanBoardRow) {
    this.revising = row;
    this.revision = emptyRevision(row.week_goals);
    this.refusal = null;
  }

  closeRevision() {
    this.revising = null;
  }

  setRevision(goalId: string, patch: Partial<RevisionForm[string]>) {
    const held = this.revision[goalId];
    if (held) this.revision = { ...this.revision, [goalId]: { ...held, ...patch } };
  }

  async sendBack() {
    const row = this.revising;
    if (!row || !this.week || !this.canSendBack) return;
    await this.#act(row, () => decideIepWeekPlan(row.plan_id, this.week!, IepWeekDecision.REQUEST_REVISION, row.week_version, revisionItems(this.revision)), IepPlanBoardText.DECIDE_FAILED, IepPlanBoardText.REVISION_SENT);
    if (this.refusal === null) this.revising = null;
  }

  async #act(row: IepPlanBoardRow, run: () => Promise<{ status: LoadStatus } & ({ message: string } | object)>, failed: string, done: string) {
    this.acting = row.plan_id;
    this.refusal = null;
    const result = await run();
    this.acting = null;
    if (result.status !== LoadStatus.OK) {
      this.refusal = "message" in result ? String(result.message) : failed;
      toast.error(this.refusal);
      return;
    }
    toast.success(done);
    await this.load();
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
    const result = await applyIepPlanBoard(requestOf(this.month, this.week, this.groups));
    this.working = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = "message" in result ? result.message : IepPlanBoardText.NOT_APPLIED;
      toast.error(this.refusal);
      return;
    }
    this.result = result.data;
    toast.success(resultLines(result.data, this.rows).applied);
    this.groups = [newGroup("group-0", true, "goal-0")];
    this.#next = 1;
    await this.load();
  }
}
