import { fetchGradeSetup, saveGradeSubjects } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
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
  refusal = $state<string | null>(null);
  readonly #baseline = new Baseline(() => this.chosen);

  readonly grade = $derived(this.setup?.grades.find((row) => row.id === this.gradeId) ?? null);
  // Something differs from what is saved, so the bar that saves is shown.
  get dirty() {
    return this.grade !== null && this.#baseline.dirty;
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
