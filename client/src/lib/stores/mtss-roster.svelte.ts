import { fetchMtssStudents } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssQuery } from "#lib/constants/api.ts";
import { ALL, MtssStudentSort, MtssStudentStatus } from "#lib/constants/mtss.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import { orderOf } from "#lib/utils/mtss.ts";
import { nextSort, type SortState } from "#lib/utils/table.ts";
import type { MtssStudentList } from "#lib/validation/mtss.ts";
import type { Gender } from "#lib/constants/academic.ts";

// State of the student list: the students a person reaches, filtered, sorted by NIS, and paged by the server. A class is
// either fixed by the page or picked by the person.
export class MtssRosterState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<MtssStudentList | null>(null);
  search = $state("");
  genderFilter = $state<Gender | typeof ALL>(ALL);
  statusFilter = $state<MtssStudentStatus>(MtssStudentStatus.ACTIVE);
  classFilter = $state<string>(ALL);
  sort = $state<SortState>(null);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  #request = 0;
  #fixedClass: () => string | null;

  constructor(fixedClass: () => string | null = () => null) {
    this.#fixedClass = fixedClass;
  }

  // The class the list is for, none for all the classes of the person.
  get classId(): string | null {
    return this.#fixedClass() ?? (this.classFilter === ALL ? null : this.classFilter);
  }

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);
  readonly filtered = $derived(this.search.trim() !== "" || this.genderFilter !== ALL || this.statusFilter !== MtssStudentStatus.ACTIVE);

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchMtssStudents({
      [MtssQuery.CLASS_ID]: this.classId ?? "",
      [MtssQuery.SEARCH]: this.search.trim(),
      [MtssQuery.GENDER]: this.genderFilter === ALL ? "" : this.genderFilter,
      [MtssQuery.STATUS]: this.statusFilter,
      [MtssQuery.SORT]: this.sort ? MtssStudentSort.NIS : "",
      [MtssQuery.ORDER]: this.sort ? orderOf(this.sort) : "",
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

  #reload() {
    this.page = 1;
    return this.load();
  }

  setGender(value: Gender | typeof ALL) {
    this.genderFilter = value;
    return this.#reload();
  }

  setStatus(value: MtssStudentStatus) {
    this.statusFilter = value;
    return this.#reload();
  }

  setClass(value: string) {
    this.classFilter = value;
    return this.#reload();
  }

  setSearch(value: string) {
    this.search = value;
  }

  runSearch() {
    return this.#reload();
  }

  clearSearch() {
    this.search = "";
    return this.#reload();
  }

  toggleSort(key: string) {
    this.sort = nextSort(this.sort, key);
    return this.#reload();
  }

  goTo(page: number) {
    this.page = page;
    return this.load();
  }

  setPageSize(size: PageSize) {
    this.pageSize = size;
    return this.#reload();
  }
}
