import { fetchClassReportQueue } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ClassReportQueueQuery } from "#lib/constants/api.ts";
import { ClassReportQueue, ClassReportQueueStage } from "#lib/constants/class-report.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import type { ClassReportQueueList } from "#lib/validation/class-report.ts";

// The monthly reports of the classes a reviewer works through: those waiting for them, sent back, approved, or all that were sent.
// The stage is the review the person does; someone who holds both may switch between them.
export class ClassReportQueueState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<ClassReportQueueList | null>(null);
  queue = $state<ClassReportQueue>(ClassReportQueue.AWAITING);
  stage = $state<ClassReportQueueStage>(ClassReportQueueStage.COORDINATOR);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);

  constructor(stage: ClassReportQueueStage) {
    this.stage = stage;
  }

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchClassReportQueue({
      [ClassReportQueueQuery.QUEUE]: this.queue,
      [ClassReportQueueQuery.STAGE]: this.stage,
      [ClassReportQueueQuery.PAGE]: String(this.page),
      [ClassReportQueueQuery.SIZE]: this.pageSize,
    });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.status = LoadStatus.OK;
  }

  setQueue(queue: ClassReportQueue) {
    this.queue = queue;
    this.page = 1;
    return this.load();
  }

  setStage(stage: ClassReportQueueStage) {
    this.stage = stage;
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
