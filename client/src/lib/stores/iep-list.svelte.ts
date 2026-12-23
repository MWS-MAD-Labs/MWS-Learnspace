import { fetchIepStudents } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepQuery } from "#lib/constants/api.ts";
import { ALL_PLAN_STATUSES, type IepPlanStatus } from "#lib/constants/iep.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import type { IepList } from "#lib/validation/iep.ts";

// State of /iep: the students a person may reach, filtered by the state of the plan and paged by the server.
export class IepListState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<IepList | null>(null);
  search = $state("");
  filter = $state<IepPlanStatus | typeof ALL_PLAN_STATUSES>(ALL_PLAN_STATUSES);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchIepStudents({
      [IepQuery.PLAN_STATUS]: this.filter === ALL_PLAN_STATUSES ? "" : this.filter,
      [IepQuery.SEARCH]: this.search.trim(),
      [IepQuery.PAGE]: String(this.page),
      [IepQuery.SIZE]: this.pageSize,
    });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.status = LoadStatus.OK;
  }

  setFilter(filter: IepPlanStatus | typeof ALL_PLAN_STATUSES) {
    this.filter = filter;
    this.page = 1;
    return this.load();
  }

  setSearch(value: string) {
    this.search = value;
  }

  runSearch() {
    this.page = 1;
    return this.load();
  }

  clearSearch() {
    this.search = "";
    return this.runSearch();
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
