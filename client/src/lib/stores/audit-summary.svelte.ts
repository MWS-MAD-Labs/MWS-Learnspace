import { fetchAuditSummary } from "#lib/api/observation-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { weekActivity } from "#lib/utils/audit-summary.ts";
import type { AuditSummary } from "#lib/validation/observation.ts";

export class AuditSummaryState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<AuditSummary | null>(null);
  readonly activity = $derived(this.data ? weekActivity(this.data) : null);

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchAuditSummary();
    if (result.status === LoadStatus.OK) this.data = result.data;
    this.status = result.status;
  }

  reload() {
    return this.load();
  }
}
