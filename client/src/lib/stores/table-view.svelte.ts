import { LIMITS } from "#lib/constants/limits.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { filterRows, nextSort, paginate, sortRows, type SortState } from "#lib/utils/table.ts";

type TableViewConfig<T> = {
  rows: () => readonly T[];
  searchTexts: (row: T) => string[];
  sortValue: (row: T, key: string) => string;
  initialSort?: SortState;
};

// Search, sort and paging for one table. Any change goes back to the first page.
export class TableViewState<T> {
  search = $state("");
  sort = $state<SortState>(null);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  readonly #config: TableViewConfig<T>;

  constructor(config: TableViewConfig<T>) {
    this.#config = config;
    this.sort = config.initialSort ?? null;
  }

  readonly total = $derived.by(() => this.#config.rows().length);

  // Every row, before the search and the paging.
  get all(): readonly T[] {
    return this.#config.rows();
  }

  // Every row that matches the search, sorted, before paging.
  readonly filtered = $derived.by(() => {
    const matching = filterRows(this.#config.rows(), this.search, this.#config.searchTexts);
    return sortRows(matching, this.sort, this.#config.sortValue);
  });

  readonly slice = $derived(paginate(this.filtered, this.page, Number(this.pageSize)));

  setSearch(value: string) {
    this.search = value.slice(0, LIMITS.SEARCH_MAX);
    this.page = 1;
  }

  toggleSort(key: string) {
    this.sort = nextSort(this.sort, key);
    this.page = 1;
  }

  setPageSize(size: PageSize) {
    this.pageSize = size;
    this.page = 1;
  }

  goTo(page: number) {
    this.page = page;
  }
}
