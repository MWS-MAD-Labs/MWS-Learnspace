import { fetchFocusAreas, fetchInterventionOptions, fetchInterventions } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssQuery } from "#lib/constants/api.ts";
import { ALL, MtssInterventionStatus, type MtssTier } from "#lib/constants/mtss.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import type { MtssFocusArea, MtssInterventionList, MtssInterventionOptions } from "#lib/validation/mtss.ts";

// State of the Interventions tab of a class: its interventions filtered by focus area, tier and status and paged by the server,
// the focus areas for the filter, and whether the person may start one in this class.
export class MtssInterventionsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<MtssInterventionList | null>(null);
  focusAreas = $state<MtssFocusArea[]>([]);
  options = $state<MtssInterventionOptions | null>(null);
  // How many interventions of the whole class are in each status, for the tiles above the table. Null until read.
  counts = $state<Record<MtssInterventionStatus, number> | null>(null);
  areaFilter = $state<string>(ALL);
  tierFilter = $state<MtssTier | typeof ALL>(ALL);
  statusFilter = $state<MtssInterventionStatus | typeof ALL>(ALL);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  readonly classId: string;
  #request = 0;

  constructor(classId: string) {
    this.classId = classId;
  }

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);
  readonly filtered = $derived(this.areaFilter !== ALL || this.tierFilter !== ALL || this.statusFilter !== ALL);
  // Start Intervention is offered only to someone the server lets start one for at least one focus area of the class.
  readonly canStart = $derived((this.options?.areas.length ?? 0) > 0);

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchInterventions({
      [MtssQuery.CLASS_ID]: this.classId,
      [MtssQuery.FOCUS_AREA_ID]: this.areaFilter === ALL ? "" : this.areaFilter,
      [MtssQuery.TIER]: this.tierFilter === ALL ? "" : this.tierFilter,
      [MtssQuery.STATUS]: this.statusFilter === ALL ? "" : this.statusFilter,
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

  // What the filters and the Start button need, read once. A failure here only leaves them out.
  async loadSupport() {
    const [areas, options] = await Promise.all([fetchFocusAreas(), fetchInterventionOptions(this.classId)]);
    if (areas.status === LoadStatus.OK) this.focusAreas = areas.data;
    if (options.status === LoadStatus.OK) this.options = options.data;
    await this.loadCounts();
  }

  async loadCounts() {
    const statuses = Object.values(MtssInterventionStatus);
    const results = await Promise.all(
      statuses.map((status) => fetchInterventions({ [MtssQuery.CLASS_ID]: this.classId, [MtssQuery.STATUS]: status, [MtssQuery.PAGE]: "1", [MtssQuery.SIZE]: DEFAULT_PAGE_SIZE })),
    );
    if (results.some((result) => result.status !== LoadStatus.OK)) return;
    this.counts = Object.fromEntries(statuses.map((status, index) => [status, (results[index] as { data: MtssInterventionList }).data.paging.total])) as Record<MtssInterventionStatus, number>;
  }

  #reload() {
    this.page = 1;
    return this.load();
  }

  setArea(value: string) {
    this.areaFilter = value;
    return this.#reload();
  }

  setTier(value: MtssTier | typeof ALL) {
    this.tierFilter = value;
    return this.#reload();
  }

  setStatus(value: MtssInterventionStatus | typeof ALL) {
    this.statusFilter = value;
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
