import { fetchWaitingReports } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { waitingRow } from "#lib/utils/waiting-reports.ts";
import type { WaitingReport } from "#lib/validation/class-report.ts";

// The reports of every month that wait for the person. The list is not shown while it is empty or cannot be read: the page below stands on its own.
export class WaitingReportsState {
  items = $state.raw<WaitingReport[]>([]);
  readonly rows = $derived(this.items.map(waitingRow));

  async load() {
    const result = await fetchWaitingReports();
    if (result.status === LoadStatus.OK) this.items = result.data;
  }
}
