import type { ChangeResult } from "#lib/api/change-result.ts";
import { clearLevelText, fetchLevelTexts, fetchTextSubjects, saveLevelText, type TextPlace } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { LevelTextText, REPORT_TEXT_PARTS, ReportTextKind, type ReportTextField, type ReportTextPart } from "#lib/constants/class-report.ts";
import { ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { classReportTextInput, type ClassReportLevelText } from "#lib/validation/class-report.ts";
import { toast } from "./toast.svelte.ts";

export const REPORT_LEVELS_OF_TEXT = [1, 2, 3] as const;

const keyOf = (field: ReportTextField, level: number) => `${field}:${String(level)}`;

// State of the page where a teacher keeps their own words for the parts of the reports: a kind of report at a time, the words for every subject or for one
// subject, the saved texts and what is being typed for each part and level.
export class ClassReportTextState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  kind = $state<ReportTextKind>(ReportTextKind.MONTHLY);
  // null: the words for every subject.
  subjectId = $state<string | null>(null);
  subjects = $state<{ id: string; name: string }[]>([]);
  items = $state<ClassReportLevelText[]>([]);
  drafts = $state<Record<string, string>>({});
  // The part and level being saved or cleared, so only its own buttons wait.
  saving = $state<string | null>(null);

  readonly maxText = LIMITS.REPORT_LEVEL_TEXT_MAX;

  // The parts of the kind of report shown: when words are for one subject, only the parts that are about a subject.
  get parts(): ReportTextPart[] {
    return REPORT_TEXT_PARTS[this.kind].filter((part) => this.subjectId === null || part.perSubject);
  }

  async load() {
    this.status = LoadStatus.LOADING;
    const [texts, subjects] = await Promise.all([fetchLevelTexts(this.kind), this.subjects.length === 0 ? fetchTextSubjects() : Promise.resolve(null)]);
    if (texts.status === LoadStatus.OK) {
      this.items = texts.data;
      this.#fill();
    }
    if (subjects?.status === LoadStatus.OK) this.subjects = subjects.data;
    this.status = texts.status;
  }

  #fill() {
    this.drafts = Object.fromEntries(this.items.filter((item) => item.subject_id === this.subjectId).map((item) => [keyOf(item.field, item.level), item.text]));
  }

  async pickKind(kind: ReportTextKind) {
    if (kind === this.kind) return;
    this.kind = kind;
    this.subjectId = null;
    await this.load();
  }

  pickSubject(subjectId: string | null) {
    this.subjectId = subjectId;
    this.#fill();
  }

  placeOf(field: ReportTextField, level: number): TextPlace {
    return { kind: this.kind, field, level, subjectId: this.subjectId };
  }

  of(field: ReportTextField, level: number): ClassReportLevelText | undefined {
    return this.items.find((item) => item.field === field && item.level === level && item.subject_id === this.subjectId);
  }

  // The words for every subject, shown under a subject so the teacher sees what is used where they wrote nothing.
  general(field: ReportTextField, level: number): ClassReportLevelText | undefined {
    return this.subjectId === null ? undefined : this.items.find((item) => item.field === field && item.level === level && item.subject_id === null);
  }

  draft(field: ReportTextField, level: number): string {
    return this.drafts[keyOf(field, level)] ?? "";
  }

  setDraft(field: ReportTextField, level: number, text: string) {
    this.drafts[keyOf(field, level)] = text;
  }

  // Save is on when the words are written within the limit and differ from the saved ones.
  canSave(field: ReportTextField, level: number): boolean {
    const text = this.draft(field, level).trim();
    return this.saving === null && classReportTextInput.safeParse(text).success && text !== this.of(field, level)?.text;
  }

  // Clear is on for a part that has a saved text.
  canClear(field: ReportTextField, level: number): boolean {
    return this.saving === null && this.of(field, level) !== undefined;
  }

  async save(field: ReportTextField, level: number) {
    if (!this.canSave(field, level)) return;
    this.saving = keyOf(field, level);
    const result = await saveLevelText(this.placeOf(field, level), this.draft(field, level).trim(), this.of(field, level)?.version);
    this.saving = null;
    await this.#settle(result);
  }

  async clear(field: ReportTextField, level: number) {
    if (!this.canClear(field, level)) return;
    this.saving = keyOf(field, level);
    const result = await clearLevelText(this.placeOf(field, level));
    this.saving = null;
    await this.#settle(result);
  }

  isSaving(field: ReportTextField, level: number): boolean {
    return this.saving === keyOf(field, level);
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
