import { createStrategy, fetchFocusAreas, fetchStrategyCatalog, setStrategyActive, updateStrategy } from "#lib/api/mtss-api.ts";
import type { ChangeResult } from "#lib/api/change-result.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssQuery } from "#lib/constants/api.ts";
import { StrategyCatalogText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { ALL, CatalogShow, type MtssTier } from "#lib/constants/mtss.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import { emptyStrategyForm, hasStrategyErrors, strategyBody, strategyChanged, strategyFormErrors, strategyFormFrom, type StrategyForm } from "#lib/utils/mtss-strategy-catalog.ts";
import type { MtssFocusArea, MtssStrategyCatalog } from "#lib/validation/mtss.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

type Page = { items: MtssStrategyCatalog[]; paging: { page: number; size: number; total: number; total_pages: number } };

// State of the strategies of the catalog: the list as the manager searches, filters and pages it, and the form that adds one or changes one.
export class MtssStrategyCatalogState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<Page | null>(null);
  areas = $state<MtssFocusArea[]>([]);
  query = $state("");
  areaFilter = $state<string>(ALL);
  tierFilter = $state<MtssTier | typeof ALL>(ALL);
  show = $state<CatalogShow>(CatalogShow.ACTIVE);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  form = $state<StrategyForm | null>(null);
  editing = $state<MtssStrategyCatalog | null>(null);
  saving = $state(false);
  refusal = $state<string | null>(null);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);
  readonly filtered = $derived(this.query.trim() !== "" || this.areaFilter !== ALL || this.tierFilter !== ALL || this.show !== CatalogShow.ACTIVE);
  readonly errors = $derived(this.form ? strategyFormErrors(this.form) : {});
  // A mistake that was typed is pointed at; what is only missing waits.
  readonly visibleErrors = $derived({ ...(this.errors.duration ? { duration: this.errors.duration } : {}), ...(this.errors.tags ? { tags: this.errors.tags } : {}) });
  readonly canSave = $derived(this.form !== null && !hasStrategyErrors(this.errors) && (this.editing === null || strategyChanged(this.form, this.editing)) && !this.saving);

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const [list, areas] = await Promise.all([
      fetchStrategyCatalog({
        [MtssQuery.FOCUS_AREA_ID]: this.areaFilter === ALL ? "" : this.areaFilter,
        [MtssQuery.TIER]: this.tierFilter === ALL ? "" : this.tierFilter,
        [MtssQuery.IS_ACTIVE]: this.show,
        [MtssQuery.SEARCH]: this.query.trim(),
        [MtssQuery.PAGE]: String(this.page),
        [MtssQuery.SIZE]: this.pageSize,
      }),
      this.areas.length === 0 ? fetchFocusAreas() : Promise.resolve(null),
    ]);
    if (request !== this.#request) return;
    if (list.status !== LoadStatus.OK) {
      this.status = list.status;
      return;
    }
    this.data = list.data;
    if (areas && areas.status === LoadStatus.OK) this.areas = areas.data;
    this.status = LoadStatus.OK;
  }

  #reload() {
    this.page = 1;
    return this.load();
  }

  search(query = this.query) {
    this.query = query.slice(0, LIMITS.MTSS_SEARCH_MAX);
    return this.#reload();
  }

  setArea(value: string) {
    this.areaFilter = value;
    return this.#reload();
  }

  setTier(value: MtssTier | typeof ALL) {
    this.tierFilter = value;
    return this.#reload();
  }

  setShow(value: CatalogShow) {
    this.show = value;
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

  openAdd() {
    this.editing = null;
    this.form = emptyStrategyForm();
    this.refusal = null;
  }

  openEdit(strategy: MtssStrategyCatalog) {
    this.editing = strategy;
    this.form = strategyFormFrom(strategy);
    this.refusal = null;
  }

  close() {
    this.form = null;
    this.editing = null;
    this.refusal = null;
  }

  set(patch: Partial<StrategyForm>) {
    if (this.form === null) return;
    this.form = { ...this.form, ...patch };
    this.refusal = null;
  }

  async #run(call: () => Promise<ChangeResult<unknown>>, done: StrategyCatalogText): Promise<boolean> {
    this.saving = true;
    const result = await call();
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(done);
        this.close();
        await this.load();
        return true;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        return false;
      default:
        this.refusal = null;
        toast.error(StrategyCatalogText.FAILED);
        return false;
    }
  }

  async save(): Promise<boolean> {
    if (!this.canSave || this.form === null) return false;
    const body = strategyBody(this.form);
    if (body === null) return false;
    const editing = this.editing;
    return this.#run(() => (editing ? updateStrategy(editing.id, { ...body, expected_version: editing.version }) : createStrategy(body)), StrategyCatalogText.STORED);
  }

  async retire(strategy: MtssStrategyCatalog): Promise<boolean> {
    const sure = await confirm.ask({ title: StrategyCatalogText.RETIRE_TITLE, message: `${strategy.name}. ${StrategyCatalogText.RETIRE_MESSAGE}`, confirmLabel: StrategyCatalogText.RETIRE });
    if (!sure) return false;
    return this.#run(() => setStrategyActive(strategy.id, { is_active: false, expected_version: strategy.version }), StrategyCatalogText.RETIRED_DONE);
  }

  restore(strategy: MtssStrategyCatalog): Promise<boolean> {
    return this.#run(() => setStrategyActive(strategy.id, { is_active: true, expected_version: strategy.version }), StrategyCatalogText.RESTORED_DONE);
  }
}
