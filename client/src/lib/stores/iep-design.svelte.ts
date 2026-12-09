import { TabBarState, type BarAction } from "./tab-bar.svelte.ts";
import { fetchEvidenceWeeks } from "#lib/api/iep-evidence-api.ts";
import { fetchStudentReports } from "#lib/api/iep-report-api.ts";
import { addIepNote, deleteIepGoal, resolveIepNote, withdrawIepNote, fetchIepDesign, fetchIepPlan, fetchIepPlans, fetchIepProgress, fetchIepWeeks, reopenIepGoal, reviewIepGoal, setIepReadiness } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepFormText, IepGoalListText, IepNoteText, IepText, ToastMessage } from "#lib/constants/copy.ts";
import { ALL_GOAL_STATUSES, IepEvidenceState, IepGoalDecision, IepReadiness, IepPlanStatus, IepReportType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { DEFAULT_PAGE_SIZE, PageSize } from "#lib/constants/ui.ts";
import { setWeekCalendar } from "#lib/utils/iep-evidence.ts";
import { defaultPlanWeek, goalFormAddress, planHolding, planWeekEnd, planWeekOf, visibleGoals, type GoalFilter, readyBlock } from "#lib/utils/iep.ts";
import { pageOf } from "#lib/utils/table.ts";
import type { ChangeResult } from "#lib/api/change-result.ts";
import type { EvidenceWeeks } from "#lib/validation/iep-evidence.ts";
import type { IepReportItem } from "#lib/validation/iep-report.ts";
import type { IepCalendarWeek, IepDesign, IepGoal, IepNote, IepPlanItem, IepProgress } from "#lib/validation/iep.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// How many of the latest reports the overview lists.
const RECENT_REPORTS = 20;

// State of /iep/students/[id]: the plan with its goals, the goal form (new goal or new version), the reopen dialog
// and the version history.
// A section of the document a tab shows, for the card of sections beside it.
export type SectionItem = { id: string; number: number; label: string; filled: boolean };

// A button the layout shows at the right of the row of tabs for the page: Send to Coordinator, for the report of the page or the IEP of the semester.
export type { BarAction };

export class IepDesignState {
  // What the pages below put in the row of tabs; the same bar as every row of tabs has.
  readonly bar = new TabBarState();
  get barActions() {
    return this.bar.entries;
  }
  // True while the layout shows the bar of the report in the row of tabs; a page that is shown without the layout draws the bar itself.
  get barHosted() {
    return this.bar.hosted;
  }
  set barHosted(value: boolean) {
    this.bar.hosted = value;
  }
  status = $state<LoadStatus>(LoadStatus.LOADING);
  design = $state<IepDesign | null>(null);
  // The plan being looked at; null until the plan of today is read. The plans of the student, newest period first.
  planId = $state<string | null>(null);
  plans = $state<IepPlanItem[]>([]);
  // The weeks of the school year the plans follow, to name them and to pick one; empty until read.
  calendar = $state<IepCalendarWeek[]>([]);
  // The sections of the document the tab shows, set by the page, for the card of sections beside it.
  sections = $state<SectionItem[]>([]);

  // A page puts its buttons in the row of tabs, and takes them out when it goes; the layout shows what is there in the order it came.
  claimActions(owner: string, items: BarAction[]) {
    this.bar.claim(owner, items);
  }

  releaseActions(owner: string) {
    this.bar.release(owner);
  }

  holdsActions(owner: string): boolean {
    return this.bar.holds(owner);
  }

  // The type of the report the page shows, so the tab it belongs to is the one held; null on any other page.
  reportType = $state<IepReportType | null>(null);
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
  // The goal the coordinator is sending back; the reason is the one the reopen dialog uses.
  revising = $state<IepGoal | null>(null);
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
  readonly reasonError = $derived(this.reasonTouched && this.reason.trim() === "" ? IepFormText.REASON_REQUIRED : undefined);
  readonly canReopen = $derived(this.reason.trim() !== "" && !this.saving);
  readonly maxReason = LIMITS.IEP_REASON_MAX;
  readonly maxNote = LIMITS.IEP_NOTE_MAX;
  readonly noteError = $derived(this.noteTouched && this.noteText.trim() === "" ? IepNoteText.REQUIRED : undefined);
  readonly canSaveNote = $derived(this.noting !== null && this.noteText.trim() !== "" && !this.saving);

  constructor(
    readonly studentId: string,
    readonly today: () => string,
    // The week asked for in the address (its first day); null looks at the week of today.
    private initialWeek: string | null = null,
    // A reviewer opens on the month that has a report waiting; the address names no week.
    private readonly reviewer: boolean = false,
  ) {}

  // `quiet` keeps what is on the page while another week is read, so the strip of weeks does not blink away.
  async load(quiet = false) {
    const request = ++this.#request;
    if (!quiet || this.status !== LoadStatus.OK) this.status = LoadStatus.LOADING;
    // The plans of the student are read once: for the week the address names, and for the strip of weeks.
    const named = await this.#pickInitialWeek();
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
    let week = this.initialWeek;
    this.initialWeek = null;
    const plans = await fetchIepPlans(this.studentId);
    // An address with no week opens on today, except for a reviewer when a report waits in another week.
    if (plans.status === LoadStatus.OK && !week) week = defaultPlanWeek(plans.data, this.reviewer);
    if (plans.status === LoadStatus.OK && week) {
      const plan = planHolding(plans.data, week);
      this.planId = plan?.id ?? null;
      this.week = plan ? planWeekOf(plan, week) : null;
    }
    return plans;
  }

  async #loadCalendar() {
    const weeks = await fetchIepWeeks();
    if (weeks.status !== LoadStatus.OK) return;
    this.calendar = weeks.data;
    setWeekCalendar(weeks.data);
  }

  #fetchDesign() {
    // The plan is read for the week looked at, so what can be written follows the plan of that week.
    const week = this.week && !this.isThisWeek ? this.week : undefined;
    return this.planId ? fetchIepPlan(this.planId, week) : fetchIepDesign(this.studentId, week);
  }

  // The month of the weeks shown; null until one is picked, which shows the month of the week looked at.
  weekMonth = $state<string | null>(null);

  setWeekMonth(month: string) {
    this.weekMonth = month;
  }

  // The week of the plan that is looked at, by its first day; null looks at the week of today in the plan, else its first week.
  week = $state<string | null>(null);

  // The plan (the month) that is looked at, as the list of plans names it.
  get plan(): IepPlanItem | null {
    return this.plans.find((item) => item.id === (this.design?.plan?.id ?? this.planId)) ?? null;
  }

  // The first day of the week looked at: the week asked for, else the week of today in the plan, else the first week of the plan.
  get weekLooked(): string {
    const plan = this.plan;
    if (this.week) return this.week;
    if (!plan) return this.design?.plan?.period_start ?? this.today();
    return planWeekOf(plan, plan.period_start <= this.today() && this.today() <= plan.period_end ? this.today() : plan.period_start);
  }

  // True while the week looked at is the week of today.
  get isThisWeek(): boolean {
    const plan = this.plan;
    if (!plan) return this.design?.plan ? this.design.plan.period_start <= this.today() && this.today() <= this.design.plan.period_end : false;
    const start = this.weekLooked;
    return start <= this.today() && this.today() <= planWeekEnd(plan, start);
  }

  // Looks at another week of the student: of the plan looked at, or of another month, which is read. With no day, the week of today.
  async selectWeek(day: string | null) {
    if (this.leaveGuard && !(await this.leaveGuard())) return;
    const plan = planHolding(this.plans, day ?? this.today());
    if (plan && plan.id === this.planId) {
      this.week = day === null ? null : planWeekOf(plan, day);
      return;
    }
    // This week is the plan of today, as the server names it.
    await this.selectPlan(day === null ? null : (plan?.id ?? null), day === null || !plan ? null : planWeekOf(plan, day));
  }

  // A report is the page: its type decides the tab held, and a weekly report puts the card of weeks on its week.
  async showReport(type: IepReportType, periodStart: string) {
    this.reportType = type;
    if (type === IepReportType.WEEKLY && this.plans.length > 0 && this.weekLooked !== periodStart) await this.selectWeek(periodStart);
  }

  // Opens the plan of a month. False when the student has none for it.
  async selectMonth(month: string): Promise<boolean> {
    const plan = this.plans.find((item) => item.month === month);
    if (!plan) return false;
    await this.selectPlan(plan.id);
    return this.design !== null;
  }

  // Looks at another plan of the student (a month), or at the plan of today when no id is given.
  // Reads only what belongs to the month: its plan, its weeks of evidence and its progress, side by side. The plans of the student, the
  // calendar and the latest reports stay as they are.
  async selectPlan(planId: string | null, week: string | null = null) {
    if (this.leaveGuard && !(await this.leaveGuard())) return;
    const request = ++this.#request;
    this.planId = planId;
    this.week = week;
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

  // Where the page for writing a goal is, with the week looked at in its address; a goal named there is revised.
  goalAddress(goalId: string | null): string {
    return goalFormAddress(this.studentId, this.addressWeek, goalId);
  }

  // The week kept in an address, so a reload and a shared link come back to it; this week needs no mark.
  get addressWeek(): string | null {
    return this.isThisWeek ? null : this.weekLooked;
  }

  // The plan as it came back from a change made on a page of its own, such as the goals written together.
  adopt(design: IepDesign) {
    this.design = design;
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

  // ---- Review of a goal

  async approveGoal(goal: IepGoal) {
    this.saving = true;
    const result = await reviewIepGoal(goal.id, { expected_lifecycle_version: goal.lifecycle_version, decision: IepGoalDecision.APPROVE });
    this.saving = false;
    await this.#settle(result, () => {}, IepGoalListText.APPROVED_TOAST);
  }

  openRevision(goal: IepGoal) {
    this.revising = goal;
    this.reason = "";
    this.reasonTouched = false;
    this.refusal = null;
  }

  closeRevision() {
    this.revising = null;
  }

  async confirmRevision() {
    const goal = this.revising;
    this.reasonTouched = true;
    if (!goal || this.reason.trim() === "") return;
    this.saving = true;
    const result = await reviewIepGoal(goal.id, { expected_lifecycle_version: goal.lifecycle_version, decision: IepGoalDecision.REQUEST_REVISION, comment: this.reason.trim() });
    this.saving = false;
    await this.#settle(result, () => this.closeRevision(), IepGoalListText.REVISION_TOAST);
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
    // A plan that does not meet what the server asks is not marked ready, so nothing is sent.
    if (readiness === IepReadiness.READY && readyBlock(design) !== null) return;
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
