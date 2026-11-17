import { addMtssStrategy, fetchMtssStrategies, setMtssStrategyActive, updateMtssStrategy } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssQuery } from "#lib/constants/api.ts";
import { MtssText, ToastMessage } from "#lib/constants/copy.ts";
import { ALL, MtssActiveFilter, type MtssTier } from "#lib/constants/mtss.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import { emptyStrategyForm, hasErrors, strategyBody, strategyFormErrors, toStrategyForm, type StrategyForm } from "#lib/utils/mtss.ts";
import type { MtssStrategy, MtssStrategyList } from "#lib/validation/mtss.ts";
import { Baseline } from "./baseline.svelte.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// State of the Strategies view: the library, its filters, and the form that adds or changes a strategy.
export class MtssStrategiesState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<MtssStrategyList | null>(null);
  tier = $state<MtssTier | typeof ALL>(ALL);
  active = $state<MtssActiveFilter>(MtssActiveFilter.TRUE);
  search = $state("");
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  // The strategy being read, and the form that adds (editing null) or changes one.
  viewing = $state<MtssStrategy | null>(null);
  form = $state<StrategyForm | null>(null);
  editing = $state<MtssStrategy | null>(null);
  touched = $state(false);
  saving = $state(false);
  refusal = $state<string | null>(null);
  busy = $state<string | null>(null);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);
  readonly filtered = $derived(this.tier !== ALL || this.active !== MtssActiveFilter.TRUE || this.search.trim() !== "");
  readonly errors = $derived(this.form ? strategyFormErrors(this.form) : {});
  readonly #baseline = new Baseline(() => this.form);
  // Saving needs a form that is whole, and for a change, something changed.
  readonly canSave = $derived(this.form !== null && !hasErrors(this.errors) && !this.saving && (this.editing === null || this.#baseline.dirty));

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchMtssStrategies({
      [MtssQuery.TIER]: this.tier === ALL ? "" : this.tier,
      [MtssQuery.IS_ACTIVE]: this.active,
      [MtssQuery.SEARCH]: this.search.trim(),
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

  setTier(value: MtssTier | typeof ALL) {
    this.tier = value;
    this.page = 1;
    return this.load();
  }

  setActive(value: MtssActiveFilter) {
    this.active = value;
    this.page = 1;
    return this.load();
  }

  setSearch(value: string) {
    this.search = value;
  }

  runSearch() {
    this.page = 1;
    return this.load();
  }

  clearSearch() {
    this.search = "";
    return this.runSearch();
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

  view(strategy: MtssStrategy) {
    this.viewing = strategy;
  }

  closeView() {
    this.viewing = null;
  }

  openAdd() {
    this.editing = null;
    this.form = emptyStrategyForm();
    this.#opened();
  }

  openEdit(strategy: MtssStrategy) {
    this.editing = strategy;
    this.form = toStrategyForm(strategy);
    this.#opened();
  }

  #opened() {
    this.#baseline.reset();
    this.touched = false;
    this.refusal = null;
  }

  closeForm() {
    if (this.saving) return;
    this.form = null;
    this.editing = null;
    this.refusal = null;
  }

  // One field of the form. Any change clears a refusal of the server, which was about the earlier text.
  set<K extends keyof StrategyForm>(field: K, value: StrategyForm[K]) {
    if (!this.form) return;
    this.form = { ...this.form, [field]: value };
    this.touched = true;
    this.refusal = null;
  }

  async save() {
    const form = this.form;
    if (!form) return;
    this.touched = true;
    if (!this.canSave) return;
    this.saving = true;
    const body = strategyBody(form);
    const editing = this.editing;
    const result = editing ? await updateMtssStrategy(editing.id, { ...body, expected_version: editing.version }) : await addMtssStrategy(body);
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        this.form = null;
        this.editing = null;
        toast.success(editing ? MtssText.STRATEGY_SAVED : MtssText.STRATEGY_ADDED);
        await this.load();
        return;
      case LoadStatus.INVALID:
        this.refusal = result.message;
        return;
      case LoadStatus.CONFLICT:
        // Changed since it was read: the reason is shown and the list is read again for the next try.
        this.refusal = result.message;
        await this.load();
        return;
      case LoadStatus.NOT_FOUND:
        this.form = null;
        await this.load();
        return;
      case LoadStatus.REDIRECTING:
        return;
      default:
        toast.error(ToastMessage.FAILED);
    }
  }

  // Retires a strategy, or brings it back, after asking.
  async toggleActive(strategy: MtssStrategy) {
    if (this.busy !== null) return;
    const retiring = strategy.is_active;
    const sure = await confirm.ask({
      title: retiring ? MtssText.RETIRE_TITLE : MtssText.REACTIVATE_TITLE,
      message: `${strategy.name}. ${retiring ? MtssText.RETIRE_MESSAGE : MtssText.REACTIVATE_MESSAGE}`,
      confirmLabel: retiring ? MtssText.RETIRE : MtssText.REACTIVATE,
    });
    if (!sure) return;
    this.busy = strategy.id;
    const result = await setMtssStrategyActive(strategy.id, { is_active: !retiring, expected_version: strategy.version });
    this.busy = null;
    if (result.status === LoadStatus.OK) toast.success(retiring ? MtssText.STRATEGY_RETIRED : MtssText.STRATEGY_REACTIVATED);
    else if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message);
    else if (result.status !== LoadStatus.REDIRECTING) toast.error(ToastMessage.FAILED);
    await this.load();
  }
}
