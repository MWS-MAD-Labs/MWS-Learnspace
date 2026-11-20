import { createFocusArea, fetchFocusAreaCatalog, fetchFocusAreaOptions, setFocusAreaActive, updateFocusArea } from "#lib/api/mtss-api.ts";
import type { ChangeResult } from "#lib/api/change-result.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { TeacherRole } from "#lib/constants/academic.ts";
import { FocusAreaText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { CatalogShow } from "#lib/constants/mtss.ts";
import { emptyFocusAreaForm, emptyRule, focusAreaBody, focusAreaChanged, focusAreaErrors, focusAreaFormFrom, hasFocusAreaErrors, type FocusAreaForm, type RuleForm } from "#lib/utils/mtss-catalog.ts";
import type { MtssFocusAreaCatalog, MtssFocusAreaOptions } from "#lib/validation/mtss.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// State of the focus areas of the catalog: the list as the manager filters it, and the form that adds one or changes one.
export class MtssFocusAreasState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  areas = $state<MtssFocusAreaCatalog[]>([]);
  show = $state<CatalogShow>(CatalogShow.ACTIVE);
  options = $state<MtssFocusAreaOptions | null>(null);
  // The form is open while it holds a value; the area being changed is kept for its version.
  form = $state<FocusAreaForm | null>(null);
  editing = $state<MtssFocusAreaCatalog | null>(null);
  saving = $state(false);
  refusal = $state<string | null>(null);
  #request = 0;

  readonly errors = $derived(this.form ? focusAreaErrors(this.form) : { rules: {} });
  readonly canSave = $derived(this.form !== null && !hasFocusAreaErrors(this.errors) && (this.editing === null || focusAreaChanged(this.form, this.editing)) && !this.saving);
  readonly canAddRule = $derived((this.form?.rules.length ?? 0) < LIMITS.MTSS_FOCUS_AREA_RULES_MAX);

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchFocusAreaCatalog(this.show);
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.areas = result.data;
    this.status = LoadStatus.OK;
  }

  setShow(show: CatalogShow) {
    this.show = show;
    return this.load();
  }

  // The subjects and job positions a rule may name, read once when the form is first opened.
  async #loadOptions() {
    if (this.options !== null) return;
    const result = await fetchFocusAreaOptions();
    if (result.status === LoadStatus.OK) this.options = result.data;
  }

  openAdd() {
    this.editing = null;
    this.form = emptyFocusAreaForm();
    this.refusal = null;
    void this.#loadOptions();
  }

  openEdit(area: MtssFocusAreaCatalog) {
    this.editing = area;
    this.form = focusAreaFormFrom(area);
    this.refusal = null;
    void this.#loadOptions();
  }

  close() {
    this.form = null;
    this.editing = null;
    this.refusal = null;
  }

  #set(patch: Partial<FocusAreaForm>) {
    if (this.form === null) return;
    this.form = { ...this.form, ...patch };
    this.refusal = null;
  }

  setName(name: string) {
    this.#set({ name: name.slice(0, LIMITS.MTSS_FOCUS_AREA_NAME_MAX) });
  }

  setUniversal(is_universal: boolean) {
    this.#set({ is_universal });
  }

  addRule() {
    if (this.form === null || !this.canAddRule) return;
    this.#set({ rules: [...this.form.rules, emptyRule()] });
  }

  removeRule(index: number) {
    if (this.form === null) return;
    this.#set({ rules: this.form.rules.filter((_, at) => at !== index) });
  }

  setRule(index: number, patch: Partial<RuleForm>) {
    if (this.form === null) return;
    this.#set({ rules: this.form.rules.map((rule, at) => (at === index ? { ...rule, ...patch } : rule)) });
  }

  setRole(index: number, role: TeacherRole | "") {
    this.setRule(index, { role });
  }

  async #run(call: () => Promise<ChangeResult<unknown>>, done: FocusAreaText): Promise<boolean> {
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
        toast.error(FocusAreaText.FAILED);
        return false;
    }
  }

  async save(): Promise<boolean> {
    if (!this.canSave || this.form === null) return false;
    const body = focusAreaBody(this.form);
    const editing = this.editing;
    return this.#run(() => (editing ? updateFocusArea(editing.id, { ...body, expected_version: editing.version }) : createFocusArea(body)), FocusAreaText.STORED);
  }

  // Retiring pulls an area out of use, so it asks first; restoring does not.
  async retire(area: MtssFocusAreaCatalog): Promise<boolean> {
    const sure = await confirm.ask({ title: FocusAreaText.RETIRE_TITLE, message: `${area.name}. ${FocusAreaText.RETIRE_MESSAGE}`, confirmLabel: FocusAreaText.RETIRE });
    if (!sure) return false;
    return this.#run(() => setFocusAreaActive(area.id, { is_active: false, expected_version: area.version }), FocusAreaText.RETIRED_DONE);
  }

  restore(area: MtssFocusAreaCatalog): Promise<boolean> {
    return this.#run(() => setFocusAreaActive(area.id, { is_active: true, expected_version: area.version }), FocusAreaText.RESTORED_DONE);
  }
}
