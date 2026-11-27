import type { ChangeResult } from "#lib/api/change-result.ts";
import { clearLevelText, fetchLevelTexts, saveLevelText } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { LevelTextText } from "#lib/constants/class-report.ts";
import { ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { classReportTextInput, type ClassReportLevelText } from "#lib/validation/class-report.ts";
import { toast } from "./toast.svelte.ts";

export const REPORT_LEVELS_OF_TEXT = [1, 2, 3] as const;

// State of the page where a teacher keeps their own text for each level: the saved texts and what is being typed for each level.
export class ClassReportTextState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<ClassReportLevelText[]>([]);
  drafts = $state<Record<number, string>>({});
  // The level being saved or cleared, so only its own buttons wait.
  saving = $state<number | null>(null);

  readonly maxText = LIMITS.REPORT_LEVEL_TEXT_MAX;

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchLevelTexts();
    if (result.status === LoadStatus.OK) {
      this.items = result.data;
      this.drafts = Object.fromEntries(result.data.map((item) => [item.level, item.text]));
    }
    this.status = result.status;
  }

  of(level: number): ClassReportLevelText | undefined {
    return this.items.find((item) => item.level === level);
  }

  draft(level: number): string {
    return this.drafts[level] ?? "";
  }

  setDraft(level: number, text: string) {
    this.drafts[level] = text;
  }

  // Save is on when the words are written within the limit and differ from the saved ones.
  canSave(level: number): boolean {
    const text = this.draft(level).trim();
    return this.saving === null && classReportTextInput.safeParse(text).success && text !== this.of(level)?.text;
  }

  // Clear is on for a level that has a saved text.
  canClear(level: number): boolean {
    return this.saving === null && this.of(level) !== undefined;
  }

  async save(level: number) {
    if (!this.canSave(level)) return;
    this.saving = level;
    const result = await saveLevelText(level, this.draft(level).trim(), this.of(level)?.version);
    this.saving = null;
    await this.#settle(result);
  }

  async clear(level: number) {
    if (!this.canClear(level)) return;
    this.saving = level;
    const result = await clearLevelText(level);
    this.saving = null;
    await this.#settle(result);
  }

  async #settle<T>(result: ChangeResult<T>) {
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(LevelTextText.SAVED);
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
