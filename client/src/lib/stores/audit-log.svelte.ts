import { fetchClasses } from "#lib/api/academic-api.ts";
import { fetchAttendanceAudit } from "#lib/api/attendance-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { AttendanceChangeKind } from "#lib/constants/attendance.ts";
import { AuditText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { ALL_CLASSES, auditFilterProblem, auditFiltersChanged, auditParams, auditSlice, defaultAuditFilters, type AuditFilters } from "#lib/utils/audit.ts";
import type { SchoolClass } from "#lib/validation/academic.ts";
import type { AttendanceAudit, AttendanceAuditItem } from "#lib/validation/attendance.ts";
import { schoolToday } from "./attendance-day.svelte.ts";

// State of /audit: every attendance submit and correction, filtered and paged by the server.
export class AuditLogState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  message = $state<string | null>(null);
  data = $state<AttendanceAudit | null>(null);
  filters = $state<AuditFilters>(defaultAuditFilters(schoolToday()));
  // What is typed in Changed By. It joins the filters only on Apply, so each key is not a request.
  changedByInput = $state("");
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  classes = $state<SchoolClass[]>([]);
  details = $state<AttendanceAuditItem | null>(null);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);
  readonly changed = $derived(auditFiltersChanged(this.filters, schoolToday()) || this.changedByInput !== "");
  readonly classOptions = $derived([
    { value: ALL_CLASSES, label: AuditText.ALL_CLASSES },
    ...this.classes.map((klass) => ({ value: klass.id, label: klass.name })),
  ]);
  readonly maxChangedBy = LIMITS.EMAIL_MAX;

  async load() {
    this.status = LoadStatus.LOADING;
    // The class list only fills the filter; if it fails the log still works, for every class.
    const [classes] = await Promise.all([fetchClasses(), this.#fetch()]);
    if (classes.status === LoadStatus.OK) this.classes = classes.data;
  }

  // Answers that arrive after a newer filter are dropped, so a slow reply never replaces a newer one.
  async #fetch() {
    const problem = auditFilterProblem(this.filters);
    const request = ++this.#request;
    if (problem) {
      this.data = null;
      this.message = problem;
      this.status = LoadStatus.INVALID;
      return;
    }
    this.status = LoadStatus.LOADING;
    const result = await fetchAttendanceAudit(auditParams(this.filters, this.page, Number(this.pageSize)));
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.message = null;
    this.status = LoadStatus.OK;
  }

  // Any filter change goes back to the first page.
  #filter(change: Partial<AuditFilters>) {
    this.filters = { ...this.filters, ...change };
    this.page = 1;
    return this.#fetch();
  }

  setFrom(from: string) {
    return this.#filter({ from });
  }

  setTo(to: string) {
    return this.#filter({ to });
  }

  setClass(classId: string) {
    return this.#filter({ classId });
  }

  setKind(kind: AttendanceChangeKind) {
    return this.#filter({ kind });
  }

  setChangedBy(value: string) {
    this.changedByInput = value.slice(0, LIMITS.EMAIL_MAX);
  }

  applyChangedBy() {
    return this.#filter({ changedBy: this.changedByInput.trim() });
  }

  reset() {
    this.changedByInput = "";
    this.filters = defaultAuditFilters(schoolToday());
    this.page = 1;
    return this.#fetch();
  }

  goTo(page: number) {
    this.page = page;
    return this.#fetch();
  }

  setPageSize(size: PageSize) {
    this.pageSize = size;
    this.page = 1;
    return this.#fetch();
  }

  reload() {
    return this.#fetch();
  }

  openDetails(item: AttendanceAuditItem) {
    this.details = item;
  }

  closeDetails() {
    this.details = null;
  }
}
