import { fetchObservationSummary } from "#lib/api/observation-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { summaryIsEmpty, summaryNote, summaryRows, summaryTiles } from "#lib/utils/observation-summary.ts";
import type { ObservationSummary } from "#lib/validation/observation.ts";

// The coordinator's block on the Dashboard. It has its own state, so a failure here never hides the rest of the page.
export class ObservationSummaryState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<ObservationSummary | null>(null);
  #request = 0;

  readonly tiles = $derived(this.data ? summaryTiles(this.data) : []);
  readonly rows = $derived(this.data ? summaryRows(this.data) : []);
  readonly note = $derived(this.data ? summaryNote(this.data) : "");
  readonly empty = $derived(this.data !== null && summaryIsEmpty(this.data));

  async load() {
    const request = ++this.#request;
    // The numbers stay on screen while a newer answer is on its way.
    if (this.data === null) this.status = LoadStatus.LOADING;
    const result = await fetchObservationSummary();
    if (request !== this.#request) return;
    if (result.status === LoadStatus.OK) {
      this.data = result.data;
      this.status = LoadStatus.OK;
    } else {
      this.status = result.status;
    }
  }

  reload() {
    return this.load();
  }
}
