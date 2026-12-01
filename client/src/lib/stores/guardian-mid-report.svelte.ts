import { acknowledgeGuardianMidReport, fetchGuardianMidReport } from "#lib/api/guardian-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { GuardianText } from "#lib/constants/copy.ts";
import type { GuardianMidReport } from "#lib/validation/guardian.ts";
import { guardianSession } from "./guardian-session.svelte.ts";
import { toast } from "./toast.svelte.ts";

// The Mid Semester report of the class of a child, as the guardian opens it.
export class GuardianMidReportState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  report = $state<GuardianMidReport | null>(null);
  saving = $state(false);

  constructor(
    readonly id: string,
    readonly kind: PeriodKind = PeriodKind.MID_SEMESTER,
  ) {}

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchGuardianMidReport(this.id, this.kind);
    if (result.status === LoadStatus.OK) {
      this.report = result.data;
      this.status = LoadStatus.OK;
    } else if (result.status === LoadStatus.REDIRECTING) {
      guardianSession.ended();
    } else if (result.status === LoadStatus.FORBIDDEN) {
      void guardianSession.closed();
    } else {
      this.status = result.status;
    }
  }

  async markAsRead() {
    this.saving = true;
    const result = await acknowledgeGuardianMidReport(this.id, this.kind);
    this.saving = false;
    if (result.status === LoadStatus.OK) {
      this.report = result.data;
      toast.success(GuardianText.MARKED_READ);
    } else if (result.status === LoadStatus.REDIRECTING) {
      guardianSession.ended();
    } else if (result.status === LoadStatus.FORBIDDEN) {
      void guardianSession.closed();
    } else {
      toast.error(GuardianText.MARK_FAILED);
    }
  }
}
