import type { ChangeResult } from "#lib/api/change-result.ts";
import { clearLevelText, fetchLevelTexts, fetchTextSubjects, saveLevelText, type TextPlace, type TextSubject } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { LevelTextText, REPORT_TEXT_PARTS, ReportTextKind, type ReportTextField, type ReportTextPart } from "#lib/constants/class-report.ts";
import { ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { classReportTextInput, type ClassReportLevelText } from "#lib/validation/class-report.ts";
import { confirm } from "./confirm.svelte.ts";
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
  // null: the words for every grade of the subject.
  gradeId = $state<string | null>(null);
  subjects = $state<TextSubject[]>([]);
  items = $state<ClassReportLevelText[]>([]);
  drafts = $state<Record<string, string>>({});
  // Saving or clearing: the buttons wait.
  saving = $state(false);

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
    this.drafts = Object.fromEntries(this.items.filter((item) => item.subject_id === this.subjectId && item.grade_id === this.gradeId).map((item) => [keyOf(item.field, item.level), item.text]));
  }

  // Changing the kind of report or the subject loads other words, so words that were typed and not saved are asked about first.
  async #mayLeave(): Promise<boolean> {
    return !this.dirty || (await confirm.ask({ title: LevelTextText.DISCARD_TITLE, message: LevelTextText.DISCARD_MESSAGE, confirmLabel: LevelTextText.DISCARD }));
  }

  async pickKind(kind: ReportTextKind) {
    if (kind === this.kind || !(await this.#mayLeave())) return;
    this.kind = kind;
    this.subjectId = null;
    this.gradeId = null;
    await this.load();
  }

  // The grades the teacher writes the subject in: words may be for one of them.
  get gradesOfSubject(): { id: string; name: string }[] {
    return this.subjects.find((subject) => subject.id === this.subjectId)?.grades ?? [];
  }

  async pickSubject(subjectId: string | null) {
    if (subjectId === this.subjectId || !(await this.#mayLeave())) return;
    this.subjectId = subjectId;
    this.gradeId = null;
    this.#fill();
  }

  async pickGrade(gradeId: string | null) {
    if (gradeId === this.gradeId || !(await this.#mayLeave())) return;
    this.gradeId = gradeId;
    this.#fill();
  }

  placeOf(field: ReportTextField, level: number): TextPlace {
    return { kind: this.kind, field, level, subjectId: this.subjectId, gradeId: this.gradeId };
  }

  of(field: ReportTextField, level: number): ClassReportLevelText | undefined {
    return this.items.find((item) => item.field === field && item.level === level && item.subject_id === this.subjectId && item.grade_id === this.gradeId);
  }

  // What is used where nothing was written for this subject (and grade): the words for the subject in every grade, or for every subject. Shown under the card.
  general(field: ReportTextField, level: number): { text: string; label: string } | undefined {
    if (this.subjectId === null) return undefined;
    const same = this.items.filter((item) => item.field === field && item.level === level);
    const wide = this.gradeId === null ? undefined : same.find((item) => item.subject_id === this.subjectId && item.grade_id === null);
    if (wide) return { text: wide.text, label: LevelTextText.FOR_ALL_GRADES };
    const all = same.find((item) => item.subject_id === null);
    return all ? { text: all.text, label: LevelTextText.FOR_ALL } : undefined;
  }

  draft(field: ReportTextField, level: number): string {
    return this.drafts[keyOf(field, level)] ?? "";
  }

  setDraft(field: ReportTextField, level: number, text: string) {
    this.drafts[keyOf(field, level)] = text;
  }

  // The cards whose words are written within the limit and differ from the saved ones: what Save sends.
  get dirtyCards(): { field: ReportTextField; level: number }[] {
    return this.parts.flatMap((part) =>
      (part.leveled ? REPORT_LEVELS_OF_TEXT : ([0] as const)).flatMap((level) => {
        const text = this.draft(part.field, level).trim();
        return classReportTextInput.safeParse(text).success && text !== this.of(part.field, level)?.text ? [{ field: part.field, level }] : [];
      }),
    );
  }

  // Something was changed and not saved: the bar of the page shows.
  get dirty(): boolean {
    return this.dirtyCards.length > 0;
  }

  get canSaveAll(): boolean {
    return !this.saving && this.dirty;
  }

  // Clear is on for a part that has a saved text.
  canClear(field: ReportTextField, level: number): boolean {
    return !this.saving && this.of(field, level) !== undefined;
  }

  // Every changed card is saved, one after the other, each with its own version. The ones that did not go keep what was typed in them.
  async saveAll() {
    if (!this.canSaveAll) return;
    const cards = this.dirtyCards;
    this.saving = true;
    const failed: { field: ReportTextField; level: number; text: string }[] = [];
    let message: string | null = null;
    for (const card of cards) {
      const text = this.draft(card.field, card.level).trim();
      const result = await saveLevelText(this.placeOf(card.field, card.level), text, this.of(card.field, card.level)?.version);
      if (result.status === LoadStatus.OK) continue;
      if (result.status === LoadStatus.REDIRECTING) {
        this.saving = false;
        return;
      }
      failed.push({ ...card, text });
      message ??= "message" in result ? result.message : ToastMessage.FAILED;
    }
    await this.load();
    for (const card of failed) this.setDraft(card.field, card.level, card.text);
    this.saving = false;
    if (failed.length === 0) toast.success(cards.length === 1 ? LevelTextText.SAVED : `${cards.length} ${LevelTextText.SAVED_MANY}`);
    else toast.error(`${cards.length - failed.length} ${LevelTextText.SAVED_COUNT}, ${failed.length} ${LevelTextText.FAILED_COUNT}: ${message}`);
  }

  // Back to the saved words, everywhere.
  discard() {
    this.#fill();
  }

  async clear(field: ReportTextField, level: number) {
    if (!this.canClear(field, level)) return;
    this.saving = true;
    const result = await clearLevelText(this.placeOf(field, level));
    this.saving = false;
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
