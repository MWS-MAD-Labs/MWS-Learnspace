import { changeInterventionOwner, endIntervention, fetchPeople, pauseIntervention, resumeIntervention } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssInterventionAction, MtssPeopleRole, MtssQuery } from "#lib/constants/api.ts";
import { InterventionActionText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { MtssNextStep, MtssOutcome, MtssPauseReason } from "#lib/constants/mtss.ts";
import type { ChangeResult } from "#lib/api/change-result.ts";
import type { MtssPerson } from "#lib/validation/mtss.ts";
import type { MtssInterventionState } from "./mtss-intervention-detail.svelte.ts";
import { toast } from "./toast.svelte.ts";

const PEOPLE_SIZE = "10";

// The changes of a running intervention: pause, resume, end, and a new owner. Each but resuming asks something first, in a dialog.
export class MtssInterventionActionsState {
  // The dialog that is open, if any.
  open = $state<MtssInterventionAction | null>(null);
  pauseReason = $state<MtssPauseReason | null>(null);
  outcome = $state<MtssOutcome | null>(null);
  nextStep = $state<MtssNextStep | null>(null);
  query = $state("");
  people = $state<MtssPerson[]>([]);
  peopleStatus = $state<LoadStatus>(LoadStatus.LOADING);
  chosen = $state<MtssPerson | null>(null);
  saving = $state(false);
  refusal = $state<string | null>(null);
  readonly #detail: MtssInterventionState;
  #request = 0;

  constructor(detail: MtssInterventionState) {
    this.#detail = detail;
  }

  readonly canSave = $derived.by(() => {
    if (this.saving) return false;
    switch (this.open) {
      case MtssInterventionAction.PAUSE:
        return this.pauseReason !== null;
      case MtssInterventionAction.END:
        return this.outcome !== null && this.nextStep !== null;
      case MtssInterventionAction.OWNER:
        return this.chosen !== null && this.chosen.person_id !== this.#detail.intervention?.owner.person_id;
      default:
        return false;
    }
  });

  #reset() {
    this.pauseReason = null;
    this.outcome = null;
    this.nextStep = null;
    this.query = "";
    this.people = [];
    this.chosen = null;
    this.refusal = null;
  }

  openPause() {
    this.#reset();
    this.open = MtssInterventionAction.PAUSE;
  }

  openEnd() {
    this.#reset();
    this.open = MtssInterventionAction.END;
  }

  openOwner() {
    this.#reset();
    this.open = MtssInterventionAction.OWNER;
    void this.searchPeople("");
  }

  close() {
    this.open = null;
    this.refusal = null;
  }

  setPauseReason(reason: MtssPauseReason) {
    this.pauseReason = reason;
    this.refusal = null;
  }

  setOutcome(outcome: MtssOutcome) {
    this.outcome = outcome;
    this.refusal = null;
  }

  setNextStep(next: MtssNextStep) {
    this.nextStep = next;
    this.refusal = null;
  }

  choose(person: MtssPerson) {
    this.chosen = person;
    this.refusal = null;
  }

  async searchPeople(query = this.query) {
    this.query = query.slice(0, LIMITS.ROSTER_SEARCH_MAX);
    const request = ++this.#request;
    this.peopleStatus = LoadStatus.LOADING;
    const result = await fetchPeople({ [MtssQuery.ROLE]: MtssPeopleRole.LEAD, [MtssQuery.SEARCH]: this.query.trim(), [MtssQuery.PAGE]: "1", [MtssQuery.SIZE]: PEOPLE_SIZE });
    if (request !== this.#request) return;
    this.peopleStatus = result.status;
    if (result.status === LoadStatus.OK) this.people = result.data.items;
  }

  // Runs a change, then reads the intervention again, since its status, owner and what it allows all follow from it.
  async #run(call: (version: number) => Promise<ChangeResult<unknown>>, done: InterventionActionText): Promise<boolean> {
    const intervention = this.#detail.intervention;
    if (intervention === null || this.saving) return false;
    this.saving = true;
    const result = await call(intervention.version);
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(done);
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

  async save(): Promise<boolean> {
    if (!this.canSave) return false;
    const id = this.#detail.id;
    switch (this.open) {
      case MtssInterventionAction.PAUSE:
        return this.#run((version) => pauseIntervention(id, { reason: this.pauseReason!, expected_version: version }), InterventionActionText.PAUSED);
      case MtssInterventionAction.END:
        return this.#run((version) => endIntervention(id, { outcome: this.outcome!, next_step: this.nextStep!, expected_version: version }), InterventionActionText.ENDED);
      case MtssInterventionAction.OWNER:
        return this.#run((version) => changeInterventionOwner(id, { owner_person_id: this.chosen!.person_id, expected_version: version }), InterventionActionText.OWNER_CHANGED);
      default:
        return false;
    }
  }

  resume(): Promise<boolean> {
    return this.#run((version) => resumeIntervention(this.#detail.id, { expected_version: version }), InterventionActionText.RESUMED);
  }
}
