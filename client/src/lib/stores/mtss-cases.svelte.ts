import { fetchMtssCases } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssQuery } from "#lib/constants/api.ts";
import { ALL, type MtssArea, type MtssCaseStatus } from "#lib/constants/mtss.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import type { MtssCaseList } from "#lib/validation/mtss.ts";

// State of the Cases view: the cases a person may reach, filtered by status and area and paged by the server.
export class MtssCasesState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<MtssCaseList | null>(null);
  statusFilter = $state<MtssCaseStatus | typeof ALL>(ALL);
  areaFilter = $state<MtssArea | typeof ALL>(ALL);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);
  readonly filtered = $derived(this.statusFilter !== ALL || this.areaFilter !== ALL);

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchMtssCases({
      [MtssQuery.STATUS]: this.statusFilter === ALL ? "" : this.statusFilter,
      [MtssQuery.AREA]: this.areaFilter === ALL ? "" : this.areaFilter,
      [MtssQuery.PAGE]: String(this.page),
      [MtssQuery.SIZE]: this.pageSize,
    });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.status = LoadStatus.OK;
  }

  setStatus(value: MtssCaseStatus | typeof ALL) {
    this.statusFilter = value;
    this.page = 1;
    return this.load();
  }

  setArea(value: MtssArea | typeof ALL) {
    this.areaFilter = value;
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
