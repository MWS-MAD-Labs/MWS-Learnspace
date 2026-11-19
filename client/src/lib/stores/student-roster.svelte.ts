import type { RosterSource } from "#lib/api/roster-api.ts";
import { LoadStatus, type Gender } from "#lib/constants/academic.ts";
import { RosterQuery } from "#lib/constants/api.ts";
import { ALL, StudentSort, StudentStatus } from "#lib/constants/roster.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import { orderOf } from "#lib/utils/roster.ts";
import { nextSort, type SortState } from "#lib/utils/table.ts";
import type { RosterList } from "#lib/validation/roster.ts";

// State of a student list: the students of a class, or of every class a person reaches in MTSS, filtered, sorted by NIS and
// paged by the server. In MTSS a class can be picked to narrow it.
export class StudentRosterState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<RosterList | null>(null);
  search = $state("");
  genderFilter = $state<Gender | typeof ALL>(ALL);
  statusFilter = $state<StudentStatus>(StudentStatus.ACTIVE);
  classFilter = $state<string>(ALL);
  sort = $state<SortState>(null);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  #request = 0;
  #source: RosterSource;
  #fixedClass: () => string | null;

  // `fixedClass` is the class an MTSS list is narrowed to without the person picking it. A class list needs none: its source
  // already belongs to the class.
  constructor(source: RosterSource, fixedClass: () => string | null = () => null) {
    this.#source = source;
    this.#fixedClass = fixedClass;
  }

  // The class sent along, none for the whole source.
  get classId(): string | null {
    return this.#fixedClass() ?? (this.classFilter === ALL ? null : this.classFilter);
  }

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);
  readonly filtered = $derived(this.search.trim() !== "" || this.genderFilter !== ALL || this.statusFilter !== StudentStatus.ACTIVE);

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await this.#source({
      [RosterQuery.CLASS_ID]: this.classId ?? "",
      [RosterQuery.SEARCH]: this.search.trim(),
      [RosterQuery.GENDER]: this.genderFilter === ALL ? "" : this.genderFilter,
      [RosterQuery.STATUS]: this.statusFilter,
      [RosterQuery.SORT]: this.sort ? StudentSort.NIS : "",
      [RosterQuery.ORDER]: this.sort ? orderOf(this.sort) : "",
      [RosterQuery.PAGE]: String(this.page),
      [RosterQuery.SIZE]: this.pageSize,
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

  setStatus(value: StudentStatus) {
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
