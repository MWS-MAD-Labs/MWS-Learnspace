import { applyIepPlanBoard, bulkIepWeekPlans, decideIepWeekPlan, editIepPlanBoardGroup, fetchIepPlanBoard } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepPlanBoardText } from "#lib/constants/copy.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { IepBoardMode, IepWeekDecision } from "#lib/constants/iep.ts";
import { emptyGoalForm } from "#lib/utils/iep.ts";
import { groupDecidable, groupRevisionOf, itemsForRow, hasEntries, availableForEdit, bulkSummary, canSaveGroup, canSendBack, EDIT_GROUP_KEY, groupFormOf, groupRequestOf, emptyRevision, revisionItems, type GroupRevision, type RevisionForm } from "#lib/utils/iep-plan-board.ts";
import { applyBlockers, availableFor, boardProblems, canAddBoardGoal, canAddGroup, canApply, canRemoveGroup, newGroup, reachedRows, requestOf, resultLines, restRows, withStudents, type BoardGroup } from "#lib/utils/iep-plan-board.ts";
import { todayIn } from "#lib/utils/school-date.ts";
import type { IepPlanBoardGroupInfo, IepPlanBoardResult, IepPlanBoardRow } from "#lib/validation/iep.ts";
import { Baseline } from "./baseline.svelte.ts";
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
  revising = $state<GroupRevision | null>(null);
  revision = $state<RevisionForm>({});
  groups = $state<BoardGroup[]>([newGroup("group-0", true, "goal-0")]);
  // The goals already written for the week, by group, and the one being edited.
  saved = $state<IepPlanBoardGroupInfo[]>([]);
  editing = $state<{ id: string; group: BoardGroup } | null>(null);
  // The form of new goals is opened by its button once the week has goals written; with none written it is always open.
  writing = $state(false);
  #baseline = new Baseline<BoardGroup | undefined>(() => this.editing?.group);
  // Which new goals are shown: for everyone, or for named groups. What is written in the other one is kept.
  mode = $state<IepBoardMode>(IepBoardMode.EVERYONE);
  working = $state(false);
  refusal = $state<string | null>(null);
  result = $state<IepPlanBoardResult | null>(null);
  #next = 1;
  #request = 0;

  readonly canSendBack = $derived(canSendBack(this.revision, this.acting !== null));
  readonly canSaveEdit = $derived(canSaveGroup(this.editing?.group ?? null, this.#baseline.dirty, this.working));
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
    this.saved = result.data.groups;
    this.editing = null;
    this.status = LoadStatus.OK;
  }

  // A week of another month does not exist, so the month starts at the week the server picks.
  setMonth(month: string) {
    this.month = month;
    this.week = null;
    this.result = null;
    this.writing = false;
    return this.load();
  }

  setWeek(week: string) {
    this.week = week;
    this.result = null;
    this.writing = false;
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
    return key === EDIT_GROUP_KEY ? availableForEdit(this.rows) : availableFor(this.groups, key, this.rows);
  }

  restCount(key: string = "") {
    return key === EDIT_GROUP_KEY ? (this.editing?.group.student_ids.length ?? 0) : restRows(this.groups, this.rows).length;
  }

  setMode(mode: IepBoardMode) {
    this.mode = mode;
    // The first time the groups are shown there is one to write in.
    if (mode === IepBoardMode.GROUPS && !this.groups.some((group) => !group.is_rest)) this.addGroup();
  }

  readonly canRemoveGroup = $derived(canRemoveGroup(this.groups));
  readonly hasEntries = $derived(hasEntries(this.groups));

  // Clears everything written for new goals, after asking; goals already written for the week stay.
  async reset() {
    if (!this.hasEntries) return;
    const sure = await confirm.ask({ title: IepPlanBoardText.RESET_TITLE, message: IepPlanBoardText.RESET_MESSAGE, confirmLabel: IepPlanBoardText.RESET });
    if (!sure) return;
    this.groups = [newGroup("group-0", true, "goal-0")];
    this.#next = 1;
    this.mode = IepBoardMode.EVERYONE;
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

  // A change to one group, whether it is a group still to be written or the one being edited.
  #change(key: string, change: (group: BoardGroup) => BoardGroup) {
    if (key === EDIT_GROUP_KEY) {
      if (this.editing) this.editing = { ...this.editing, group: change(this.editing.group) };
      return;
    }
    this.groups = this.groups.map((group) => (group.key === key ? change(group) : group));
  }

  setStudents(key: string, ids: readonly string[]) {
    if (key === EDIT_GROUP_KEY) this.#change(key, (group) => ({ ...group, student_ids: [...ids] }));
    else this.groups = withStudents(this.groups, key, ids);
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

  openEdit(info: IepPlanBoardGroupInfo) {
    if (!info.id || !info.editable) return;
    this.editing = { id: info.id, group: groupFormOf(info) };
    this.#baseline.reset();
    this.refusal = null;
  }

  cancelEdit() {
    this.editing = null;
  }

  // Asks first, since the goals of many students change at once; then the board of the week is read again.
  async saveEdit() {
    const editing = this.editing;
    if (!editing || !this.canSaveEdit) return;
    const sure = await confirm.ask({ title: IepPlanBoardText.SAVE_GROUP, message: `${IepPlanBoardText.SAVE_GROUP_MESSAGE} (${editing.group.student_ids.length})`, confirmLabel: IepPlanBoardText.SAVE_GROUP });
    if (!sure) return;
    this.working = true;
    const result = await editIepPlanBoardGroup(editing.id, groupRequestOf(this.month, editing.group));
    this.working = false;
    if (result.status !== LoadStatus.OK) {
      toast.error("message" in result ? result.message : IepPlanBoardText.GROUP_NOT_SAVED);
      return;
    }
    toast.success(IepPlanBoardText.GROUP_SAVED);
    await this.load();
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
    this.mode = IepBoardMode.EVERYONE;
    this.writing = false;
    await this.load();
  }
}
