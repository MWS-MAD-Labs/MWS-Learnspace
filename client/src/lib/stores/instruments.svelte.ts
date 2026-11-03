import { createDefinition, fetchObservationDefinitions, publishDefinition } from "#lib/api/observation-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { InstrumentText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { ObservationType } from "#lib/constants/observation.ts";
import {
  emptyInstrumentForm,
  hasInstrumentErrors,
  instrumentErrors,
  sortInstruments,
  toDefinitionBody,
  type InstrumentForm,
} from "#lib/utils/observation.ts";
import type { ObservationDefinition } from "#lib/validation/observation.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// State of /observations/instruments: every version, and the form that adds one from typed JSON.
export class InstrumentsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<ObservationDefinition[]>([]);
  form = $state<InstrumentForm | null>(null);
  touched = $state({ key: false, title: false, body: false });
  saving = $state(false);
  refusal = $state<string | null>(null);

  readonly errors = $derived(this.form ? instrumentErrors(this.form) : {});
  readonly canSave = $derived(this.form !== null && !hasInstrumentErrors(this.errors) && !this.saving);
  readonly visibleErrors = $derived({
    key: this.touched.key ? this.errors.key : undefined,
    title: this.touched.title ? this.errors.title : undefined,
    body: this.touched.body ? this.errors.body : undefined,
  });
  readonly maxKey = LIMITS.OBSERVATION_KEY_MAX;
  readonly maxTitle = LIMITS.OBSERVATION_TITLE_MAX;
  readonly maxBody = LIMITS.OBSERVATION_JSON_MAX;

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

  openNew() {
    this.form = emptyInstrumentForm();
    this.touched = { key: false, title: false, body: false };
    this.refusal = null;
  }

  closeForm() {
    this.form = null;
    this.refusal = null;
  }

  setKey(value: string) {
    if (!this.form) return;
    this.form = { ...this.form, key: value.slice(0, LIMITS.OBSERVATION_KEY_MAX) };
    this.touched.key = true;
    this.refusal = null;
  }

  setTitle(value: string) {
    if (!this.form) return;
    this.form = { ...this.form, title: value.slice(0, LIMITS.OBSERVATION_TITLE_MAX) };
    this.touched.title = true;
    this.refusal = null;
  }

  setBody(value: string) {
    if (!this.form) return;
    this.form = { ...this.form, body: value.slice(0, LIMITS.OBSERVATION_JSON_MAX) };
    this.touched.body = true;
    this.refusal = null;
  }

  async save() {
    const form = this.form;
    if (!form) return;
    this.touched = { key: true, title: true, body: true };
    if (!this.canSave) return;
    const body = toDefinitionBody(form, ObservationType.FEDC);
    if (!body) return;
    this.saving = true;
    const result = await createDefinition(body);
    this.saving = false;

    switch (result.status) {
      case LoadStatus.OK:
        this.items = sortInstruments([...this.items, result.data]);
        this.form = null;
        toast.success(InstrumentText.CREATED);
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
