import { fetchEvidenceWeeks } from "#lib/api/iep-evidence-api.ts";
import { fetchStudentReports } from "#lib/api/iep-report-api.ts";
import { addIepGoal, addIepNote, deleteIepGoal, resolveIepNote, withdrawIepNote, fetchIepDesign, fetchIepPlan, fetchIepPlans, fetchIepProgress, fetchIepWeeks, reopenIepGoal, reviseIepGoal, setIepReadiness } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepFormText, IepGoalListText, IepNoteText, IepText, ToastMessage } from "#lib/constants/copy.ts";
import { ALL_GOAL_STATUSES, IepEvidenceState, IepReadiness, IepPlanStatus } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { DEFAULT_PAGE_SIZE, PageSize } from "#lib/constants/ui.ts";
import { setWeekCalendar } from "#lib/utils/iep-evidence.ts";
import { emptyGoalForm, goalFormAddress, goalFormErrors, goalFormOfShortGoal, goalFormOf, hasGoalFormErrors, toGoalBody, visibleGoals, type GoalFilter, type GoalForm } from "#lib/utils/iep.ts";
import { pageOf } from "#lib/utils/table.ts";
import type { ChangeResult } from "#lib/api/change-result.ts";
import type { EvidenceWeeks } from "#lib/validation/iep-evidence.ts";
import type { IepReportItem } from "#lib/validation/iep-report.ts";
import type { IepCalendarWeek, IepDesign, IepGoal, IepNote, IepPlanItem, IepProgress } from "#lib/validation/iep.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";
import { Baseline } from "./baseline.svelte.ts";

// How many of the latest reports the overview lists.
const RECENT_REPORTS = 20;

