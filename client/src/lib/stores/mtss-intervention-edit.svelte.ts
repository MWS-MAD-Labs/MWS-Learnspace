import { fetchGoalTemplate, fetchStrategies, updateIntervention } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssQuery } from "#lib/constants/api.ts";
import { InterventionActionText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { MtssCriterion, MtssFrequency } from "#lib/constants/mtss.ts";
import { canEditTarget, editBody, editErrors, editFormFrom, hasEditChanges, type InterventionEditForm } from "#lib/utils/mtss-edit.ts";
import { TIER_RULES, hasErrors } from "#lib/utils/mtss-intervention.ts";
import type { MtssGoalTemplate, MtssStrategy } from "#lib/validation/mtss.ts";
import type { MtssInterventionState } from "./mtss-intervention-detail.svelte.ts";
import { toast } from "./toast.svelte.ts";

const PICK_SIZE = "100";

// The form that changes a running intervention: its target, criterion, frequency and strategies. The choices the form offers,
// the criteria of the goal and the strategies that fit, are read when it opens.
export class MtssInterventionEditState {
  form = $state<InterventionEditForm | null>(null);
  goal = $state<MtssGoalTemplate | null>(null);
  strategies = $state<MtssStrategy[]>([]);
  status = $state<LoadStatus>(LoadStatus.LOADING);
  saving = $state(false);
  refusal = $state<string | null>(null);
  readonly #detail: MtssInterventionState;

  constructor(detail: MtssInterventionState) {
    this.#detail = detail;
  }

  get intervention() {
    return this.#detail.intervention;
  }

  readonly rule = $derived(this.intervention ? TIER_RULES[this.intervention.tier] : null);
  readonly errors = $derived(this.form && this.intervention && this.goal ? editErrors(this.form, this.intervention, this.goal) : {});
  // What is wrong is pointed at once it is typed: a target that does not fit. What is missing waits.
  readonly visibleErrors = $derived(this.form?.target.trim() && this.errors.target ? { target: this.errors.target } : {});
  readonly canEditTarget = $derived(this.intervention ? canEditTarget(this.intervention) : false);
  readonly canSave = $derived(this.form !== null && this.intervention !== null && this.goal !== null && !hasErrors(this.errors) && hasEditChanges(this.form, this.intervention) && !this.saving);

  async open() {
    const intervention = this.intervention;
    if (intervention === null) return;
    this.form = editFormFrom(intervention);
    this.refusal = null;
    this.status = LoadStatus.LOADING;
    const [goal, strategies] = await Promise.all([
      fetchGoalTemplate(intervention.goal.template_id),
      fetchStrategies({ [MtssQuery.FOCUS_AREA_ID]: intervention.focus_area.id, [MtssQuery.TIER]: intervention.tier, [MtssQuery.INCLUDE_UNIVERSAL]: "true", [MtssQuery.SIZE]: PICK_SIZE }),
    ]);
    if (goal.status !== LoadStatus.OK) {
      this.status = goal.status;
      return;
    }
    if (strategies.status !== LoadStatus.OK) {
      this.status = strategies.status;
      return;
    }
    this.goal = goal.data;
    this.strategies = strategies.data;
    this.status = LoadStatus.OK;
  }

  close() {
    this.form = null;
    this.refusal = null;
  }

  #set(patch: Partial<InterventionEditForm>) {
    if (this.form === null) return;
    this.form = { ...this.form, ...patch };
    this.refusal = null;
  }

  setTarget(target: string) {
    this.#set({ target });
  }

  setCriterion(criterion: MtssCriterion) {
    this.#set({ criterion });
  }

  setFrequency(frequency: MtssFrequency) {
    this.#set({ frequency });
  }

  toggleStrategy(id: string) {
    if (this.form === null) return;
    const has = this.form.strategy_ids.includes(id);
    if (!has && this.form.strategy_ids.length >= LIMITS.MTSS_STRATEGIES_MAX) return;
    this.#set({ strategy_ids: has ? this.form.strategy_ids.filter((entry) => entry !== id) : [...this.form.strategy_ids, id] });
  }

  async save(): Promise<boolean> {
    const intervention = this.intervention;
    if (!this.canSave || this.form === null || intervention === null) return false;
    this.saving = true;
    const result = await updateIntervention(intervention.id, editBody(this.form, intervention));
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(InterventionActionText.EDIT_SAVED);
        this.close();
        await this.#detail.load(true);
        return true;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        return false;
      default:
        this.refusal = null;
        toast.error(InterventionActionText.FAILED);
        return false;
    }
  }
}
