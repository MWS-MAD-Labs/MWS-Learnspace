import { saveEvidence, submitEvidence } from "#lib/api/iep-evidence-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepEvidenceFormText, IepWeekFormText } from "#lib/constants/copy.ts";
import { entryFormsOf, weekNotesOf, type EntryForms, type WeekNotesForm } from "#lib/utils/iep-evidence.ts";
import { carriedCount, carryText, monthFormOf, submitHold, weekBody, type MonthForm } from "#lib/utils/iep-week-form.ts";
import type { Evidence } from "#lib/validation/iep-evidence.ts";
import { Baseline } from "./baseline.svelte.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// The form of a week of a student: a score and a response for each goal picked, the notes of the week, and the two ways out, Save Draft and Submit.
export class IepWeekFormState {
  evidence = $state.raw<Evidence>() as Evidence;
  forms = $state<EntryForms>({});
  notes = $state<WeekNotesForm>({ strengths: "", challenges: "", special_note: "", home_school_points: [""] });
  working = $state(false);
  refusal = $state<string | null>(null);
  month = $state<MonthForm>({ observation: "", recommendations: [""] });
  readonly #baseline = new Baseline(() => [this.forms, this.notes, this.month]);

  readonly dirty = $derived(this.#baseline.dirty);
  readonly editable = $derived(this.evidence.can_write && !this.evidence.no_school && this.evidence.goals.length > 0);
  readonly hold = $derived(submitHold(this.evidence, this.forms, this.notes, this.month));
  readonly canSave = $derived(this.editable && this.dirty && !this.working);
  readonly canSubmit = $derived(this.editable && this.hold === null && !this.working);

  constructor(
    evidence: Evidence,
    readonly planId: string,
    // Called after the week changed on the server, so the page can read it again.
    private readonly onchanged: () => void = () => {},
  ) {
    this.#take(evidence);
  }

  #take(evidence: Evidence) {
    this.evidence = evidence;
    // A goal of the week is always written in it, so it is included from the start.
    const forms = entryFormsOf(evidence);
    for (const form of Object.values(forms)) form.included = true;
    this.forms = forms;
    this.notes = weekNotesOf(evidence);
    this.month = monthFormOf(evidence);
    this.#baseline.reset();
  }

  // The week read again while something is typed: what was typed stays, goals new to the week get their blank cards.
  // A week with nothing typed is taken as it came.
  refresh(evidence: Evidence) {
    if (!this.dirty || evidence.week_starting !== this.evidence.week_starting) {
      this.#take(evidence);
      return;
    }
    const typed = this.forms;
    const fresh = entryFormsOf(evidence);
    for (const form of Object.values(fresh)) form.included = true;
    this.evidence = evidence;
    this.forms = Object.fromEntries(Object.entries(fresh).map(([id, form]) => [id, typed[id] ?? form]));
  }

  async save() {
    if (!this.canSave) return;
    await this.#run(() => saveEvidence(this.planId, weekBody(this.evidence, this.forms, this.notes, this.month)), IepWeekFormText.SAVED);
  }

  async submit() {
    if (!this.canSubmit) return;
    const sure = await confirm.ask({ title: IepEvidenceFormText.SUBMIT_TITLE, message: IepEvidenceFormText.SUBMIT_MESSAGE, confirmLabel: IepEvidenceFormText.SUBMIT_CONFIRM });
    if (!sure) return;
    const carried = carriedCount(this.forms);
    const done = await this.#run(() => submitEvidence(this.planId, weekBody(this.evidence, this.forms, this.notes, this.month)), IepWeekFormText.SUBMITTED);
    if (done && carried > 0) toast.success(carryText(carried));
  }

  async #run(send: () => ReturnType<typeof saveEvidence>, success: string): Promise<boolean> {
    this.working = true;
    this.refusal = null;
    const result = await send();
    this.working = false;
    switch (result.status) {
      case LoadStatus.OK:
        this.#take(result.data);
        toast.success(success);
        this.onchanged();
        return true;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        return false;
      case LoadStatus.REDIRECTING:
        return false;
      default:
        this.refusal = IepWeekFormText.FAILED;
        toast.error(IepWeekFormText.FAILED);
        return false;
    }
  }
}
