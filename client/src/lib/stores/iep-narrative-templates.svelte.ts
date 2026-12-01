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
  // Saving or clearing: the buttons wait.
  saving = $state(false);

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

  // The scores whose words are written within the limit and differ from the saved ones: what Save sends.
  get dirtyScores(): number[] {
    return NARRATIVE_SCORES.filter((score) => {
      const text = this.draft(score).trim();
      return narrativeTextSchema.safeParse(text).success && text !== this.of(score)?.text;
    });
  }

  // Something was changed and not saved: the bar of the page shows.
  get dirty(): boolean {
    return this.dirtyScores.length > 0;
  }

  get canSaveAll(): boolean {
    return !this.saving && this.dirty;
  }

  // Clear is on for a score that has a saved text.
  canClear(score: number): boolean {
    return !this.saving && this.of(score) !== undefined;
  }

  // Every changed score is saved, one after the other, each with its own version. The ones that did not go keep what was typed in them.
  async saveAll() {
    if (!this.canSaveAll) return;
    const scores = this.dirtyScores;
    this.saving = true;
    const failed: { score: number; text: string }[] = [];
    let message: string | null = null;
    for (const score of scores) {
      const text = this.draft(score).trim();
      const result = await saveNarrativeTemplate(score, text, this.of(score)?.version);
      if (result.status === LoadStatus.OK) continue;
      if (result.status === LoadStatus.REDIRECTING) {
        this.saving = false;
        return;
      }
      failed.push({ score, text });
      message ??= "message" in result ? result.message : ToastMessage.FAILED;
    }
    await this.load();
    for (const item of failed) this.setDraft(item.score, item.text);
    this.saving = false;
    if (failed.length === 0) toast.success(scores.length === 1 ? IepNarrativeText.SAVED : `${scores.length} ${IepNarrativeText.SAVED_MANY}`);
    else toast.error(`${scores.length - failed.length} ${IepNarrativeText.SAVED_COUNT}, ${failed.length} ${IepNarrativeText.FAILED_COUNT}: ${message}`);
  }

  // Back to the saved words, everywhere.
  discard() {
    this.drafts = Object.fromEntries(this.items.map((item) => [item.score, item.text]));
  }

  async clear(score: number) {
    if (!this.canClear(score)) return;
    this.saving = true;
    const result = await clearNarrativeTemplate(score);
    this.saving = false;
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
