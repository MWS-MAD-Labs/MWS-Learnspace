import { createDefinition, fetchObservationDefinitions, publishDefinition, updateDefinition } from "#lib/api/observation-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { InstrumentText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { ObservationType } from "#lib/constants/observation.ts";
import {
  emptyInstrumentForm,
  fromDefinition,
  hasInstrumentErrors,
  instrumentErrors,
  moved,
  newMilestone,
  newQuestion,
  sortInstruments,
  toDefinitionBody,
  toFedcBody,
  type InstrumentForm,
} from "#lib/utils/observation.ts";
import type { ObservationDefinition } from "#lib/validation/observation.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";
import { Baseline } from "./baseline.svelte.ts";

// State of /observations/instruments: every version, and the editor that writes a new one, changes a draft, or makes the next version.
export class InstrumentsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<ObservationDefinition[]>([]);
  form = $state<InstrumentForm | null>(null);
  // Shown only once a field was touched or Save was tried, so a fresh form is not red.
  touched = $state({ key: false, title: false, all: false });
  // The milestones and questions the person has typed in. Their errors show; the ones not reached yet stay quiet.
  touchedUids = $state<string[]>([]);
  saving = $state(false);
  refusal = $state<string | null>(null);

  readonly errors = $derived(this.form ? instrumentErrors(this.form) : { milestones: {}, questions: {} });
  // Changing a draft needs a change; a new instrument or a new version may be saved as it stands.
  readonly #baseline = new Baseline(() => this.form);
  readonly canSave = $derived(this.form !== null && !hasInstrumentErrors(this.errors) && !this.saving && (this.form.editing === null || this.#baseline.dirty));
  readonly visibleErrors = $derived({
    key: this.touched.key || this.touched.all ? this.errors.key : undefined,
    title: this.touched.title || this.touched.all ? this.errors.title : undefined,
    structure: this.errors.structure,
    milestones: this.#reached(this.errors.milestones),
    questions: this.#reached(this.errors.questions),
  });
  readonly maxKey = LIMITS.OBSERVATION_KEY_MAX;
  readonly maxTitle = LIMITS.OBSERVATION_TITLE_MAX;
  readonly maxMilestoneTitle = LIMITS.OBSERVATION_MILESTONE_TITLE_MAX;
  readonly maxQuestion = LIMITS.OBSERVATION_ITEM_TEXT_MAX;
  readonly maxMilestones = LIMITS.OBSERVATION_MILESTONES_MAX;
  readonly maxQuestions = LIMITS.OBSERVATION_ITEMS_PER_MILESTONE_MAX;

  #reached(errors: Record<string, string>) {
    return Object.fromEntries(Object.entries(errors).filter(([uid]) => this.touched.all || this.touchedUids.includes(uid)));
  }

  #touch(uid: string) {
    if (!this.touchedUids.includes(uid)) this.touchedUids = [...this.touchedUids, uid];
  }

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchObservationDefinitions();
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.items = sortInstruments(result.data);
    this.status = LoadStatus.OK;
  }

  #open(form: InstrumentForm) {
    this.form = form;
    this.#baseline.reset();
    this.touched = { key: false, title: false, all: false };
    this.touchedUids = [];
    this.refusal = null;
  }

  openNew() {
    this.#open(emptyInstrumentForm());
  }

  // A draft can still be changed; a published version never, so it only offers the next version of its key.
  openEdit(item: ObservationDefinition) {
    this.#open(fromDefinition(item, "edit"));
  }

  openNewVersion(item: ObservationDefinition) {
    this.#open(fromDefinition(item, "version"));
  }

  closeForm() {
    this.form = null;
    this.refusal = null;
  }

  #change(change: (form: InstrumentForm) => InstrumentForm) {
    if (!this.form) return;
    this.form = change(this.form);
    this.refusal = null;
  }

  setKey(value: string) {
    if (this.form?.keyLocked) return;
    this.#change((form) => ({ ...form, key: value.slice(0, LIMITS.OBSERVATION_KEY_MAX) }));
    this.touched.key = true;
  }

  setTitle(value: string) {
    this.#change((form) => ({ ...form, title: value.slice(0, LIMITS.OBSERVATION_TITLE_MAX) }));
    this.touched.title = true;
  }

  setMilestoneTitle(uid: string, value: string) {
    this.#touch(uid);
    this.#change((form) => ({ ...form, milestones: form.milestones.map((milestone) => (milestone.uid === uid ? { ...milestone, title: value.slice(0, LIMITS.OBSERVATION_MILESTONE_TITLE_MAX) } : milestone)) }));
  }

  setQuestion(milestoneUid: string, uid: string, value: string) {
    this.#touch(uid);
    this.#change((form) => ({
      ...form,
      milestones: form.milestones.map((milestone) =>
        milestone.uid === milestoneUid
          ? { ...milestone, questions: milestone.questions.map((question) => (question.uid === uid ? { ...question, text: value.slice(0, LIMITS.OBSERVATION_ITEM_TEXT_MAX) } : question)) }
          : milestone,
      ),
    }));
  }

  addMilestone() {
    this.#change((form) => (form.milestones.length >= LIMITS.OBSERVATION_MILESTONES_MAX ? form : { ...form, milestones: [...form.milestones, newMilestone(form.milestones)] }));
  }

  removeMilestone(uid: string) {
    this.#change((form) => (form.milestones.length <= 1 ? form : { ...form, milestones: form.milestones.filter((milestone) => milestone.uid !== uid) }));
  }

  moveMilestone(uid: string, direction: -1 | 1) {
    this.#change((form) => ({ ...form, milestones: moved(form.milestones, form.milestones.findIndex((milestone) => milestone.uid === uid), direction) }));
  }

  addQuestion(milestoneUid: string) {
    this.#change((form) => ({
      ...form,
      milestones: form.milestones.map((milestone) =>
        milestone.uid === milestoneUid && milestone.questions.length < LIMITS.OBSERVATION_ITEMS_PER_MILESTONE_MAX
          ? { ...milestone, questions: [...milestone.questions, newQuestion(form.milestones)] }
          : milestone,
      ),
    }));
  }

  removeQuestion(milestoneUid: string, uid: string) {
    this.#change((form) => ({
      ...form,
      milestones: form.milestones.map((milestone) =>
        milestone.uid === milestoneUid && milestone.questions.length > 1 ? { ...milestone, questions: milestone.questions.filter((question) => question.uid !== uid) } : milestone,
      ),
    }));
  }

  moveQuestion(milestoneUid: string, uid: string, direction: -1 | 1) {
    this.#change((form) => ({
      ...form,
      milestones: form.milestones.map((milestone) =>
        milestone.uid === milestoneUid ? { ...milestone, questions: moved(milestone.questions, milestone.questions.findIndex((question) => question.uid === uid), direction) } : milestone,
      ),
    }));
  }

  async save() {
    const form = this.form;
    if (!form) return;
    this.touched = { key: true, title: true, all: true };
    if (!this.canSave) return;
    const body = toFedcBody(form);
    if (!body) return;
    this.saving = true;
    const result = form.editing
      ? await updateDefinition(form.editing, { title: form.title.trim(), body })
      : await createDefinition(toDefinitionBody(form, ObservationType.FEDC)!);
    this.saving = false;

    switch (result.status) {
      case LoadStatus.OK:
        this.items = sortInstruments(form.editing ? this.items.map((row) => (row.id === result.data.id ? result.data : row)) : [...this.items, result.data]);
        this.form = null;
        toast.success(form.editing ? InstrumentText.UPDATED : InstrumentText.CREATED);
        return;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        return;
      case LoadStatus.FORBIDDEN:
        this.form = null;
        this.status = LoadStatus.FORBIDDEN;
        return;
      case LoadStatus.REDIRECTING:
        return;
      default:
        toast.error(ToastMessage.FAILED);
    }
  }

  async publish(item: ObservationDefinition) {
    const confirmed = await confirm.ask({
      title: InstrumentText.PUBLISH_TITLE,
      message: `${item.title} v${item.version}: ${InstrumentText.PUBLISH_MESSAGE}`,
      confirmLabel: InstrumentText.PUBLISH_CONFIRM,
    });
    if (!confirmed) return;
    const result = await publishDefinition(item.id);
    switch (result.status) {
      case LoadStatus.OK:
        this.items = sortInstruments(this.items.map((row) => (row.id === item.id ? result.data : row)));
        toast.success(InstrumentText.PUBLISHED_TOAST);
        return;
      case LoadStatus.CONFLICT:
        // Published by someone else meanwhile; the list shows how it stands.
        await this.load();
        return;
      case LoadStatus.FORBIDDEN:
        this.status = LoadStatus.FORBIDDEN;
        return;
      case LoadStatus.REDIRECTING:
        return;
      default:
        toast.error(ToastMessage.FAILED);
    }
  }
}
