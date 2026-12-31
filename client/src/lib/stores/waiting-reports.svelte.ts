import { fetchWaitingReports } from "#lib/api/class-report-api.ts";
import { fetchWaitingIepReports } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { AttentionKey } from "#lib/constants/attention.ts";
import { waitingIepRow, waitingRow } from "#lib/utils/waiting-reports.ts";
import type { WaitingReport } from "#lib/validation/class-report.ts";
import type { WaitingIepReport } from "#lib/validation/iep-report-tracker.ts";
import { attention } from "./attention.svelte.ts";

// The reports of every month that wait for the person, of the classes, of the IEP or both. The list is not shown while it is empty or cannot be read: the
// page below stands on its own.
export class WaitingReportsState {
  readonly #of: { classes: boolean; iep: boolean };
  items = $state.raw<WaitingReport[]>([]);
  iepItems = $state.raw<WaitingIepReport[]>([]);
  // The longest waiting first, whatever kind it is.
  readonly rows = $derived([...this.items.map(waitingRow), ...this.iepItems.map(waitingIepRow)].sort((left, right) => left.since.localeCompare(right.since)));

  constructor(of: { classes: boolean; iep: boolean }) {
    this.#of = of;
  }

  async load() {
    await Promise.all([this.#of.classes ? this.#loadClasses() : null, this.#of.iep ? this.#loadIep() : null]);
  }

  async #loadClasses() {
    const result = await fetchWaitingReports();
    if (result.status === LoadStatus.OK) this.items = result.data;
  }

  async #loadIep() {
    const result = await fetchWaitingIepReports();
    if (result.status !== LoadStatus.OK) return;
    this.iepItems = result.data;
    // What the page learned is what the menu shows.
    attention.set(AttentionKey.IEP_REPORTS, result.data.length);
  }
}
