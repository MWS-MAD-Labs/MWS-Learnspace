import type { ChangeResult } from "#lib/api/change-result.ts";
import { addIepGoal, addIepGoals, reviseIepGoal } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { emptyGoalForm, goalFormErrors, goalFormOf, goalFormOfShortGoal, hasGoalFormErrors, toGoalBody, type GoalForm, type GoalFormErrors } from "#lib/utils/iep.ts";
import type { IepDesign, IepGoal } from "#lib/validation/iep.ts";
import type { IepDesignState } from "./iep-design.svelte.ts";
import { toast } from "./toast.svelte.ts";

type ShortGoal = Parameters<typeof goalFormOfShortGoal>[0];
type Field = "goal_points" | "strategy_points";

// One goal being written: its words, which fields were written in, and what the card held before a short term goal was put in it.
export type GoalDraft = { key: string; form: GoalForm; touched: Field[]; backup: GoalForm | null };

const isBlank = (draft: GoalDraft) => draft.form.short_goal_id === null && draft.touched.length === 0 && draft.form.goal_points.every((point) => point === "") && draft.form.strategy_points.every((point) => point === "");

// State of the page where goals are written: a card for each goal, or the one card of a new version. A short term goal of the IEP of the
// semester that is ticked makes a card from its words; ticking it again takes the card back.
export class IepGoalDraftsState {
  drafts = $state<GoalDraft[]>([]);
  // The goal a new version is written for; null while goals are added.
  revising = $state<IepGoal | null>(null);
  saving = $state(false);
  refusal = $state<string | null>(null);
  // True once Save was pressed, so every error shows; before that only those of the fields written in.
  pressed = $state(false);
  #original = "";
  #next = 0;

  readonly followed = $derived(new Set(this.drafts.flatMap((draft) => (draft.form.short_goal_id ? [draft.form.short_goal_id] : []))));
  readonly errors = $derived(this.drafts.map((draft): GoalFormErrors => goalFormErrors(draft.form)));
  readonly canAddMore = $derived(this.revising === null && this.drafts.length < LIMITS.IEP_GOALS_BATCH_MAX);
  // A new version that changes nothing is not a new version.
  readonly changed = $derived(JSON.stringify(this.drafts[0]?.form ?? null) !== this.#original);
  readonly canSave = $derived(this.drafts.length > 0 && this.errors.every((errors) => !hasGoalFormErrors(errors)) && !this.saving && (this.revising === null || this.changed));

  constructor(private readonly student: IepDesignState) {}

  // A new page of goals starts with one empty card; a new version with the goal as it stands.
  start(goal: IepGoal | null) {
    this.revising = goal;
    this.drafts = [this.#draft(goal ? goalFormOf(goal) : emptyGoalForm())];
    this.#original = JSON.stringify(this.drafts[0]!.form);
    this.pressed = false;
    this.refusal = null;
    this.saving = false;
  }

  stop() {
    this.drafts = [];
    this.revising = null;
    this.refusal = null;
  }

  #draft(form: GoalForm, backup: GoalForm | null = null): GoalDraft {
    return { key: `draft-${this.#next++}`, form, touched: [], backup };
  }

  // Ticking a short term goal makes a card from it: in the empty card that was not written in, else in a new one. A new version has the one
  // card, which it fills. Ticking it again takes the card away, or puts back what the card held.
  toggleShortGoal(short: ShortGoal) {
    const own = this.drafts.find((draft) => draft.form.short_goal_id === short.id);
    if (own) {
      if (own.backup) {
        own.form = own.backup;
        own.backup = null;
        own.touched = [];
      } else {
        this.drafts = this.drafts.filter((draft) => draft !== own);
        if (this.drafts.length === 0) this.drafts = [this.#draft(emptyGoalForm())];
      }
      this.refusal = null;
      return;
    }
    const form = goalFormOfShortGoal(short);
    const target = this.revising ? this.drafts[0] : this.drafts.find(isBlank);
    if (target) {
      target.backup = target.form;
      target.form = form;
      target.touched = ["goal_points", "strategy_points"];
    } else if (this.canAddMore) {
      const added = this.#draft(form);
      added.touched = ["goal_points", "strategy_points"];
      this.drafts = [...this.drafts, added];
    }
    this.refusal = null;
  }

  // The baseline is optional: a score from 1 to 5 or none, and what the teacher saw.
  setBaseline(key: string, change: Partial<Pick<GoalForm, "baseline_score" | "baseline_response">>) {
    const draft = this.drafts.find((item) => item.key === key);
    if (!draft) return;
    draft.form = { ...draft.form, ...change, ...(change.baseline_response !== undefined ? { baseline_response: change.baseline_response.slice(0, LIMITS.IEP_BASELINE_RESPONSE_MAX) } : {}) };
    this.refusal = null;
  }

  addBlank() {
    if (this.canAddMore) this.drafts = [...this.drafts, this.#draft(emptyGoalForm())];
  }

  remove(key: string) {
    this.drafts = this.drafts.filter((draft) => draft.key !== key);
    if (this.drafts.length === 0) this.drafts = [this.#draft(emptyGoalForm())];
  }

  setPoints(key: string, field: Field, points: string[]) {
    const draft = this.drafts.find((item) => item.key === key);
    if (!draft) return;
    draft.form = { ...draft.form, [field]: points };
    if (!draft.touched.includes(field)) draft.touched = [...draft.touched, field];
    this.refusal = null;
  }

  // The errors of a card that show: all once Save was pressed, else those of the fields that were written in.
  visibleErrors(index: number): GoalFormErrors {
    const draft = this.drafts[index];
    const errors = this.errors[index] ?? {};
    return this.pressed || !draft ? errors : Object.fromEntries(Object.entries(errors).filter(([field]) => draft.touched.includes(field as Field)));
  }

  async save(): Promise<boolean> {
    this.pressed = true;
    if (!this.canSave) return false;
    this.saving = true;
    // This week is the one the server writes for when none is named.
    const week = this.student.addressWeek;
    const bodies = this.drafts.map((draft) => ({ ...toGoalBody(draft.form), ...(week ? { week_starting: week } : {}) }));
    const goal = this.revising;
    const result = goal
      ? await reviseIepGoal(goal.id, { ...bodies[0]!, expected_lifecycle_version: goal.lifecycle_version })
      : bodies.length === 1
        ? await addIepGoal(this.student.planId ?? "", bodies[0]!)
        : await addIepGoals(this.student.planId ?? "", bodies);
    this.saving = false;
    return this.#settle(result, goal ? IepText.GOAL_REVISED : bodies.length === 1 ? IepText.GOAL_ADDED : IepText.GOALS_ADDED);
  }

  async #settle(result: ChangeResult<IepDesign>, success: string): Promise<boolean> {
    switch (result.status) {
      case LoadStatus.OK:
        this.student.adopt(result.data);
        toast.success(success);
        return true;
      case LoadStatus.INVALID:
        this.refusal = result.message;
        return false;
      case LoadStatus.CONFLICT:
        // Someone else changed it first: the plan is shown as it is now.
        this.refusal = result.message;
        toast.error(IepText.STALE);
        await this.student.load();
        return false;
      case LoadStatus.REDIRECTING:
        return false;
      case LoadStatus.FORBIDDEN:
      case LoadStatus.NOT_FOUND:
        await this.student.load();
        return false;
      default:
        toast.error(ToastMessage.FAILED);
        return false;
    }
  }
}
