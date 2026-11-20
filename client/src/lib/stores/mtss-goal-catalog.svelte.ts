import { createGoalTemplate, fetchFocusAreas, fetchGoalCatalog, setGoalTemplateActive, updateGoalTemplate } from "#lib/api/mtss-api.ts";
import type { ChangeResult } from "#lib/api/change-result.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssQuery } from "#lib/constants/api.ts";
import { GoalCatalogText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { ALL, CatalogShow, MtssProgressMode, type MtssCriterion, type MtssDirection, type MtssTier } from "#lib/constants/mtss.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import { emptyGoalForm, goalBody, goalChanged, goalFormErrors, goalFormFrom, hasGoalErrors, type GoalForm } from "#lib/utils/mtss-goal-catalog.ts";
import type { MtssFocusArea, MtssGoalTemplate } from "#lib/validation/mtss.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

type Page = { items: MtssGoalTemplate[]; paging: { page: number; size: number; total: number; total_pages: number } };

// State of the goals of the catalog: the list as the manager filters and pages it, and the form that adds a goal or changes one.
export class MtssGoalCatalogState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<Page | null>(null);
  areas = $state<MtssFocusArea[]>([]);
  areaFilter = $state<string>(ALL);
  tierFilter = $state<MtssTier | typeof ALL>(ALL);
  show = $state<CatalogShow>(CatalogShow.ACTIVE);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  form = $state<GoalForm | null>(null);
  editing = $state<MtssGoalTemplate | null>(null);
  saving = $state(false);
  refusal = $state<string | null>(null);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);
  readonly filtered = $derived(this.areaFilter !== ALL || this.tierFilter !== ALL || this.show !== CatalogShow.ACTIVE);
  readonly errors = $derived(this.form ? goalFormErrors(this.form) : {});
  readonly canSave = $derived(this.form !== null && !hasGoalErrors(this.errors) && (this.editing === null || goalChanged(this.form, this.editing)) && !this.saving);
  // What a goal may be counted by follows how it is measured.
  readonly quantitative = $derived(this.form?.mode === MtssProgressMode.QUANTITATIVE);

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const [list, areas] = await Promise.all([
      fetchGoalCatalog({
        [MtssQuery.FOCUS_AREA_ID]: this.areaFilter === ALL ? "" : this.areaFilter,
        [MtssQuery.TIER]: this.tierFilter === ALL ? "" : this.tierFilter,
        [MtssQuery.IS_ACTIVE]: this.show,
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
    this.form = emptyGoalForm();
    this.refusal = null;
  }

  openEdit(goal: MtssGoalTemplate) {
    this.editing = goal;
    this.form = goalFormFrom(goal);
    this.refusal = null;
  }

  close() {
    this.form = null;
    this.editing = null;
    this.refusal = null;
  }

  #set(patch: Partial<GoalForm>) {
    if (this.form === null) return;
    this.form = { ...this.form, ...patch };
    this.refusal = null;
  }

  setFocusArea(focus_area_id: string) {
    this.#set({ focus_area_id });
  }

  setTiers(tiers: MtssTier[]) {
    this.#set({ tiers });
  }

  setTitle(title: string) {
    this.#set({ title: title.slice(0, LIMITS.MTSS_GOAL_TITLE_MAX) });
  }

  // Another way of measuring takes the unit, the direction and the criteria of the first with it, since none of them fits the other.
  setMode(mode: MtssProgressMode) {
    if (this.form?.mode === mode) return;
    this.#set({ mode, unit: "", direction: null, criteria: [] });
  }

  setUnit(unit: string) {
    this.#set({ unit: unit.slice(0, LIMITS.MTSS_UNIT_MAX) });
  }

  setDirection(direction: MtssDirection) {
    this.#set({ direction });
  }

  setCriteria(criteria: MtssCriterion[]) {
    this.#set({ criteria });
  }

  async #run(call: () => Promise<ChangeResult<unknown>>, done: GoalCatalogText): Promise<boolean> {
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
        toast.error(GoalCatalogText.FAILED);
        return false;
    }
  }

  async save(): Promise<boolean> {
    if (!this.canSave || this.form === null) return false;
    const body = goalBody(this.form);
    if (body === null) return false;
    const editing = this.editing;
    return this.#run(() => (editing ? updateGoalTemplate(editing.id, { ...body, expected_version: editing.version }) : createGoalTemplate(body)), GoalCatalogText.STORED);
  }

  async retire(goal: MtssGoalTemplate): Promise<boolean> {
    const sure = await confirm.ask({ title: GoalCatalogText.RETIRE_TITLE, message: `${goal.title}. ${GoalCatalogText.RETIRE_MESSAGE}`, confirmLabel: GoalCatalogText.RETIRE });
    if (!sure) return false;
    return this.#run(() => setGoalTemplateActive(goal.id, { is_active: false, expected_version: goal.version }), GoalCatalogText.RETIRED_DONE);
  }

  restore(goal: MtssGoalTemplate): Promise<boolean> {
    return this.#run(() => setGoalTemplateActive(goal.id, { is_active: true, expected_version: goal.version }), GoalCatalogText.RESTORED_DONE);
  }
}
