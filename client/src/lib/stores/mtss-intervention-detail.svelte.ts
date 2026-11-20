import { addCheckIn, fetchCheckIns, fetchIntervention, updateCheckIn } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { CheckInText } from "#lib/constants/copy.ts";
import type { MtssSignal, MtssSkipReason, MtssWeeklyFocus } from "#lib/constants/mtss.ts";
import { ListPageState } from "./list-page.svelte.ts";
import { MtssInterventionActionsState } from "./mtss-intervention-actions.svelte.ts";
import { MtssInterventionEditState } from "./mtss-intervention-edit.svelte.ts";
import { chartData, hasProgress } from "#lib/utils/mtss-chart.ts";
import { checkInBody, checkInErrors, defaultCheckInDate, emptyCheckInForm, formFromCheckIn, hasCheckInErrors, type CheckInForm } from "#lib/utils/mtss-check-in.ts";
import type { MtssCheckIn, MtssIntervention } from "#lib/validation/mtss.ts";
import { toast } from "./toast.svelte.ts";

// State of one intervention: what it is, its check-ins, and the form that adds a check-in or changes one.
export class MtssInterventionState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  intervention = $state<MtssIntervention | null>(null);
  checkIns = $state<MtssCheckIn[]>([]);
  // The form is open while it holds a value. A check-in being changed is kept to send its version.
  form = $state<CheckInForm | null>(null);
  editing = $state<MtssCheckIn | null>(null);
  saving = $state(false);
  refusal = $state<string | null>(null);
  readonly id: string;
  readonly actions: MtssInterventionActionsState;
  // The check-ins open on their last page, the history on its first.
  readonly planPage = new ListPageState(true);
  readonly historyPage = new ListPageState(false);
  readonly edit: MtssInterventionEditState;
  #today = "";

  constructor(id: string) {
    this.id = id;
    this.actions = new MtssInterventionActionsState(this);
    this.edit = new MtssInterventionEditState(this);
  }

  readonly chart = $derived(this.intervention ? chartData(this.intervention, this.checkIns) : null);
  readonly hasProgress = $derived(hasProgress(this.checkIns));
  readonly errors = $derived(this.form && this.intervention ? checkInErrors(this.form, this.intervention, this.#today, this.editing !== null, this.checkIns.map((checkIn) => checkIn.date)) : {});
  readonly canSave = $derived(this.form !== null && !hasCheckInErrors(this.errors) && !this.saving);
  // Only a mistake that was typed is pointed at: the empty parts wait until they could be filled.
  readonly visibleErrors = $derived({ ...(this.errors.date ? { date: this.errors.date } : {}), ...(this.errors.value && this.form?.value.trim() ? { value: this.errors.value } : {}) });

  // Reading again after a change does not bring the loader back.
  async load(quiet = false) {
    if (!quiet) this.status = LoadStatus.LOADING;
    const [intervention, checkIns] = await Promise.all([fetchIntervention(this.id), fetchCheckIns(this.id)]);
    if (intervention.status !== LoadStatus.OK) {
      this.status = intervention.status;
      return;
    }
    if (checkIns.status !== LoadStatus.OK) {
      this.status = checkIns.status;
      return;
    }
    this.intervention = intervention.data;
    this.checkIns = checkIns.data;
    this.status = LoadStatus.OK;
  }

  // Opens on the day the check-in was due, which is today when it is on time.
  openAdd(today: string) {
    this.#today = today;
    this.editing = null;
    this.form = { ...emptyCheckInForm(today), date: this.intervention ? defaultCheckInDate(this.intervention, today) : today };
    this.refusal = null;
  }

  openEdit(checkIn: MtssCheckIn, today: string) {
    this.#today = today;
    this.editing = checkIn;
    this.form = formFromCheckIn(checkIn);
    this.refusal = null;
  }

  close() {
    this.form = null;
    this.editing = null;
    this.refusal = null;
  }

  #set(patch: Partial<CheckInForm>) {
    if (this.form === null) return;
    this.form = { ...this.form, ...patch };
    this.refusal = null;
  }

  setDate(date: string) {
    this.#set({ date });
  }

  // What happened decides what is asked next, so what belonged to the other answer is dropped.
  setPerformed(performed: boolean) {
    this.#set(performed ? { performed, skip_reason: null } : { performed, value: "", signal: null, weekly_focus: null });
  }

  setValue(value: string) {
    this.#set({ value });
  }

  setSignal(signal: MtssSignal) {
    this.#set({ signal });
  }

  setFocus(weekly_focus: MtssWeeklyFocus) {
    this.#set({ weekly_focus });
  }

  setReason(skip_reason: MtssSkipReason) {
    this.#set({ skip_reason });
  }

  setNote(note: string) {
    this.#set({ note });
  }

  // Saves the check-in and reads the intervention again, since a check-in moves its progress and its next due day.
  async save(): Promise<boolean> {
    const intervention = this.intervention;
    if (!this.canSave || this.form === null || intervention === null) return false;
    const body = checkInBody(this.form, intervention);
    if (body === null) return false;
    this.saving = true;
    const result = this.editing
      ? await updateCheckIn(this.editing.id, { performed: body.performed, skip_reason: body.skip_reason, value: body.value, signal: body.signal, note: body.note, weekly_focus: body.weekly_focus, expected_version: this.editing.version })
      : await addCheckIn(this.id, body);
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(CheckInText.STORED);
        this.close();
        await this.load(true);
        return true;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        return false;
      default:
        this.refusal = null;
        toast.error(CheckInText.FAILED);
        return false;
    }
  }
}
