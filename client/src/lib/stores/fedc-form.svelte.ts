import { completeFedc, fetchObservation, saveFedcDraft } from "#lib/api/observation-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { FedcFormText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { EMPTY_OBSERVATION_VERSION, ObservationStatus, type FedcRating } from "#lib/constants/observation.ts";
import { answeredCount, isComplete, ratingsOf, toAnswers, type RatingMap } from "#lib/utils/observation.ts";
import type { AnswersBody } from "#lib/validation/observation.ts";
import type { FedcResult, ObservationDetail } from "#lib/validation/observation.ts";
import { schoolToday } from "./attendance-day.svelte.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";
import { Baseline } from "./baseline.svelte.ts";

// State of one observation: the questions, what the teacher has picked, saving a draft and completing.
// The points are the server's; the form only shows them once a save or the finished answer brings them back.
export class FedcFormState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  detail = $state<ObservationDetail | null>(null);
  ratings = $state<RatingMap>({});
  date = $state("");
  notes = $state("");
  version = $state(EMPTY_OBSERVATION_VERSION);
  result = $state<FedcResult | null>(null);
  saving = $state(false);
  conflict = $state(false);
  refusal = $state<string | null>(null);
  dateTouched = $state(false);
  readonly #id: string;

  constructor(id: string) {
    this.#id = id;
  }

  readonly editable = $derived(this.detail?.can_record === true);
  readonly total = $derived(this.detail ? this.detail.definition.body.milestones.reduce((sum, milestone) => sum + milestone.items.length, 0) : 0);
  readonly answered = $derived(answeredCount(this.ratings));
  readonly allAnswered = $derived(this.detail ? isComplete(this.detail.definition.body, this.ratings) : false);
  readonly dateError = $derived(
    !this.dateTouched ? undefined : this.date === "" ? FedcFormText.DATE_REQUIRED : this.date > schoolToday() ? FedcFormText.FUTURE_DATE : undefined,
  );
  // What was typed since the form was loaded or last saved.
  readonly #baseline = new Baseline(() => ({ ratings: this.ratings, date: this.date, notes: this.notes }));
  readonly canSave = $derived(this.editable && !this.saving && this.date !== "" && this.date <= schoolToday());
  readonly canSaveDraft = $derived(this.canSave && this.#baseline.dirty);
  readonly maxNotes = LIMITS.OBSERVATION_NOTES_MAX;
  readonly today = schoolToday();
  readonly locked = $derived(this.detail?.status === ObservationStatus.COMPLETED);
  readonly cancelled = $derived(this.detail?.status === ObservationStatus.CANCELLED);

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchObservation(this.#id);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.#apply(result.data);
    this.status = LoadStatus.OK;
  }

  #apply(detail: ObservationDetail) {
    this.detail = detail;
    this.result = detail.fedc;
    this.ratings = ratingsOf(detail.fedc);
    this.date = detail.fedc?.observation_date ?? schoolToday();
    this.notes = detail.fedc?.notes ?? "";
    this.version = detail.fedc?.version ?? EMPTY_OBSERVATION_VERSION;
    this.conflict = false;
    this.refusal = null;
    this.dateTouched = false;
    this.#baseline.reset();
  }

  rate(itemId: string, rating: FedcRating) {
    if (!this.editable) return;
    this.ratings = { ...this.ratings, [itemId]: rating };
    this.refusal = null;
  }

  setDate(value: string) {
    this.date = value;
    this.dateTouched = true;
    this.refusal = null;
  }

  setNotes(value: string) {
    this.notes = value.slice(0, LIMITS.OBSERVATION_NOTES_MAX);
  }

  #body(): AnswersBody {
    return { expected_version: this.version, observation_date: this.date, notes: this.notes.trim() === "" ? null : this.notes.trim(), responses: toAnswers(this.ratings) };
  }

  async saveDraft() {
    this.dateTouched = true;
    if (!this.canSaveDraft) return;
    this.saving = true;
    const result = await saveFedcDraft(this.#id, this.#body());
    this.saving = false;
    if (this.#handle(result)) toast.success(FedcFormText.DRAFT_SAVED);
  }

  async complete() {
    this.dateTouched = true;
    if (!this.canSave) return;
    if (!this.allAnswered) {
      this.refusal = FedcFormText.INCOMPLETE;
      return;
    }
    const confirmed = await confirm.ask({ title: FedcFormText.COMPLETE_TITLE, message: FedcFormText.COMPLETE_MESSAGE, confirmLabel: FedcFormText.COMPLETE_CONFIRM });
    if (!confirmed) return;
    this.saving = true;
    const result = await completeFedc(this.#id, this.#body());
    this.saving = false;
    if (this.#handle(result)) {
      toast.success(FedcFormText.COMPLETED);
      await this.load();
    }
  }

  // True when the save went through; every other outcome is shown to the teacher.
  #handle(result: Awaited<ReturnType<typeof saveFedcDraft>>) {
    switch (result.status) {
      case LoadStatus.OK:
        this.result = result.data;
        this.version = result.data.version;
        return true;
      case LoadStatus.CONFLICT:
        this.conflict = true;
        return false;
      case LoadStatus.INVALID:
        this.refusal = result.message;
        return false;
      case LoadStatus.FORBIDDEN:
        this.status = LoadStatus.FORBIDDEN;
        return false;
      case LoadStatus.REDIRECTING:
        return false;
      default:
        toast.error(ToastMessage.FAILED);
        return false;
    }
  }

  reload() {
    return this.load();
  }
}
