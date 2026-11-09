import { fetchReportQueue } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepReportQueue, IepReviewStage, type IepReportType } from "#lib/constants/iep.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import type { IepReportList } from "#lib/validation/iep-report.ts";

// Stands for "every type" in the type select, which works with text values.
export const ALL_REPORT_TYPES = "ALL";

// State of the review queue: the reports waiting for one stage of review, filtered and paged by the server.
export class IepReportQueueState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<IepReportList | null>(null);
  stage = $state<IepReviewStage>(IepReviewStage.COORDINATOR);
  queue = $state<IepReportQueue>(IepReportQueue.AWAITING);
  type = $state<IepReportType | typeof ALL_REPORT_TYPES>(ALL_REPORT_TYPES);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);

  constructor(stage: IepReviewStage) {
    this.stage = stage;
  }

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchReportQueue({
      [IepReportQuery.STAGE]: this.stage,
      [IepReportQuery.QUEUE]: this.queue,
      [IepReportQuery.REPORT_TYPE]: this.type === ALL_REPORT_TYPES ? "" : this.type,
      [IepReportQuery.PAGE]: String(this.page),
      [IepReportQuery.SIZE]: this.pageSize,
    });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.status = LoadStatus.OK;
  }

  #reset() {
    this.page = 1;
    return this.load();
  }

  setStage(stage: IepReviewStage) {
    this.stage = stage;
    return this.#reset();
  }

  setQueue(queue: IepReportQueue) {
    this.queue = queue;
    return this.#reset();
  }

  setType(type: IepReportType | typeof ALL_REPORT_TYPES) {
    this.type = type;
    return this.#reset();
  }

  goTo(page: number) {
    this.page = page;
    return this.load();
  }

  setPageSize(size: PageSize) {
    this.pageSize = size;
    return this.#reset();
  }
}
