import { fetchIepWeekGoals, pickIepWeekGoals } from "#lib/api/iep-week-goals-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepWeekGoalsText, ToastMessage } from "#lib/constants/copy.ts";
import { canSavePick } from "#lib/utils/iep-week-goals.ts";
import type { IepWeekGoals } from "#lib/validation/iep-week-goals.ts";
import { toast } from "./toast.svelte.ts";

// State of the goals of one week of a plan: what the week holds, what can be picked, and the goals ticked to be added.
export class IepWeekGoalsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  week = $state<IepWeekGoals | null>(null);
  ticked = $state<ReadonlySet<string>>(new Set());
  saving = $state(false);
  refusal = $state<string | null>(null);
  #request = 0;

  readonly canSave = $derived(canSavePick(this.week, this.ticked) && !this.saving);

  constructor(
    readonly planId: string,
    readonly weekStarting: string,
    // Called with the week as it stands after goals were picked, so the page can read the evidence again.
    private readonly onpicked: () => void = () => {},
  ) {}

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchIepWeekGoals(this.planId, this.weekStarting);
    if (request !== this.#request) return;
    if (result.status === LoadStatus.OK) {
      this.week = result.data;
      this.ticked = new Set();
    }
    this.status = result.status;
  }

  toggle(goalId: string, on: boolean) {
    const next = new Set(this.ticked);
    if (on) next.add(goalId);
    else next.delete(goalId);
    this.ticked = next;
    this.refusal = null;
  }

  async save() {
    if (!this.canSave) return;
    this.saving = true;
    const result = await pickIepWeekGoals(this.planId, this.weekStarting, [...this.ticked]);
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        this.week = result.data;
        this.ticked = new Set();
        toast.success(IepWeekGoalsText.PICKED_TOAST);
        this.onpicked();
        return;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        await this.load();
        return;
      case LoadStatus.REDIRECTING:
        return;
      default:
        toast.error(ToastMessage.FAILED);
    }
  }
}
