import {
  fetchDirectoryStudents,
  fetchDirectoryTeachers,
} from "#lib/api/directory-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { DirectoryQuery } from "#lib/constants/api.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import type {
  DirectoryStudentList,
  DirectoryTeacherList,
} from "#lib/validation/directory.ts";

export class DirectoryStudentState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<DirectoryStudentList | null>(null);
  search = $state("");
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  #request = 0;
  readonly slice = $derived(
    this.data ? auditSlice(this.data.paging, this.data.items.length) : null,
  );

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchDirectoryStudents({
      [DirectoryQuery.SEARCH]: this.search.trim(),
      [DirectoryQuery.PAGE]: String(this.page),
      [DirectoryQuery.SIZE]: this.pageSize,
    });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK)
      return void (this.status = result.status);
    this.data = result.data;
    this.status = LoadStatus.OK;
  }
  setSearch(value: string) {
    this.search = value;
    this.page = 1;
  }
  submitSearch() {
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

export class DirectoryTeacherState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<DirectoryTeacherList | null>(null);
  search = $state("");
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  #request = 0;
  readonly slice = $derived(
    this.data ? auditSlice(this.data.paging, this.data.items.length) : null,
  );

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchDirectoryTeachers({
      [DirectoryQuery.SEARCH]: this.search.trim(),
      [DirectoryQuery.PAGE]: String(this.page),
      [DirectoryQuery.SIZE]: this.pageSize,
    });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK)
      return void (this.status = result.status);
    this.data = result.data;
    this.status = LoadStatus.OK;
  }
  setSearch(value: string) {
    this.search = value;
    this.page = 1;
  }
  submitSearch() {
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
