import { fetchAcademicYears } from "#lib/api/academic-api.ts";
import { createHoliday, fetchHolidays, removeHoliday, updateHoliday } from "#lib/api/holiday-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { HolidayText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import {
  commonHolidays,
  emptyHolidayForm,
  hasHolidayErrors,
  holidayErrors,
  sortHolidays,
  toHolidayBody,
  toHolidayForm,
  type CommonHoliday,
  type HolidayForm,
} from "#lib/utils/holiday.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import type { Holiday } from "#lib/validation/holiday.ts";
import { confirm } from "./confirm.svelte.ts";
import { holidays } from "./holidays.svelte.ts";
import { toast } from "./toast.svelte.ts";
import { Baseline } from "./baseline.svelte.ts";

// State of /holidays: the list for the active year, and the form that adds or changes one.
export class HolidayAdminState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  year = $state<AcademicYear | null>(null);
  items = $state<Holiday[]>([]);
  form = $state<HolidayForm | null>(null);
  // A field shows its problem only after it was touched, so an empty form does not open full of errors.
  touched = $state({ name: false, dates: false });
  saving = $state(false);
  commonOpen = $state(false);
  commonSaving = $state(false);
  commonSelected = $state<string[]>([]);
  commonRefusal = $state<string | null>(null);
  // What the server refused, such as an overlap, shown in the form.
  refusal = $state<string | null>(null);

  readonly errors = $derived(this.form && this.year ? holidayErrors(this.form, this.year) : {});
  readonly #baseline = new Baseline(() => this.form);
  readonly canSave = $derived(this.form !== null && !hasHolidayErrors(this.errors) && !this.saving && (this.form.id === null || this.#baseline.dirty));
  readonly visibleErrors = $derived({
    name: this.touched.name ? this.errors.name : undefined,
    dates: this.touched.dates ? this.errors.dates : undefined,
  });
  readonly maxName = LIMITS.HOLIDAY_NAME_MAX;
  readonly commonItems = $derived(this.year ? commonHolidays(this.year, this.items) : []);
  readonly commonCanSave = $derived(this.commonSelected.length > 0 && !this.commonSaving);

  async load() {
    this.status = LoadStatus.LOADING;
    const [years, list] = await Promise.all([fetchAcademicYears(), fetchHolidays()]);
    if (years.status !== LoadStatus.OK) {
      this.status = years.status;
      return;
    }
    if (list.status !== LoadStatus.OK) {
      this.status = list.status;
      return;
    }
    this.year = years.data.find((year) => year.is_active) ?? null;
    if (!this.year) {
      this.status = LoadStatus.INVALID;
      return;
    }
    this.#setItems(list.data);
    this.status = LoadStatus.OK;
  }

  // The calendar the other pages use follows every change made here.
  #setItems(items: Holiday[]) {
    this.items = sortHolidays(items);
    holidays.set(this.items);
  }

  openAdd() {
    this.#open(emptyHolidayForm());
  }

  openEdit(holiday: Holiday) {
    this.#open(toHolidayForm(holiday));
  }

  openCommon() {
    this.commonOpen = true;
    this.commonSelected = this.commonItems.map((item) => item.id);
    this.commonRefusal = null;
  }

  closeCommon() {
    if (this.commonSaving) return;
    this.commonOpen = false;
    this.commonSelected = [];
    this.commonRefusal = null;
  }

  toggleCommon(id: string, checked: boolean) {
    this.commonSelected = checked
      ? [...new Set([...this.commonSelected, id])]
      : this.commonSelected.filter((item) => item !== id);
    this.commonRefusal = null;
  }

  isCommonSelected(id: string) {
    return this.commonSelected.includes(id);
  }

  async saveCommon() {
    if (!this.commonCanSave) return;
    const selected = this.commonItems.filter((item) => this.commonSelected.includes(item.id));
    const names = selected.map((item) => item.name).join(", ");
    if (!(await confirm.ask({ title: HolidayText.COMMON_SAVE_TITLE, message: `${names}: ${HolidayText.COMMON_SAVE_MESSAGE}`, confirmLabel: HolidayText.SAVE }))) return;
    this.commonSaving = true;
    this.commonRefusal = null;
    let items = this.items;
    const failed: CommonHoliday[] = [];

    for (const holiday of selected) {
      const result = await createHoliday({ name: holiday.name, start_date: holiday.date, end_date: holiday.date });
      if (result.status === LoadStatus.OK) {
        items = [...items, result.data];
        continue;
      }
      if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) {
        failed.push(holiday);
        this.commonRefusal ??= `${holiday.name}: ${result.message}`;
        continue;
      }
      if (result.status === LoadStatus.FORBIDDEN) {
        this.status = LoadStatus.FORBIDDEN;
        this.commonOpen = false;
        break;
      }
      if (result.status !== LoadStatus.REDIRECTING) toast.error(ToastMessage.FAILED);
      failed.push(holiday);
    }

    this.#setItems(items);
    this.commonSaving = false;
    this.commonSelected = failed.map((item) => item.id);
    if (failed.length === 0) {
      this.commonOpen = false;
      toast.success(HolidayText.COMMON_ADDED);
    }
  }

  #open(form: HolidayForm) {
    this.form = form;
    this.#baseline.reset();
    this.touched = { name: false, dates: false };
    this.refusal = null;
  }

  closeForm() {
    this.form = null;
    this.refusal = null;
  }

  setName(value: string) {
    if (!this.form) return;
    this.form = { ...this.form, name: value.slice(0, LIMITS.HOLIDAY_NAME_MAX) };
    this.touched.name = true;
    this.refusal = null;
  }

  // A one day holiday is the common case, so the end follows the start until it is set apart.
  setStart(value: string) {
    if (!this.form) return;
    const end = this.form.end === "" || this.form.end < value ? value : this.form.end;
    this.form = { ...this.form, start: value, end };
    this.touched.dates = true;
    this.refusal = null;
  }

  setEnd(value: string) {
    if (!this.form) return;
    this.form = { ...this.form, end: value };
    this.touched.dates = true;
    this.refusal = null;
  }

  async save() {
    const form = this.form;
    if (!form) return;
    this.touched = { name: true, dates: true };
    if (!this.canSave) return;
    if (!(await confirm.ask({ title: HolidayText.SAVE_TITLE, message: `${form.name.trim()}: ${HolidayText.SAVE_MESSAGE}`, confirmLabel: HolidayText.SAVE }))) return;
    this.saving = true;
    const body = toHolidayBody(form);
    const result = form.id ? await updateHoliday(form.id, body) : await createHoliday(body);
    this.saving = false;

    switch (result.status) {
      case LoadStatus.OK:
        this.#setItems([...this.items.filter((item) => item.id !== result.data.id), result.data]);
        this.form = null;
        toast.success(HolidayText.SAVED);
        return;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        return;
      case LoadStatus.NOT_FOUND:
        // Someone removed it meanwhile; the list shows what is left.
        this.form = null;
        await this.load();
        return;
      case LoadStatus.FORBIDDEN:
        this.form = null;
        this.status = LoadStatus.FORBIDDEN;
        return;
      case LoadStatus.REDIRECTING:
        return;
      default:
        toast.error(ToastMessage.FAILED);
    }
  }

  async remove(holiday: Holiday) {
    const confirmed = await confirm.ask({
      title: HolidayText.DELETE_TITLE,
      message: `${holiday.name}: ${HolidayText.DELETE_MESSAGE}`,
      confirmLabel: HolidayText.DELETE_CONFIRM,
    });
    if (!confirmed) return;
    const result = await removeHoliday(holiday.id);
    if (result.status === LoadStatus.OK || result.status === LoadStatus.NOT_FOUND) {
      this.#setItems(this.items.filter((item) => item.id !== holiday.id));
      if (result.status === LoadStatus.OK) toast.success(HolidayText.DELETED);
    } else if (result.status === LoadStatus.FORBIDDEN) {
      this.status = LoadStatus.FORBIDDEN;
    } else if (result.status !== LoadStatus.REDIRECTING) {
      toast.error(ToastMessage.FAILED);
    }
  }

  reload() {
    return this.load();
  }
}
