import type { ChangeResult } from "#lib/api/change-result.ts";
import { createNarrativeTemplate, fetchNarrativeTemplates, setNarrativeTemplateActive, updateNarrativeTemplate } from "#lib/api/iep-narrative-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepNarrativeText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { narrativeTemplateFormSchema, type NarrativeTemplate } from "#lib/validation/iep-narrative.ts";
import { toast } from "./toast.svelte.ts";

export const NARRATIVE_SCORES = [1, 2, 3, 4, 5] as const;

// State of the part of the page of the lists where the coordinator keeps the words for each score.
export class IepNarrativeTemplateState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<NarrativeTemplate[]>([]);
  saving = $state(false);
  // The score being added to, or the text being changed, and what was typed.
  adding = $state<number | null>(null);
  editing = $state<string | null>(null);
  title = $state("");
  text = $state("");

  readonly maxTitle = LIMITS.IEP_NARRATIVE_TITLE_MAX;
  readonly maxText = LIMITS.IEP_NARRATIVE_TEMPLATE_MAX;

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchNarrativeTemplates({ includeInactive: true });
    if (result.status === LoadStatus.OK) this.items = result.data;
    this.status = result.status;
  }

  of(score: number) {
    return this.items.filter((item) => item.score === score);
  }

  startAdd(score: number) {
    this.editing = null;
    this.adding = score;
    this.title = "";
    this.text = "";
  }

  startEdit(item: NarrativeTemplate) {
    this.adding = null;
    this.editing = item.id;
    this.title = item.title;
    this.text = item.text;
  }

  cancel() {
    this.adding = null;
    this.editing = null;
    this.title = "";
    this.text = "";
  }

  // Save is on only when both are written within the limits, and, for a text being changed, when something changed.
  get canSave(): boolean {
    if (this.saving || !narrativeTemplateFormSchema.safeParse({ title: this.title, text: this.text }).success) return false;
    const editing = this.items.find((item) => item.id === this.editing);
    return editing ? editing.title !== this.title.trim() || editing.text !== this.text.trim() : this.adding !== null;
  }

  async save() {
    if (!this.canSave) return;
    this.saving = true;
    const editing = this.items.find((item) => item.id === this.editing);
    const result = editing
      ? await updateNarrativeTemplate(editing.id, this.title.trim(), this.text.trim(), editing.version)
      : await createNarrativeTemplate(this.adding!, this.title.trim(), this.text.trim());
    this.saving = false;
    if (await this.#settle(result)) this.cancel();
  }

  async toggle(item: NarrativeTemplate) {
    this.saving = true;
    const result = await setNarrativeTemplateActive(item.id, !item.is_active, item.version);
    this.saving = false;
    await this.#settle(result);
  }

  async #settle(result: ChangeResult<NarrativeTemplate>): Promise<boolean> {
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(IepNarrativeText.SAVED);
        await this.load();
        return true;
      case LoadStatus.INVALID:
        toast.error(result.message);
        return false;
      case LoadStatus.CONFLICT:
        toast.error(result.message);
        await this.load();
        return false;
      case LoadStatus.REDIRECTING:
        return false;
      default:
        toast.error(ToastMessage.FAILED);
        return false;
    }
  }
}
