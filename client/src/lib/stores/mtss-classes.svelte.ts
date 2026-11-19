import { fetchMtssClasses } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssQuery } from "#lib/constants/api.ts";
import { DEFAULT_PAGE_SIZE, PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import type { MtssClassList } from "#lib/validation/mtss.ts";

// State of the class list: the classes a person may open, searched by name and paged by the server.
export class MtssClassesState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<MtssClassList | null>(null);
  search = $state("");
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);
  readonly filtered = $derived(this.search.trim() !== "");

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchMtssClasses({
      [MtssQuery.SEARCH]: this.search.trim(),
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
