import { acknowledgeGuardianReport, fetchGuardianReport } from "#lib/api/guardian-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { GuardianText } from "#lib/constants/copy.ts";
import type { GuardianReport } from "#lib/validation/guardian.ts";
import { guardianSession } from "./guardian-session.svelte.ts";
import { toast } from "./toast.svelte.ts";

export class GuardianReportState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  report = $state<GuardianReport | null>(null);
  saving = $state(false);

  constructor(readonly id: string) {}

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchGuardianReport(this.id);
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
    const result = await acknowledgeGuardianReport(this.id);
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
