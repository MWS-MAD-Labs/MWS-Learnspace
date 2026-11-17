import { fetchMtssDecisionQueue } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssQuery } from "#lib/constants/api.ts";
import { MtssDecisionStatus } from "#lib/constants/mtss.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import type { MtssDecisionQueue } from "#lib/validation/mtss.ts";

// State of the Decisions view of a manager: the decisions of the students of the unit, the ones that wait first.
export class MtssDecisionQueueState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<MtssDecisionQueue | null>(null);
  filter = $state<MtssDecisionStatus>(MtssDecisionStatus.PROPOSED);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchMtssDecisionQueue({ [MtssQuery.STATUS]: this.filter, [MtssQuery.PAGE]: String(this.page), [MtssQuery.SIZE]: this.pageSize });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.status = LoadStatus.OK;
  }

  setFilter(value: MtssDecisionStatus) {
    this.filter = value;
    this.page = 1;
    return this.load();
  }

  goTo(page: number) {
    this.page = page;
    return this.load();
  }

  setPageSize(size: PageSize) {
    this.pageSize = size;
    this.page = 1;
    return this.load();
  }
}
