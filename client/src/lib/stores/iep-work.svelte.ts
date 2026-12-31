import { fetchIepWork } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { AttentionKey } from "#lib/constants/attention.ts";
import { workAttention } from "#lib/utils/attention.ts";
import type { IepWork } from "#lib/validation/iep.ts";
import { attention } from "./attention.svelte.ts";

// The weekly work of an SE teacher on the Dashboard. It has its own state, so a failure here never hides the rest of the page.
export class IepWorkState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<IepWork | null>(null);
  #request = 0;

  // How many students are left out of the list because the server sends only so many.
  readonly hidden = $derived(this.data ? Math.max(0, this.data.total - this.data.items.length) : 0);

  async load() {
    const request = ++this.#request;
    // The list stays on screen while a newer answer is on its way.
    if (this.data === null) this.status = LoadStatus.LOADING;
    const result = await fetchIepWork();
    if (request !== this.#request) return;
    if (result.status === LoadStatus.OK) {
      this.data = result.data;
      this.status = LoadStatus.OK;
      // What the page learned is what the menu shows.
      attention.set(AttentionKey.IEP_WORK, workAttention(result.data));
    } else {
      this.status = result.status;
    }
  }

  reload() {
    return this.load();
  }
}