// State of /iep/students/[id]: the plan with its goals, the goal form (new goal or new version), the reopen dialog
// and the version history.
export class IepDesignState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  design = $state<IepDesign | null>(null);
  // The plan being looked at; null until the plan of today is read. The plans of the student, newest period first.
  planId = $state<string | null>(null);
  plans = $state<IepPlanItem[]>([]);
  // The weeks of the school year the plans follow, to name them and to pick one; empty until read.
  calendar = $state<IepCalendarWeek[]>([]);
  // Weeks of evidence that were submitted; null while unknown, which locks and hints nothing.
  submittedWeeks = $state<number | null>(null);
  readonly noEvidenceYet = $derived(this.submittedWeeks === 0);
  // Reports made for the student, approved or not; null while unknown.
  reportCount = $state<number | null>(null);
  // The weeks of evidence that exist, and the latest reports of any type, for the cards of the overview.
  weeks = $state<EvidenceWeeks["items"]>([]);
  recentReports = $state<IepReportItem[]>([]);
  // The scores of each goal by week and the counts of the overview; null until asked for or when it cannot be.
  progress = $state<IepProgress | null>(null);
  // True once the weeks and the reports were asked for, so the cards never show a guess.
  progressKnown = $state(false);
  form = $state<GoalForm | null>(null);
  // The goal a new version is written for; null while adding a goal.
  revising = $state<IepGoal | null>(null);
  // True once Save was pressed, so every error shows; before that only the fields that were written in.
  touched = $state(false);
  touchedFields = $state<string[]>([]);
  // The goals shown: by status, a page at a time.
  goalFilter = $state<GoalFilter>(ALL_GOAL_STATUSES);
  goalPage = $state(1);
  goalPageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  // True once the person changed the end of a new goal, so moving the start no longer moves the end.
  saving = $state(false);
  refusal = $state<string | null>(null);
  // The note being written: for a goal, or for the plan as a whole when goalId is null.
  noting = $state<{ goalId: string | null } | null>(null);
  noteText = $state("");
  noteTouched = $state(false);
  reopening = $state<IepGoal | null>(null);
  reason = $state("");
  reasonTouched = $state(false);
  history = $state<IepGoal | null>(null);
  // The plan can change on another tab, such as a goal achieved by submitting a week; the Plan tab then reads it again.
  #stale = false;
  // True while another week is being read, so the page says so instead of showing nothing or the week it left.
  switching = $state(false);
  // The newest read of a plan: an answer that is not for it came too late and is let go of.
  #request = 0;
  // The latest reports belong to the student, not to a week, so they are read once and kept while the weeks change.
  #reportsRead = false;
  // The newest read of the plan that came from another tab being opened: it never lets go of the read of a week.
  #refresh = 0;
  // A page with something not saved sets this, and the week is not left until it says so.
  leaveGuard: (() => Promise<boolean>) | null = null;

  readonly goalRows = $derived(pageOf(visibleGoals(this.design?.goals ?? [], this.goalFilter), this.goalPage, Number(this.goalPageSize)));
  readonly errors = $derived(this.form ? goalFormErrors(this.form) : {});
  readonly visibleErrors = $derived(this.touched ? this.errors : Object.fromEntries(Object.entries(this.errors).filter(([field]) => this.touchedFields.includes(field))));
  // A new version of a goal that changes nothing is not a new version.
  readonly #baseline = new Baseline(() => this.form);
  readonly canSave = $derived(this.form !== null && !hasGoalFormErrors(this.errors) && !this.saving && (this.revising === null || this.#baseline.dirty));
  readonly reasonError = $derived(this.reasonTouched && this.reason.trim() === "" ? IepFormText.REASON_REQUIRED : undefined);
  readonly canReopen = $derived(this.reason.trim() !== "" && !this.saving);
  readonly maxReason = LIMITS.IEP_REASON_MAX;
  readonly maxNote = LIMITS.IEP_NOTE_MAX;
  readonly noteError = $derived(this.noteTouched && this.noteText.trim() === "" ? IepNoteText.REQUIRED : undefined);
  readonly canSaveNote = $derived(this.noting !== null && this.noteText.trim() !== "" && !this.saving);

  constructor(
    readonly studentId: string,
    readonly today: () => string,
    // The week asked for in the address (the first day of its plan); null looks at the week of today.
    private initialWeek: string | null = null,
  ) {}

  // `quiet` keeps what is on the page while another week is read, so the strip of weeks does not blink away.
  async load(quiet = false) {
    const request = ++this.#request;
    if (!quiet || this.status !== LoadStatus.OK) this.status = LoadStatus.LOADING;
    // The plans of the student are read once: for the week the address names, and for the strip of weeks.
    const named = this.initialWeek !== null ? await this.#pickInitialWeek() : null;
    if (request !== this.#request) return;
    // Asked together with the design; a design that cannot be read does not wait for it.
    const plansRead = named ?? fetchIepPlans(this.studentId);
    const result = await this.#fetchDesign();
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.design = result.data;
    this.planId = result.data.plan?.id ?? null;
    const plans = await plansRead;
    if (request !== this.#request) return;
    this.plans = plans.status === LoadStatus.OK ? plans.data : [];
    this.status = LoadStatus.OK;
    this.switching = false;
    // Not waited for: the names of the weeks come when they come, and the page is usable without them.
    if (this.calendar.length === 0) void this.#loadCalendar();
    this.#stale = false;
    this.#reportsRead = false;
    await this.#loadWeeks(request);
  }

  // The plan whose week the address names; an address that names no week of the student looks at today. Hands the plans back.
  async #pickInitialWeek() {
    const week = this.initialWeek;
    this.initialWeek = null;
    const plans = await fetchIepPlans(this.studentId);
    if (plans.status === LoadStatus.OK) this.planId = plans.data.find((plan) => plan.period_start === week)?.id ?? null;
    return plans;
  }

  async #loadCalendar() {
    const weeks = await fetchIepWeeks();
    if (weeks.status !== LoadStatus.OK) return;
    this.calendar = weeks.data;
    setWeekCalendar(weeks.data);
  }

  #fetchDesign() {
    return this.planId ? fetchIepPlan(this.planId) : fetchIepDesign(this.studentId);
  }

  // The month of the weeks shown; null until one is picked, which shows the month of the week looked at.
  weekMonth = $state<string | null>(null);

  setWeekMonth(month: string) {
    this.weekMonth = month;
  }

  // True while the plan looked at is the one of today.
  get isThisWeek(): boolean {
    const plan = this.design?.plan;
    return plan ? plan.period_start <= this.today() && this.today() <= plan.period_end : false;
  }

  // Looks at another plan of the student, or at the plan of today when no id is given.
  // Reads only what belongs to the week: its plan, its weeks of evidence and its progress, side by side. The plans of the student, the
  // calendar and the latest reports stay as they are.
  async selectPlan(planId: string | null) {
    if (this.leaveGuard && !(await this.leaveGuard())) return;
    const request = ++this.#request;
    this.planId = planId;
    this.weekMonth = null;
    this.switching = true;
    const result = await this.#fetchDesign();
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.switching = false;
      this.status = result.status;
      return;
    }
    this.design = result.data;
    this.planId = result.data.plan?.id ?? null;
    this.#stale = false;
    await this.#loadWeeks(request);
    if (request === this.#request) this.switching = false;
  }

  // Only a ready or closed plan has evidence to count.
  async #loadWeeks(request: number = this.#request) {
    if (!this.planId || (this.design?.plan_status !== IepPlanStatus.READY && this.design?.plan_status !== IepPlanStatus.CLOSED)) {
      this.submittedWeeks = null;
      this.reportCount = null;
      this.weeks = [];
      this.recentReports = [];
      this.progressKnown = false;
      this.progress = null;
      return;
    }
    const planId = this.planId;
    const [weeks, reports, progress] = await Promise.all([
      fetchEvidenceWeeks(planId),
      this.#reportsRead ? null : fetchStudentReports(this.studentId, { [IepReportQuery.SIZE]: String(RECENT_REPORTS) }),
      fetchIepProgress(planId),
    ]);
    if (request !== this.#request) return;
    this.weeks = weeks.status === LoadStatus.OK ? weeks.data.items : [];
    this.submittedWeeks = weeks.status === LoadStatus.OK ? weeks.data.items.filter((item) => item.state === IepEvidenceState.SUBMITTED).length : null;
    if (reports) {
      this.recentReports = reports.status === LoadStatus.OK ? reports.data.items : [];
      this.reportCount = reports.status === LoadStatus.OK ? reports.data.paging.total : null;
      this.#reportsRead = reports.status === LoadStatus.OK;
    }
    this.progress = progress.status === LoadStatus.OK ? progress.data : null;
    this.progressKnown = true;
  }

  markStale() {
    this.#stale = true;
  }

  // Reads the plan again without the loader, when another tab may have changed it.
  async refreshIfStale() {
    if (!this.#stale || this.status !== LoadStatus.OK) return;
    this.#stale = false;
    const request = this.#request;
    const refresh = ++this.#refresh;
    const result = await this.#fetchDesign();
    // Another week was asked for, or another refresh was: this answer is not for what is looked at.
    if (request !== this.#request || refresh !== this.#refresh) return;
    if (result.status === LoadStatus.OK) this.design = result.data;
    this.#reportsRead = false;
    await this.#loadWeeks(request);
  }

  // What came back from a change: the new plan, a message to show where the person is, or a plan to reload.
  async #settle(result: ChangeResult<IepDesign>, done: () => void, success: string): Promise<boolean> {
    switch (result.status) {
      case LoadStatus.OK:
        this.design = result.data;
        done();
        toast.success(success);
        return true;
      case LoadStatus.INVALID:
        this.refusal = result.message;
        return false;
      case LoadStatus.CONFLICT:
        // Someone else changed it first: show the plan as it is now.
        this.refusal = result.message;
        toast.error(IepText.STALE);
        await this.load();
        return false;
      case LoadStatus.REDIRECTING:
        return false;
      case LoadStatus.FORBIDDEN:
      case LoadStatus.NOT_FOUND:
        await this.load();
        return false;
      default:
        toast.error(ToastMessage.FAILED);
        return false;
    }
  }

  // ---- Goals shown

  setGoalFilter(filter: GoalFilter) {
    this.goalFilter = filter;
    this.goalPage = 1;
  }

  setGoalPage(page: number) {
    this.goalPage = page;
  }

  setGoalPageSize(size: PageSize) {
    this.goalPageSize = size;
    this.goalPage = 1;
  }

  // ---- Deleting a goal added by mistake

  async deleteGoal(goal: IepGoal) {
    if (this.saving) return;
    const sure = await confirm.ask({ title: IepGoalListText.DELETE, message: IepGoalListText.DELETE_MESSAGE, confirmLabel: IepGoalListText.DELETE });
    if (!sure) return;
    this.saving = true;
    const result = await deleteIepGoal(goal.id, goal.lifecycle_version);
    this.saving = false;
    if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message);
    else await this.#settle(result, () => {}, IepGoalListText.DELETED);
  }

  // ---- Goal form

  openAdd() {
    this.#openForm(emptyGoalForm(), null);
  }

  // Where the page for writing a goal is, with the week looked at in its address; a goal named there is revised.
  goalAddress(goalId: string | null): string {
    return goalFormAddress(this.studentId, this.addressWeek, goalId);
  }

  // The week kept in an address, so a reload and a shared link come back to it; this week needs no mark.
  get addressWeek(): string | null {
    return this.isThisWeek ? null : (this.design?.plan?.period_start ?? null);
  }

  // The words of a short term goal of the IEP of the semester fill the form: the goal, its strategy, and the link to it.
  useShortGoal(short: Parameters<typeof goalFormOfShortGoal>[0]) {
    if (!this.form) return;
    this.form = goalFormOfShortGoal(short);
    this.touchedFields = ["goal_points", "strategy_points"];
    this.refusal = null;
  }

  // The form is written on its own, with no short term goal behind it.
  writeOwn() {
    if (!this.form) return;
    this.form = emptyGoalForm();
    this.touchedFields = [];
    this.refusal = null;
  }

  openRevise(goal: IepGoal) {
    this.#openForm(goalFormOf(goal), goal);
  }

  #openForm(form: GoalForm, goal: IepGoal | null) {
    this.form = form;
    this.#baseline.reset();
    this.revising = goal;
    this.touched = false;
    this.touchedFields = [];
    this.refusal = null;
  }

  closeForm() {
    this.form = null;
    this.revising = null;
  }

  setPoints(field: "goal_points" | "strategy_points", points: string[]) {
    if (!this.form) return;
    this.form = { ...this.form, [field]: points };
    this.#touch(field);
    this.refusal = null;
  }

  #touch(field: string) {
    if (!this.touchedFields.includes(field)) this.touchedFields = [...this.touchedFields, field];
  }

  async saveGoal(): Promise<boolean> {
    const form = this.form;
    this.touched = true;
    if (!form || !this.canSave) return false;
    this.saving = true;
    const body = toGoalBody(form);
    const goal = this.revising;
    const result = goal ? await reviseIepGoal(goal.id, { ...body, expected_lifecycle_version: goal.lifecycle_version }) : await addIepGoal(this.planId ?? "", body);
    this.saving = false;
    return this.#settle(result, () => this.closeForm(), goal ? IepText.GOAL_REVISED : IepText.GOAL_ADDED);
  }

  // ---- Notes of the coordinator

  openNote(goalId: string | null) {
    this.noting = { goalId };
    this.noteText = "";
    this.noteTouched = false;
    this.refusal = null;
  }

  closeNote() {
    this.noting = null;
  }

  setNoteText(value: string) {
    this.noteText = value.slice(0, LIMITS.IEP_NOTE_MAX);
    this.noteTouched = true;
    this.refusal = null;
  }

  async saveNote() {
    const noting = this.noting;
    this.noteTouched = true;
    if (!noting || !this.canSaveNote) return;
    this.saving = true;
    const result = await addIepNote(this.planId ?? "", { goal_id: noting.goalId, text: this.noteText.trim() });
    this.saving = false;
    await this.#settle(result, () => this.closeNote(), IepNoteText.ADDED);
  }

  // The SE Teacher says a note was dealt with.
  async resolveNote(note: IepNote) {
    if (this.saving) return;
    this.saving = true;
    const result = await resolveIepNote(note.id);
    this.saving = false;
    if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message);
    else await this.#settle(result, () => {}, IepNoteText.RESOLVED_DONE);
  }

  // The coordinator who wrote an open note takes it back, after asking.
  async withdrawNote(note: IepNote) {
    if (this.saving) return;
    const sure = await confirm.ask({ title: IepNoteText.WITHDRAW_TITLE, message: IepNoteText.WITHDRAW_MESSAGE, confirmLabel: IepNoteText.WITHDRAW });
    if (!sure) return;
    this.saving = true;
    const result = await withdrawIepNote(note.id);
    this.saving = false;
    if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message);
    else await this.#settle(result, () => {}, IepNoteText.WITHDRAWN);
  }

  // ---- Reopen

  openReopen(goal: IepGoal) {
    this.reopening = goal;
    this.reason = "";
    this.reasonTouched = false;
    this.refusal = null;
  }

  closeReopen() {
    this.reopening = null;
  }

  setReason(value: string) {
    this.reason = value.slice(0, LIMITS.IEP_REASON_MAX);
    this.reasonTouched = true;
    this.refusal = null;
  }

  async confirmReopen() {
    const goal = this.reopening;
    this.reasonTouched = true;
    if (!goal || this.reason.trim() === "") return;
    this.saving = true;
    const result = await reopenIepGoal(goal.id, { expected_lifecycle_version: goal.lifecycle_version, reason: this.reason.trim(), confirmed: true });
    this.saving = false;
    await this.#settle(result, () => this.closeReopen(), IepText.GOAL_REOPENED);
  }

  // ---- History

  openHistory(goal: IepGoal) {
    this.history = goal;
  }

  closeHistory() {
    this.history = null;
  }

  // ---- Readiness

  async setReadiness(readiness: IepReadiness) {
    const design = this.design;
    if (!design || this.saving) return;
    // A plan with a note left open is not marked ready, so nothing is sent.
    if (readiness === IepReadiness.READY && design.open_note_count > 0) return;
    // Taking the IEP back to a draft pauses what depends on it, so it is asked first.
    if (readiness === IepReadiness.DRAFT && !(await confirm.ask({ title: IepText.DRAFT_TITLE, message: IepText.DRAFT_MESSAGE, confirmLabel: IepText.DRAFT_TITLE }))) return;
    this.saving = true;
    const result = await setIepReadiness(this.planId ?? "", { expected_version: design.version, readiness });
    this.saving = false;
    await this.#settle(result, () => {}, readiness === IepReadiness.READY ? IepText.READY_MARKED : IepText.DRAFT_MARKED);
    // A refusal that is not a conflict (the plan is not ready yet) shows as a message.
    if (this.refusal) {
      toast.error(this.refusal);
      this.refusal = null;
    }
  }
}
