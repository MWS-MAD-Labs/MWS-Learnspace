import { applyIepPlanBoard, bulkIepWeekPlans, decideIepWeekPlan, editIepPlanBoardGroup, fetchIepPlanBoard } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepPlanBoardText } from "#lib/constants/copy.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { IepBoardMode, IepWeekDecision } from "#lib/constants/iep.ts";
import { emptyGoalForm } from "#lib/utils/iep.ts";
import { groupDecidable, groupRevisionOf, itemsForRow, bulkSummary, canSendBack, boardFromSaved, changedGroups, newGroups, saveBlockers, groupRequestOf, emptyRevision, revisionItems, type GroupRevision, type RevisionForm } from "#lib/utils/iep-plan-board.ts";
import { availableFor, noNewGoals, canAddBoardGoal, canAddGroup, canRemoveGroup, newGroup, filledGroups, reachedRows, requestOf, resultLines, restRows, withStudents, type BoardGroup } from "#lib/utils/iep-plan-board.ts";
import { todayIn } from "#lib/utils/school-date.ts";
import type { IepPlanBoardGroupInfo, IepPlanBoardResult, IepPlanBoardRow, IepWeekProgress } from "#lib/validation/iep.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// The plan of a month for all the students of the SE teacher: the students with the state of their plan, and the groups of goals that are written once and
// applied to many of them.
export class IepPlanBoardState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  month = $state(todayIn(SCHOOL_TIME_ZONE).slice(0, 7));
  week = $state<string | null>(null);
  weeks = $state<string[]>([]);
  progress = $state<IepWeekProgress[]>([]);
  rows = $state<IepPlanBoardRow[]>([]);
  acting = $state<string | null>(null);
  // The plan a coordinator is sending back, and what is to be revised in it.
  revising = $state<GroupRevision | null>(null);
  revision = $state<RevisionForm>({});
  groups = $state<BoardGroup[]>([newGroup("group-0", true, "goal-0")]);
  // The goals already written for the week, by group; they are in the form to change, as they were read.
  saved = $state<IepPlanBoardGroupInfo[]>([]);
  #initial = $state<Record<string, string>>({});
  // Which new goals are shown: for everyone, or for named groups. What is written in the other one is kept.
  mode = $state<IepBoardMode>(IepBoardMode.EVERYONE);
  working = $state(false);
  refusal = $state<string | null>(null);
  result = $state<IepPlanBoardResult | null>(null);
  #next = 1;
  #request = 0;

  readonly canSendBack = $derived(canSendBack(this.revision, this.acting !== null));
  readonly changed = $derived(changedGroups(this.groups, this.#initial, this.month));
  readonly fresh = $derived(filledGroups(newGroups(this.groups)));
  // Why Save Goals is off, so a click that does nothing is never a mystery.
  readonly blockers = $derived(saveBlockers(this.groups, this.changed, this.rows));
  readonly canApply = $derived(!this.working && this.blockers.length === 0);
  readonly reached = $derived(reachedRows(this.fresh, this.rows));
  readonly outcome = $derived(this.result ? resultLines(this.result, this.rows) : null);

  // The month and the week an address asks for, before the first load.
  start(month: string | null, week: string | null) {
    if (month) this.month = month;
    this.week = week;
  }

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
    this.progress = result.data.week_progress;
    this.saved = result.data.groups;
    this.#fill();
    this.status = LoadStatus.OK;
  }

  // The form is the goals written for the week, ready to change, and a group of everyone to write in when there is none.
  #fill() {
    this.groups = boardFromSaved(this.saved);
    this.#initial = Object.fromEntries(this.groups.filter((group) => group.id).map((group) => [group.id!, JSON.stringify(groupRequestOf(this.month, group))]));
    this.#next = 1;
    this.mode = IepBoardMode.EVERYONE;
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
    // Nothing new is written for the week, only the goals carried in: the teacher is told before they go.
    const nothingNew = submit && noNewGoals(this.saved, this.rows);
    const sure = await confirm.ask({
      title: nothingNew ? IepPlanBoardText.SUBMIT_NO_NEW_TITLE : submit ? IepPlanBoardText.SUBMIT_ALL_TITLE : IepPlanBoardText.APPROVE_ALL_TITLE,
      message: nothingNew ? IepPlanBoardText.SUBMIT_NO_NEW_MESSAGE : submit ? IepPlanBoardText.SUBMIT_ALL_MESSAGE : IepPlanBoardText.APPROVE_ALL_MESSAGE,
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

  // The coordinator approves the plans of the week of the students of a group that wait for it, one by one; asks first when there are several.
  async approveGroup(info: IepPlanBoardGroupInfo, permissions: readonly string[]) {
    const targets = groupDecidable(info, this.rows, permissions);
    if (!this.week || this.acting || targets.length === 0) return;
    if (targets.length > 1) {
      const sure = await confirm.ask({ title: IepPlanBoardText.APPROVE_GROUP_TITLE, message: `${IepPlanBoardText.APPROVE_GROUP_MESSAGE} (${targets.length})`, confirmLabel: IepPlanBoardText.APPROVE });
      if (!sure) return;
    }
    this.acting = "group";
    this.refusal = null;
    const passed: string[] = [];
    for (const row of targets) {
      const result = await decideIepWeekPlan(row.plan_id, this.week, IepWeekDecision.APPROVE, row.week_version);
      if (result.status !== LoadStatus.OK) passed.push(row.student.full_name);
    }
    this.acting = null;
    this.#report(targets.length - passed.length, IepPlanBoardText.APPROVED_COUNT, passed);
    await this.load();
  }

  // Sending a group back says what to revise, so it opens the form before anything is sent.
  openRevision(title: string, info: IepPlanBoardGroupInfo, permissions: readonly string[]) {
    const rows = groupDecidable(info, this.rows, permissions);
    if (rows.length === 0) return;
    this.revising = groupRevisionOf(title, info, rows);
    this.revision = emptyRevision(this.revising.goals);
    this.refusal = null;
  }

  closeRevision() {
    this.revising = null;
  }

  setRevision(goalId: string, patch: Partial<RevisionForm[string]>) {
    const held = this.revision[goalId];
    if (held) this.revision = { ...this.revision, [goalId]: { ...held, ...patch } };
  }

  // The same notes go to the plan of each student of the group that has those goals; the ones passed over are said.
  async sendBack() {
    const group = this.revising;
    if (!group || !this.week || !this.canSendBack) return;
    const items = revisionItems(this.revision);
    this.acting = "group";
    this.refusal = null;
    let done = 0;
    const passed: string[] = [];
    for (const row of group.rows) {
      const mine = itemsForRow(items, group, row);
      const result = mine.length === 0 ? null : await decideIepWeekPlan(row.plan_id, this.week, IepWeekDecision.REQUEST_REVISION, row.week_version, mine);
      if (result?.status === LoadStatus.OK) done += 1;
      else passed.push(row.student.full_name);
    }
    this.acting = null;
    this.revising = null;
    this.#report(done, IepPlanBoardText.REVISION_SENT_COUNT, passed);
    await this.load();
  }

  // One toast for what was done and, when some were passed over, who.
  #report(done: number, label: string, passed: readonly string[]) {
    const line = `${label} ${done}`;
    if (done === 0) toast.error(passed.length > 0 ? `${line}. ${IepPlanBoardText.PASSED_OVER} ${passed.join(", ")}` : IepPlanBoardText.NOTHING_DONE);
    else toast.success(passed.length > 0 ? `${line}. ${IepPlanBoardText.PASSED_OVER} ${passed.join(", ")}` : line);
  }

  available(key: string) {
    return availableFor(this.groups, key, this.rows);
  }

  restCount(key: string = "") {
    const held = this.groups.find((group) => group.key === key);
    return held?.id ? held.student_ids.length : restRows(this.groups, this.rows).length;
  }

  setMode(mode: IepBoardMode) {
    this.mode = mode;
    // The first time the groups are shown there is one to write in.
    if (mode === IepBoardMode.GROUPS && !this.groups.some((group) => !group.is_rest)) this.addGroup();
  }

  readonly canRemoveGroup = $derived(canRemoveGroup(this.groups));
  readonly hasEntries = $derived(this.changed.length > 0 || this.fresh.length > 0);

  // Takes the form back to the goals written for the week, after asking.
  async reset() {
    if (!this.hasEntries) return;
    const sure = await confirm.ask({ title: IepPlanBoardText.RESET_TITLE, message: IepPlanBoardText.RESET_MESSAGE, confirmLabel: IepPlanBoardText.RESET });
    if (!sure) return;
    this.#fill();
    this.refusal = null;
  }

  addGroup() {
    if (!canAddGroup(this.groups)) return;
    this.groups = [...this.groups, newGroup(`group-${this.#next++}`, false, `goal-${this.#next++}`)];
  }

  removeGroup(key: string) {
    if (!canRemoveGroup(this.groups)) return;
    this.groups = this.groups.filter((group) => group.key !== key || group.is_rest);
  }

  #change(key: string, change: (group: BoardGroup) => BoardGroup) {
    this.groups = this.groups.map((group) => (group.key === key ? change(group) : group));
  }

  setStudents(key: string, ids: readonly string[]) {
    this.groups = withStudents(this.groups, key, ids);
  }

  addGoal(key: string) {
    this.#change(key, (group) => (canAddBoardGoal(group) ? { ...group, goals: [...group.goals, { key: `goal-${this.#next++}`, form: emptyGoalForm() }] } : group));
  }

  removeGoal(key: string, goalKey: string) {
    this.#change(key, (group) => (group.goals.length > 1 ? { ...group, goals: group.goals.filter((goal) => goal.key !== goalKey) } : group));
  }

  setPoints(key: string, goalKey: string, field: "goal_points" | "strategy_points", points: string[]) {
    this.#change(key, (group) => ({ ...group, goals: group.goals.map((goal) => (goal.key === goalKey ? { ...goal, form: { ...goal.form, [field]: points } } : goal)) }));
  }

  // Asks once, since many plans change at once; the groups written are changed together and the new ones applied, then the week is read again.
  async apply() {
    if (!this.canApply) return;
    const students = new Set([...this.changed.flatMap((group) => group.student_ids), ...this.reached.map((row) => row.student.id)]);
    const sure = await confirm.ask({ title: IepPlanBoardText.APPLY_TITLE, message: `${IepPlanBoardText.APPLY_MESSAGE} (${students.size})`, confirmLabel: IepPlanBoardText.APPLY_CONFIRM });
    if (!sure) return;
    this.working = true;
    this.refusal = null;
    let done = false;
    for (const group of this.changed) {
      const result = await editIepPlanBoardGroup(group.id!, groupRequestOf(this.month, group));
      if (result.status !== LoadStatus.OK) return this.#refuse("message" in result ? result.message : IepPlanBoardText.GROUP_NOT_SAVED, done);
      done = true;
    }
    if (this.fresh.length > 0) {
      const result = await applyIepPlanBoard(requestOf(this.month, this.week, this.fresh));
      if (result.status !== LoadStatus.OK) return this.#refuse("message" in result ? result.message : IepPlanBoardText.NOT_APPLIED, done);
      this.result = result.data;
      toast.success(resultLines(result.data, this.rows).applied);
    } else toast.success(IepPlanBoardText.GROUP_SAVED);
    this.working = false;
    await this.load();
  }

  // A refusal is shown; what was already saved before it is read again so the form does not lie.
  async #refuse(message: string, saved: boolean) {
    this.working = false;
    this.refusal = message;
    toast.error(message);
    if (saved) await this.load();
  }
}
