import { fetchObservationAudit } from "#lib/api/observation-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { OBSERVATION_AUDIT_ALL, ObservationAction } from "#lib/constants/observation.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditFilterProblem, auditSlice } from "#lib/utils/audit.ts";
import {
  defaultObservationAuditFilters,
  observationAuditFiltersChanged,
  observationAuditParams,
  type ObservationAuditFilters,
} from "#lib/utils/observation-audit.ts";
import type { ObservationAudit } from "#lib/validation/observation.ts";
import { schoolToday } from "./attendance-day.svelte.ts";

// State of /observation-audit: every step and every read of observation answers, filtered and paged by the server.
export class ObservationAuditState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  message = $state<string | null>(null);
  data = $state<ObservationAudit | null>(null);
  filters = $state<ObservationAuditFilters>(defaultObservationAuditFilters(schoolToday()));
  // What is typed in Changed By. It joins the filters only on Apply, so each key is not a request.
  changedByInput = $state("");
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);
  readonly changed = $derived(observationAuditFiltersChanged(this.filters, schoolToday()) || this.changedByInput !== "");
  readonly maxChangedBy = LIMITS.EMAIL_MAX;
  readonly today = schoolToday();

  // Answers that arrive after a newer filter are dropped, so a slow reply never replaces a newer one.
  async load() {
    const problem = auditFilterProblem(this.filters);
    const request = ++this.#request;
    if (problem) {
      this.data = null;
      this.message = problem;
      this.status = LoadStatus.INVALID;
      return;
    }
    this.status = LoadStatus.LOADING;
    const result = await fetchObservationAudit(observationAuditParams(this.filters, this.page, Number(this.pageSize)));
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
  #filter(change: Partial<ObservationAuditFilters>) {
    this.filters = { ...this.filters, ...change };
    this.page = 1;
    return this.load();
  }

  setFrom(from: string) {
    return this.#filter({ from });
  }

  setTo(to: string) {
    return this.#filter({ to });
  }

  setAction(action: ObservationAction | typeof OBSERVATION_AUDIT_ALL) {
    return this.#filter({ action });
  }

  setChangedBy(value: string) {
    this.changedByInput = value.slice(0, LIMITS.EMAIL_MAX);
  }

  applyChangedBy() {
    return this.#filter({ changedBy: this.changedByInput.trim() });
  }

  reset() {
    this.changedByInput = "";
    this.filters = defaultObservationAuditFilters(schoolToday());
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
