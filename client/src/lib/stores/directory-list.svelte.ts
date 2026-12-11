import { fetchDirectoryStudents, fetchDirectoryTeachers } from "#lib/api/directory-api.ts";
import { fetchClasses } from "#lib/api/academic-api.ts";
import type { ApiResult } from "#lib/api/academic-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { DirectoryQuery } from "#lib/constants/api.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import { directoryUnitOptions } from "#lib/utils/directory.ts";
import type { DirectoryStudentList, DirectoryTeacherList } from "#lib/validation/directory.ts";

type Page = { items: unknown[]; paging: { page: number; size: number; total: number; total_pages: number } };

// One list of the directory, read a page at a time from the server: the search, the unit, and the page. The units to filter by come with the classes;
// a failed class list only leaves All Units.
class DirectoryListState<T extends Page> {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<T | null>(null);
  search = $state("");
  unit = $state("");
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  units = $state(directoryUnitOptions([]));
  #request = 0;
  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);

  constructor(private readonly fetch: (params: Partial<Record<DirectoryQuery, string>>) => Promise<ApiResult<T>>) {}

  async load() {
    if (this.units.length === 1) void this.loadUnits();
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await this.fetch({ [DirectoryQuery.SEARCH]: this.search.trim(), [DirectoryQuery.UNIT]: this.unit, [DirectoryQuery.PAGE]: String(this.page), [DirectoryQuery.SIZE]: this.pageSize });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) return void (this.status = result.status);
    this.data = result.data;
    this.status = LoadStatus.OK;
  }

  private async loadUnits() {
    const classes = await fetchClasses();
    if (classes.status === LoadStatus.OK) this.units = directoryUnitOptions(classes.data);
  }

  setSearch(value: string) {
    this.search = value;
    this.page = 1;
  }
  submitSearch() {
    return this.load();
  }
  setUnit(value: string) {
    this.unit = value;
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

export class DirectoryStudentState extends DirectoryListState<DirectoryStudentList> {
  constructor() {
    super(fetchDirectoryStudents);
  }
}

export class DirectoryTeacherState extends DirectoryListState<DirectoryTeacherList> {
  constructor() {
    super(fetchDirectoryTeachers);
  }
}
