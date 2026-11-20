import { fetchClassRoster } from "#lib/api/roster-api.ts";
import { fetchGoalTemplates, fetchInterventionOptions, fetchStrategies, startIntervention } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import { MtssQuery, RosterQuery } from "#lib/constants/api.ts";
import { InterventionStepText, InterventionText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { MtssSafetyOutcome, type MtssSafetyFact, type MtssSignal, type MtssTier } from "#lib/constants/mtss.ts";
import type { RosterStudent } from "#lib/validation/roster.ts";
import { StudentStatus } from "#lib/constants/roster.ts";
import {
  TIER_RULES,
  emptyInterventionForm,
  hasErrors,
  interventionBody,
  outcomeOf,
  sectionErrors,
  sectionsFor,
  type InterventionForm,
} from "#lib/utils/mtss-intervention.ts";
import type { MtssGoalTemplate, MtssInterventionOptions, MtssStrategy } from "#lib/validation/mtss.ts";
import { toast } from "./toast.svelte.ts";

const GOAL_PICK_SIZE = "100";

// State of the form that starts an intervention, one page: the student, the focus area, the tier, the goal, the strategies, the
// schedule, and the safety screen for Tier 2 and 3. What the goal and the strategies offer follows the focus area and the tier.
export class MtssInterventionFormState {
  form = $state<InterventionForm>(emptyInterventionForm());
  query = $state("");
  students = $state<RosterStudent[]>([]);
  studentStatus = $state<LoadStatus>(LoadStatus.LOADING);
  studentPage = $state(1);
  studentPageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  studentPaging = $state<{ page: number; size: number; total: number; total_pages: number } | null>(null);
  chosen = $state<RosterStudent | null>(null);
  options = $state<MtssInterventionOptions | null>(null);
  optionsStatus = $state<LoadStatus>(LoadStatus.LOADING);
  goals = $state<MtssGoalTemplate[]>([]);
  goalStatus = $state<LoadStatus>(LoadStatus.LOADING);
  strategies = $state<MtssStrategy[]>([]);
  strategyStatus = $state<LoadStatus>(LoadStatus.LOADING);
  // Said when a change of the focus area or the tier threw away a goal or strategies that no longer fit.
  notice = $state<string | null>(null);
  saving = $state(false);
  refusal = $state<string | null>(null);
  readonly classId: string;
  #studentRequest = 0;
  #goalKey = "";
  #strategyKey = "";

  constructor(classId: string) {
    this.classId = classId;
  }

  readonly tier = $derived(this.form.tier);
  readonly rule = $derived(this.tier === null ? null : TIER_RULES[this.tier]);
  readonly sections = $derived(sectionsFor(this.tier));
  readonly studentSlice = $derived(this.studentPaging ? auditSlice(this.studentPaging, this.students.length) : null);
  // What the tier asks for, to mark the fields that must be filled in.
  readonly strategyRequired = $derived((this.rule?.minStrategies ?? 0) > 0);
  readonly measureRequired = $derived(this.rule?.needsMeasure === true);
  readonly goal = $derived(this.goals.find((item) => item.id === this.form.goal_template_id) ?? null);
  readonly errors = $derived(sectionErrors(this.form, undefined, this.goal));
  // What is missing is not pointed at before it could be filled in. A number that does not fit, or a custom schedule that does
  // not, is shown as soon as it is typed.
  readonly visibleErrors = $derived({
    ...(this.form.baseline_value.trim() !== "" && this.errors.baseline ? { baseline: this.errors.baseline } : {}),
    ...(this.form.target_value.trim() !== "" && this.errors.target ? { target: this.errors.target } : {}),
    ...(this.form.custom_schedule && this.errors.duration ? { duration: this.errors.duration } : {}),
    ...(this.errors.start ? { start: this.errors.start } : {}),
    ...(this.errors.pathway ? { pathway: this.errors.pathway } : {}),
  });
  readonly outcome = $derived(outcomeOf(this.form.safety));
  readonly stopped = $derived(this.rule?.needsSafetyScreen === true && this.outcome === MtssSafetyOutcome.STOP_AND_ESCALATE);
  readonly canSubmit = $derived(!hasErrors(this.errors) && !this.stopped && !this.saving);
  // Each part waits for the one before it: the focus area for a student, the tier for a focus area.
  readonly canChooseArea = $derived(this.form.student_id !== "");
  readonly canChooseTier = $derived(this.canChooseArea && this.form.focus_area_id !== "");
  // The goals and the strategies are read for a focus area and a tier, so they wait for both.
  readonly ready = $derived(this.form.focus_area_id !== "" && this.form.tier !== null);
  // The areas the person may start, each with whether this student already has one running there.
  readonly areaChoices = $derived(
    (this.options?.areas ?? []).map((area) => ({
      area,
      running: (this.options?.students.find((entry) => entry.student_id === this.form.student_id)?.active_area_ids ?? []).includes(area.id),
    })),
  );
  readonly parallel = $derived(this.outcome === MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY);

  // The options and the first students. A student can be chosen before, when the form is opened from the student.
  async load(studentId = "") {
    this.form = emptyInterventionForm(studentId);
    const [options] = await Promise.all([fetchInterventionOptions(this.classId), this.searchStudents()]);
    this.optionsStatus = options.status;
    if (options.status === LoadStatus.OK) this.options = options.data;
    if (studentId !== "") {
      const found = this.students.find((student) => student.id === studentId);
      if (found) this.chosen = found;
      else this.form = { ...this.form, student_id: "" };
    }
  }

  async searchStudents(query = this.query, page = 1) {
    this.query = query.slice(0, LIMITS.ROSTER_SEARCH_MAX);
    this.studentPage = page;
    const request = ++this.#studentRequest;
    this.studentStatus = LoadStatus.LOADING;
    const result = await fetchClassRoster(this.classId)({
      [RosterQuery.SEARCH]: this.query.trim(),
      [RosterQuery.STATUS]: StudentStatus.ACTIVE,
      [RosterQuery.PAGE]: String(page),
      [RosterQuery.SIZE]: this.studentPageSize,
    });
    if (request !== this.#studentRequest) return;
    if (result.status !== LoadStatus.OK) {
      this.studentStatus = result.status;
      return;
    }
    this.students = result.data.items;
    this.studentPaging = result.data.paging;
    this.studentStatus = LoadStatus.OK;
  }

  clearSearch() {
    return this.searchStudents("");
  }

  goToStudentPage(page: number) {
    return this.searchStudents(this.query, page);
  }

  setStudentPageSize(size: PageSize) {
    this.studentPageSize = size;
    return this.searchStudents(this.query, 1);
  }

  #changed() {
    this.refusal = null;
  }

  chooseStudent(student: RosterStudent) {
    this.chosen = student;
    this.form = { ...this.form, student_id: student.id };
    this.#changed();
    // A focus area chosen before is dropped when this student already has one running there.
    const running = this.options?.students.find((entry) => entry.student_id === student.id)?.active_area_ids ?? [];
    if (running.includes(this.form.focus_area_id)) {
      this.form = { ...this.form, focus_area_id: "" };
      this.#drop();
    }
  }

  // A goal and strategies belong to a focus area and a tier. When either changes, what no longer fits is thrown away, and a
  // schedule that the new tier does not allow with it.
  #drop() {
    const had = this.form.goal_template_id !== "" || this.form.strategy_ids.length > 0;
    this.form = {
      ...this.form,
      goal_template_id: "",
      criterion: null,
      baseline_value: "",
      target_value: "",
      baseline_signal: null,
      strategy_ids: [],
    };
    this.goals = [];
    this.strategies = [];
    this.#goalKey = "";
    this.#strategyKey = "";
    this.notice = had ? InterventionStepText.CLEARED : null;
  }

  setFocusArea(id: string) {
    if (id === this.form.focus_area_id) return;
    this.form = { ...this.form, focus_area_id: id };
    this.#drop();
    this.#changed();
    this.#loadChoices();
  }

  setTier(tier: MtssTier) {
    if (tier === this.form.tier) return;
    const rule = TIER_RULES[tier];
    this.form = {
      ...this.form,
      tier,
      duration_weeks: this.form.custom_schedule || (this.form.duration_weeks !== null && rule.durations.includes(this.form.duration_weeks)) ? this.form.duration_weeks : null,
      frequency: this.form.frequency !== null && rule.frequencies.includes(this.form.frequency) ? this.form.frequency : null,
    };
    this.#drop();
    this.#changed();
    this.#loadChoices();
  }

  chooseGoal(goal: MtssGoalTemplate) {
    this.form = { ...this.form, goal_template_id: goal.id, criterion: goal.criteria.length === 1 ? goal.criteria[0]! : null, baseline_value: "", target_value: "", baseline_signal: null };
    this.#changed();
  }

  set<K extends "baseline_value" | "target_value" | "pathway_reference">(field: K, value: string) {
    this.form = { ...this.form, [field]: value };
    this.#changed();
  }

  setBaselineSignal(signal: MtssSignal) {
    this.form = { ...this.form, baseline_signal: signal };
    this.#changed();
  }

  setCriterion(criterion: InterventionForm["criterion"]) {
    this.form = { ...this.form, criterion };
    this.#changed();
  }

  toggleStrategy(id: string) {
    const has = this.form.strategy_ids.includes(id);
    if (!has && this.form.strategy_ids.length >= LIMITS.MTSS_STRATEGIES_MAX) return;
    this.form = { ...this.form, strategy_ids: has ? this.form.strategy_ids.filter((entry) => entry !== id) : [...this.form.strategy_ids, id] };
    this.#changed();
  }

  // One of the durations of the tier: the schedule is no longer custom, and starts today.
  setDuration(weeks: number) {
    this.form = { ...this.form, duration_weeks: weeks, custom_schedule: false, started_on: "" };
    this.#changed();
  }

  setCustomSchedule() {
    this.form = { ...this.form, custom_schedule: true };
    this.#changed();
  }

  // The weeks of a custom schedule, as typed. Nothing that is not a whole number counts.
  setCustomWeeks(text: string) {
    const weeks = /^\d{1,3}$/.test(text.trim()) ? Number(text.trim()) : null;
    this.form = { ...this.form, duration_weeks: weeks };
    this.#changed();
  }

  setStartDate(date: string) {
    this.form = { ...this.form, started_on: date };
    this.#changed();
  }

  setFrequency(frequency: InterventionForm["frequency"]) {
    this.form = { ...this.form, frequency };
    this.#changed();
  }

  setFact(fact: MtssSafetyFact, value: boolean) {
    this.form = { ...this.form, safety: { ...this.form.safety, [fact]: value } };
    this.#changed();
  }

  // The goals of the focus area and the tier, read when the person comes to the step, and again only if either changed.
  async loadGoals() {
    if (this.form.tier === null || this.form.focus_area_id === "") return;
    const key = `${this.form.focus_area_id}:${this.form.tier}`;
    if (key === this.#goalKey) return;
    this.#goalKey = key;
    this.goalStatus = LoadStatus.LOADING;
    const result = await fetchGoalTemplates({ [MtssQuery.FOCUS_AREA_ID]: this.form.focus_area_id, [MtssQuery.TIER]: this.form.tier, [MtssQuery.SIZE]: GOAL_PICK_SIZE });
    if (key !== this.#goalKey) return;
    this.goalStatus = result.status;
    if (result.status === LoadStatus.OK) this.goals = result.data;
  }

  // The strategies that fit: the focus area or a universal one, and the tier.
  async loadStrategies() {
    if (this.form.tier === null || this.form.focus_area_id === "") return;
    const key = `${this.form.focus_area_id}:${this.form.tier}`;
    if (key === this.#strategyKey) return;
    this.#strategyKey = key;
    this.strategyStatus = LoadStatus.LOADING;
    const result = await fetchStrategies({
      [MtssQuery.FOCUS_AREA_ID]: this.form.focus_area_id,
      [MtssQuery.TIER]: this.form.tier,
      [MtssQuery.INCLUDE_UNIVERSAL]: "true",
      [MtssQuery.SIZE]: GOAL_PICK_SIZE,
    });
    if (key !== this.#strategyKey) return;
    this.strategyStatus = result.status;
    if (result.status === LoadStatus.OK) this.strategies = result.data;
  }

  // The goals and the strategies of the focus area and the tier, once both are chosen.
  #loadChoices() {
    if (!this.ready) return;
    void this.loadGoals();
    void this.loadStrategies();
  }

  // Starts the intervention. Returns true when it started, so the page can leave the form.
  async submit(): Promise<boolean> {
    const goal = this.goal;
    if (!this.canSubmit || goal === null) return false;
    const body = interventionBody(this.form, goal);
    if (body === null) return false;
    this.saving = true;
    const result = await startIntervention(body);
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(InterventionText.STARTED);
        return true;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        return false;
      default:
        this.refusal = null;
        toast.error(InterventionText.FAILED_TITLE);
        return false;
    }
  }
}
