import { fetchGradeSetup, mergeSubject, saveGradeSubjects, saveReviewChain } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { REVIEW_STAGE_ORDER, ReviewChainText, ReviewStage } from "#lib/constants/class-narrative.ts";
import { ReportScale, ReportSubjectsText } from "#lib/constants/class-report.ts";
import { Baseline } from "#lib/stores/baseline.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import type { GradeSetup } from "#lib/validation/class-report.ts";

// /report-subjects: the subjects of one grade at a time, each with the scale it is marked on.
export class ReportSubjectsAdminState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  setup = $state<GradeSetup | null>(null);
  gradeId = $state("");
  // subject id -> scale, for the subjects that are in the report of the grade.
  chosen = $state<Record<string, ReportScale>>({});
  saving = $state(false);
  // The subject that is being merged away, and the one it goes into.
  mergeFrom = $state<{ id: string; name: string } | null>(null);
  mergeInto = $state("");
  merging = $state(false);
  mergeRefusal = $state<string | null>(null);
  refusal = $state<string | null>(null);
  // The stages the unit of the grade uses to review a narrative, and whether that is being saved.
  stages = $state<ReviewStage[]>([ReviewStage.COORDINATOR]);
  savingChain = $state(false);
  readonly #baseline = new Baseline(() => this.chosen);
  readonly #chainBaseline = new Baseline(() => this.stages);

  readonly grade = $derived(this.setup?.grades.find((row) => row.id === this.gradeId) ?? null);
  // The subjects of the grade are Central's: they are shown, and only their scale is chosen.
  get fromCentral() {
    return this.grade?.from_central ?? false;
  }

  // The subjects shown for the grade: its own when Central lists them, else every one that can be chosen.
  get shown() {
    const all = this.setup?.subjects ?? [];
    return this.fromCentral ? all.filter((row) => row.id in this.chosen) : all;
  }

  // The unit of the chosen grade, whose chain is set here.
  get unit() {
    const id = this.grade?.unit?.id;
    return id ? (this.setup?.units.find((row) => row.id === id) ?? null) : null;
  }

  get chainDirty() {
    return this.unit !== null && this.#chainBaseline.dirty;
  }

  // The coordinator starts every chain and stays; the others are on or off, always in the order of the stages.
  toggleStage(stage: ReviewStage, on: boolean) {
    if (stage === ReviewStage.COORDINATOR) return;
    this.stages = REVIEW_STAGE_ORDER.filter((row) => row === ReviewStage.COORDINATOR || (row === stage ? on : this.stages.includes(row)));
  }

  async saveChain() {
    const unit = this.unit;
    if (!unit || !this.chainDirty || this.savingChain) return;
    this.savingChain = true;
    const result = await saveReviewChain(unit.id, this.stages);
    this.savingChain = false;
    if (result.status !== LoadStatus.OK) return void toast.error("message" in result ? result.message : ReviewChainText.FAILED);
    toast.success(ReviewChainText.SAVED);
    await this.load();
  }

  // Something differs from what is saved, so the bar that saves is shown.
  get dirty() {
    return this.grade !== null && this.#baseline.dirty;
  }

  // The subjects it can go into: every other one.
  get mergeTargets() {
    return (this.setup?.subjects ?? []).filter((row) => row.id !== this.mergeFrom?.id);
  }

  // Said back before it is done, naming both.
  get mergeSentence() {
    const target = this.mergeTargets.find((row) => row.id === this.mergeInto);
    return this.mergeFrom && target ? `${this.mergeFrom.name} ${ReportSubjectsText.MERGE_INTO_WORD} ${target.name}. ${ReportSubjectsText.MERGE_WARNING}` : ReportSubjectsText.MERGE_PICK;
  }

  get canMerge() {
    return this.mergeFrom !== null && this.mergeInto !== "" && !this.merging;
  }

  startMerge(subject: { id: string; name: string }) {
    this.mergeFrom = subject;
    this.mergeInto = "";
    this.mergeRefusal = null;
  }

  cancelMerge() {
    this.mergeFrom = null;
  }

  async merge() {
    if (!this.canMerge || !this.mergeFrom) return;
    this.merging = true;
    this.mergeRefusal = null;
    const result = await mergeSubject(this.mergeFrom.id, this.mergeInto);
    this.merging = false;
    if (result.status !== LoadStatus.OK) {
      this.mergeRefusal = "message" in result ? result.message : ReportSubjectsText.MERGE_FAILED;
      return;
    }
    this.mergeFrom = null;
    toast.success(ReportSubjectsText.MERGED);
    await this.load();
  }

  get canSave() {
    return this.grade !== null && !this.saving && this.#baseline.dirty;
  }

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchGradeSetup();
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.setup = result.data;
    this.status = LoadStatus.OK;
    this.pick(this.gradeId && result.data.grades.some((row) => row.id === this.gradeId) ? this.gradeId : (result.data.grades[0]?.id ?? ""));
  }

  pick(gradeId: string) {
    this.gradeId = gradeId;
    this.chosen = Object.fromEntries((this.setup?.grades.find((row) => row.id === gradeId)?.subjects ?? []).map((row) => [row.id, row.scale]));
    this.#baseline.reset();
    this.stages = [...(this.unit?.stages ?? [ReviewStage.COORDINATOR])];
    this.#chainBaseline.reset();
    this.refusal = null;
  }

  toggle(subjectId: string, on: boolean) {
    const next = { ...this.chosen };
    if (on) next[subjectId] = ReportScale.BEGINNER;
    else delete next[subjectId];
    this.chosen = next;
  }

  setScale(subjectId: string, scale: ReportScale) {
    this.chosen = { ...this.chosen, [subjectId]: scale };
  }

  async save() {
    if (!this.canSave || !this.setup) return;
    this.saving = true;
    this.refusal = null;
    const result = await saveGradeSubjects(this.gradeId, { subjects: Object.entries(this.chosen).map(([subject_id, scale]) => ({ subject_id, scale })) });
    this.saving = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = "message" in result ? result.message : ReportSubjectsText.SAVE_FAILED;
      return;
    }
    toast.success(ReportSubjectsText.SAVED);
    await this.load();
  }
}
