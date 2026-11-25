import type { ChangeResult } from "#lib/api/change-result.ts";
import { clearNarrativeTemplate, fetchNarrativeTemplates, saveNarrativeTemplate } from "#lib/api/iep-narrative-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepNarrativeText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { narrativeTextSchema, type NarrativeTemplate } from "#lib/validation/iep-narrative.ts";
import { toast } from "./toast.svelte.ts";

export const NARRATIVE_SCORES = [1, 2, 3, 4, 5] as const;

// State of the page where an SE teacher keeps their own text for each score: the saved texts and what is being typed for each score.
export class IepNarrativeTemplateState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<NarrativeTemplate[]>([]);
  drafts = $state<Record<number, string>>({});
  // The score being saved or cleared, so only its own buttons wait.
  saving = $state<number | null>(null);

  readonly maxText = LIMITS.IEP_NARRATIVE_TEMPLATE_MAX;

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchNarrativeTemplates();
    if (result.status === LoadStatus.OK) {
      this.items = result.data;
      this.drafts = Object.fromEntries(result.data.map((item) => [item.score, item.text]));
    }
    this.status = result.status;
  }

  of(score: number): NarrativeTemplate | undefined {
    return this.items.find((item) => item.score === score);
  }

  draft(score: number): string {
    return this.drafts[score] ?? "";
  }

  setDraft(score: number, text: string) {
    this.drafts[score] = text;
  }

  // Save is on when the words are written within the limit and differ from the saved ones.
  canSave(score: number): boolean {
    const text = this.draft(score).trim();
    return this.saving === null && narrativeTextSchema.safeParse(text).success && text !== this.of(score)?.text;
  }

  // Clear is on for a score that has a saved text.
  canClear(score: number): boolean {
    return this.saving === null && this.of(score) !== undefined;
  }

  async save(score: number) {
    if (!this.canSave(score)) return;
    this.saving = score;
    const result = await saveNarrativeTemplate(score, this.draft(score).trim(), this.of(score)?.version);
    this.saving = null;
    await this.#settle(result);
  }

  async clear(score: number) {
    if (!this.canClear(score)) return;
    this.saving = score;
    const result = await clearNarrativeTemplate(score);
    this.saving = null;
    await this.#settle(result);
  }

  async #settle<T>(result: ChangeResult<T>) {
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(IepNarrativeText.SAVED);
        await this.load();
        return;
      case LoadStatus.INVALID:
        toast.error(result.message);
        return;
      case LoadStatus.CONFLICT:
        toast.error(result.message);
        await this.load();
        return;
      case LoadStatus.REDIRECTING:
        return;
      default:
        toast.error(ToastMessage.FAILED);
    }
  }
}
