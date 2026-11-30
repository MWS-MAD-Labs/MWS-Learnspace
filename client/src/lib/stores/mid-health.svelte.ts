import { saveMidHealth } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MidReportText } from "#lib/constants/class-report.ts";
import { Baseline } from "#lib/stores/baseline.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import type { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";

// The health of one student in the Mid Semester report: what the homeroom teacher says is written in place and saved; the measures, days away and vaccines
// are read only.
export class MidHealthState {
  editing = $state(false);
  saving = $state(false);
  refusal = $state<string | null>(null);
  info = $state("");
  diet = $state("");
  readonly #baseline = new Baseline(() => ({ info: this.info, diet: this.diet }));

  constructor(private readonly document: MidDocumentState) {}

  get health() {
    return this.document.student?.health ?? null;
  }

  get canEdit() {
    return (this.health?.can_write ?? false) && !this.editing && this.document.editing === null;
  }

  get canSave() {
    return this.editing && !this.saving && this.#baseline.dirty;
  }

  edit() {
    const health = this.health;
    if (!health) return;
    this.info = health.health_info;
    this.diet = health.dietary_habits;
    this.refusal = null;
    this.editing = true;
    this.#baseline.reset();
  }

  cancel() {
    this.editing = false;
    this.refusal = null;
  }

  async save() {
    const health = this.health;
    if (!health || !this.canSave) return;
    this.saving = true;
    this.refusal = null;
    const doc = this.document;
    const result = await saveMidHealth(doc.classId, doc.semesterId, doc.studentId, { expected_version: health.version, health_info: this.info, dietary_habits: this.diet });
    this.saving = false;
    if (result.status === LoadStatus.OK) {
      doc.applyStudent(result.data);
      toast.success(MidReportText.SAVED);
      this.editing = false;
      return;
    }
    this.refusal = result.status === LoadStatus.CONFLICT ? MidReportText.CONFLICT : ("message" in result ? result.message : MidReportText.SAVE_FAILED);
  }
}
