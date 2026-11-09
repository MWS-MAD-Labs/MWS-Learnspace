import { goto } from "$app/navigation";
import { cancelObservation, fetchObservations } from "#lib/api/observation-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ObservationQuery } from "#lib/constants/api.ts";
import { ObservationText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { ObservationStatus } from "#lib/constants/observation.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import type { ObservationAssignment, ObservationList } from "#lib/validation/observation.ts";
import { observationRoute, studentObservationsRoute } from "#lib/constants/routes.ts";
import { toast } from "./toast.svelte.ts";

export const ALL_STATUSES = "ALL";

// State of /observations: assignments filtered by status and paged by the server, and the cancel dialog.
export class ObservationListState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<ObservationList | null>(null);
  filter = $state<ObservationStatus | typeof ALL_STATUSES>(ALL_STATUSES);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  cancelling = $state<ObservationAssignment | null>(null);
  reason = $state("");
  reasonTouched = $state(false);
  saving = $state(false);
  refusal = $state<string | null>(null);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);
  readonly reasonError = $derived(this.reasonTouched && this.reason.trim() === "" ? ObservationText.REASON_REQUIRED : undefined);
  readonly canCancel = $derived(this.reason.trim() !== "" && !this.saving);
  readonly maxReason = LIMITS.OBSERVATION_CANCEL_REASON_MAX;

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchObservations({
      [ObservationQuery.STATUS]: this.filter === ALL_STATUSES ? "" : this.filter,
      [ObservationQuery.PAGE]: String(this.page),
      [ObservationQuery.SIZE]: this.pageSize,
    });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.status = LoadStatus.OK;
  }

  setFilter(filter: ObservationStatus | typeof ALL_STATUSES) {
    this.filter = filter;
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

  openDetail(item: ObservationAssignment) {
    return goto(observationRoute(item.id));
  }

  openHistory(item: ObservationAssignment) {
    return goto(studentObservationsRoute(item.student.id));
  }

  openCancel(item: ObservationAssignment) {
    this.cancelling = item;
    this.reason = "";
    this.reasonTouched = false;
    this.refusal = null;
  }

  closeCancel() {
    this.cancelling = null;
  }

  setReason(value: string) {
    this.reason = value.slice(0, LIMITS.OBSERVATION_CANCEL_REASON_MAX);
    this.reasonTouched = true;
    this.refusal = null;
  }

  async confirmCancel() {
    const target = this.cancelling;
    this.reasonTouched = true;
    if (!target || this.reason.trim() === "") return;
    this.saving = true;
    const result = await cancelObservation(target.id, this.reason.trim());
    this.saving = false;

    switch (result.status) {
      case LoadStatus.OK:
        this.cancelling = null;
        toast.success(ObservationText.CANCELLED);
        await this.load();
        return;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        return;
      case LoadStatus.REDIRECTING:
        return;
      case LoadStatus.FORBIDDEN:
      case LoadStatus.NOT_FOUND:
        this.cancelling = null;
        await this.load();
        return;
      default:
        toast.error(ToastMessage.FAILED);
    }
  }
}
