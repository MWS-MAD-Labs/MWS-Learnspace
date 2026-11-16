import { fetchReportQueue } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { ALL_REPORT_TYPES, IepReportType, IepReviewQueue, IepReviewStage } from "#lib/constants/iep.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import type { IepReportList } from "#lib/validation/iep-report.ts";

type TypeFilter = IepReportType | typeof ALL_REPORT_TYPES;

// The reports a reviewer works through, across the students of their unit: those waiting for them, sent back, approved, or all that
// were sent. The stage is the review the person does; someone who holds both may switch between them.
export class IepReviewQueueState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<IepReportList | null>(null);
  queue = $state<IepReviewQueue>(IepReviewQueue.AWAITING);
  type = $state<TypeFilter>(ALL_REPORT_TYPES);
  stage = $state<IepReviewStage>(IepReviewStage.COORDINATOR);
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

  setQueue(queue: IepReviewQueue) {
    this.queue = queue;
    this.page = 1;
    return this.load();
  }

  setType(type: TypeFilter) {
    this.type = type;
    this.page = 1;
    return this.load();
  }

  // The director has no weekly reports, so a type that no longer exists goes back to all.
  setStage(stage: IepReviewStage) {
    this.stage = stage;
    if (stage === IepReviewStage.DIRECTOR && this.type === IepReportType.WEEKLY) this.type = ALL_REPORT_TYPES;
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
