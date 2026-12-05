import { fetchIepOverview } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { overviewTiles } from "#lib/utils/iep-overview.ts";
import type { IepOverview } from "#lib/validation/iep.ts";

// The overview of all the students of the SE teacher, for the semester that holds today.
export class IepOverviewState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<IepOverview | null>(null);
  readonly tiles = $derived(this.data ? overviewTiles(this.data) : []);

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchIepOverview();
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.status = LoadStatus.OK;
  }
}
