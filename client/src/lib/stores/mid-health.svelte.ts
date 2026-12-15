import { refreshMidHealth, saveMidHealth } from "#lib/api/class-report-api.ts";
import type { ChangeResult } from "#lib/api/change-result.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MidHealthText } from "#lib/constants/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Baseline } from "#lib/stores/baseline.svelte.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import type { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { healthDraftOf, healthDraftValid, measureOf, type HealthDraft } from "#lib/utils/mid-health.ts";
import type { MidStudentReport } from "#lib/validation/mid-report.ts";

// The health the report keeps for the student: the homeroom teacher changes it in a dialog, or takes it again from Central, while the report is a draft.
export class MidHealthState {
  open = $state(false);
  busy = $state(false);
  draft = $state<HealthDraft>({ height: "", weight: "", health_info: "", dietary_habits: "", vaccines: [] });
  readonly #baseline = new Baseline(() => this.draft);

  constructor(private readonly document: MidDocumentState) {}

  get health() {
    return this.document.student?.health ?? null;
  }

  get canWrite(): boolean {
    return !!this.health?.can_write;
  }

  get canSave(): boolean {
    return this.canWrite && !this.busy && this.#baseline.dirty && healthDraftValid(this.draft);
  }

  edit() {
    if (!this.health || !this.canWrite) return;
    this.draft = healthDraftOf(this.health);
    this.#baseline.reset();
    this.open = true;
  }

  close() {
    this.open = false;
  }

  setVaccine(type: string, received: boolean) {
    this.draft.vaccines = this.draft.vaccines.map((vaccine) => (vaccine.vaccine_type === type ? { ...vaccine, received } : vaccine));
  }

  async save() {
    if (!this.canSave || !this.health) return;
    this.busy = true;
    const result = await saveMidHealth(
      this.document.classId,
      this.document.semesterId,
      this.document.studentId,
      { expected_version: this.health.version, height_cm: measureOf(this.draft.height, LIMITS.HEALTH_HEIGHT_CM_MAX), weight_kg: measureOf(this.draft.weight, LIMITS.HEALTH_WEIGHT_KG_MAX), vaccines: this.draft.vaccines, health_info: this.draft.health_info.trim(), dietary_habits: this.draft.dietary_habits.trim() },
      this.document.kind,
    );
    this.busy = false;
    if (this.#settle(result, MidHealthText.SAVED)) this.open = false;
  }

  // Replaces what the report keeps, so it asks first.
  async refresh() {
    if (!this.canWrite || this.busy) return;
    if (!(await confirm.ask({ title: MidHealthText.REFRESH_TITLE, message: MidHealthText.REFRESH_MESSAGE, confirmLabel: MidHealthText.REFRESH }))) return;
    this.busy = true;
    const result = await refreshMidHealth(this.document.classId, this.document.semesterId, this.document.studentId, this.document.kind);
    this.busy = false;
    this.#settle(result, MidHealthText.REFRESHED);
  }

  #settle(result: ChangeResult<MidStudentReport>, done: string): boolean {
    if (result.status === LoadStatus.OK) {
      this.document.applyStudent(result.data);
      toast.success(done);
      return true;
    }
    toast.error("message" in result && result.message ? result.message : MidHealthText.FAILED);
    if (result.status === LoadStatus.CONFLICT) void this.document.load();
    return false;
  }
}
