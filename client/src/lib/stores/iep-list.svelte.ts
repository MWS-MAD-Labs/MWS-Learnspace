import { AttentionKey } from "#lib/constants/attention.ts";
import { attention } from "./attention.svelte.ts";
import { fetchIepQueueCounts, fetchIepStudents, setIepReadiness } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepQuery } from "#lib/constants/api.ts";
import { IepListText, IepText, ToastMessage } from "#lib/constants/copy.ts";
import { ALL_PLAN_STATUSES, IepQueue, IepReadiness, type IepPlanStatus } from "#lib/constants/iep.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import type { IepList, IepQueueCounts, IepStudent } from "#lib/validation/iep.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// State of /iep: the students a person may reach, filtered by the state of the plan and paged by the server.
export class IepListState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<IepList | null>(null);
  filter = $state<IepPlanStatus | typeof ALL_PLAN_STATUSES>(ALL_PLAN_STATUSES);
  // The list of students that is shown: everyone, those to mark ready, or those with a report waiting for the caller.
  queue = $state<IepQueue>(IepQueue.ALL);
  // How many each list holds, for the tabs; null until asked for or when the person has no such lists.
  counts = $state<IepQueueCounts | null>(null);
  // A coordinator or a director has the tabs and so the counts.
  showCounts = false;
  // The student whose plan is being marked ready.
  marking = $state<string | null>(null);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchIepStudents({
      [IepQuery.PLAN_STATUS]: this.filter === ALL_PLAN_STATUSES ? "" : this.filter,
      [IepQuery.QUEUE]: this.queue === IepQueue.ALL ? "" : this.queue,
      [IepQuery.PAGE]: String(this.page),
      [IepQuery.SIZE]: this.pageSize,
    });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.status = LoadStatus.OK;
  }

  setFilter(filter: IepPlanStatus | typeof ALL_PLAN_STATUSES) {
    this.filter = filter;
    this.page = 1;
    return this.load();
  }

  setQueue(queue: IepQueue) {
    this.queue = queue;
    this.page = 1;
    return this.load();
  }

  async loadCounts() {
    if (!this.showCounts) return;
    const result = await fetchIepQueueCounts();
    if (result.status !== LoadStatus.OK) return;
    this.counts = result.data;
    attention.set(AttentionKey.IEP, result.data.attention);
  }

  // Marks a plan ready from the list, after asking, with the version the list was read at.
  async markReady(item: IepStudent) {
    if (this.marking !== null || !item.plan) return;
    const sure = await confirm.ask({ title: IepListText.MARK_READY_TITLE, message: `${item.student.full_name}. ${IepListText.MARK_READY_MESSAGE}`, confirmLabel: IepText.MARK_READY });
    if (!sure) return;
    this.marking = item.student.id;
    const result = await setIepReadiness(item.plan.id, { expected_version: item.plan_version, readiness: IepReadiness.READY });
    this.marking = null;
    if (result.status === LoadStatus.OK) toast.success(IepText.READY_MARKED);
    else if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message);
    else if (result.status !== LoadStatus.REDIRECTING) toast.error(ToastMessage.FAILED);
    await Promise.all([this.load(), this.loadCounts()]);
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
