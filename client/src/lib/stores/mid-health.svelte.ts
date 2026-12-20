import { refreshMidHealth } from "#lib/api/class-report-api.ts";
import type { ChangeResult } from "#lib/api/change-result.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MidHealthText } from "#lib/constants/class-report.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import type { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import type { MidStudentReport } from "#lib/validation/mid-report.ts";

// Central owns health. Learnspace only lets the homeroom take a fresh snapshot while the report is a draft.
export class MidHealthState {
  busy = $state(false);

  constructor(private readonly document: MidDocumentState) {}

  get health() {
    return this.document.student?.health ?? null;
  }

  get canRefresh(): boolean {
    return !!this.health?.can_refresh;
  }

  // Replaces what the report keeps, so it asks first.
  async refresh() {
    if (!this.canRefresh || this.busy) return;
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
