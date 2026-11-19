import { fetchMtssClass } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { MtssClassDetail } from "#lib/validation/mtss.ts";

// One class with the teachers registered in it, read again when another class is asked for.
export class MtssClassState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<MtssClassDetail | null>(null);
  #request = 0;

  async load(id: string) {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchMtssClass(id);
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.data = null;
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.status = LoadStatus.OK;
  }
}
