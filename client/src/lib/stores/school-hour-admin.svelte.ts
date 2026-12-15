import { fetchClasses } from "#lib/api/academic-api.ts";
import { createSchoolHour, fetchSchoolHours, removeSchoolHour, updateSchoolHour } from "#lib/api/school-hour-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { SchoolHourText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { Weekday } from "#lib/constants/school-hour.ts";
import {
  emptySchoolHourForm,
  hasSchoolHourErrors,
  schoolHourErrors,
  schoolHourMessage,
  sortSchoolHours,
  toSchoolHourBody,
  toSchoolHourForm,
  type SchoolHourForm,
} from "#lib/utils/school-hour.ts";
import type { SchoolHour } from "#lib/validation/school-hour.ts";
import { confirm } from "./confirm.svelte.ts";
import { schoolHours } from "./school-hours.svelte.ts";
import { toast } from "./toast.svelte.ts";
import { Baseline } from "./baseline.svelte.ts";

type Touched = { unit: boolean; name: boolean; times: boolean; days: boolean; dates: boolean };
const UNTOUCHED: Touched = { unit: false, name: false, times: false, days: false, dates: false };

// State of /school-hours: every schedule, and the form that adds or changes one.
export class SchoolHourAdminState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<SchoolHour[]>([]);
  units = $state<{ value: string; label: string }[]>([]);
  form = $state<SchoolHourForm | null>(null);
  // A field shows its problem only after it was touched, so an empty form does not open full of errors.
  touched = $state<Touched>({ ...UNTOUCHED });
  saving = $state(false);
  // What the server refused, such as a clash with another schedule, shown in the form.
  refusal = $state<string | null>(null);

  readonly errors = $derived(this.form ? schoolHourErrors(this.form) : {});
  readonly #baseline = new Baseline(() => this.form);
  readonly canSave = $derived(this.form !== null && !hasSchoolHourErrors(this.errors) && !this.saving && (this.form.id === null || this.#baseline.dirty));
  readonly visibleErrors = $derived({
    unit: this.touched.unit ? this.errors.unit : undefined,
    name: this.touched.name ? this.errors.name : undefined,
    times: this.touched.times ? this.errors.times : undefined,
    days: this.touched.days ? this.errors.days : undefined,
    dates: this.touched.dates ? this.errors.dates : undefined,
  });
  readonly maxName = LIMITS.SCHOOL_HOUR_NAME_MAX;

  async load() {
    this.status = LoadStatus.LOADING;
    const [list, classes] = await Promise.all([fetchSchoolHours(), fetchClasses()]);
    if (list.status !== LoadStatus.OK) {
      this.status = list.status;
      return;
    }
    // The units come with the classes. A failed class list only leaves the unit select empty.
    const units = new Map(classes.status === LoadStatus.OK ? classes.data.flatMap((klass) => (klass.unit ? [[klass.unit.id, klass.unit.name] as const] : [])) : []);
    for (const item of list.data) units.set(item.unit.id, item.unit.name);
    this.units = [...units].map(([value, label]) => ({ value, label })).sort((left, right) => left.label.localeCompare(right.label, undefined, { numeric: true }));
    this.#setItems(list.data);
    this.status = LoadStatus.OK;
  }

  // The clock follows every change made here.
  #setItems(items: SchoolHour[]) {
    this.items = sortSchoolHours(items);
    schoolHours.set(this.items);
  }

  openAdd() {
    this.#open(emptySchoolHourForm());
  }

  openEdit(item: SchoolHour) {
    this.#open(toSchoolHourForm(item));
  }

  #open(form: SchoolHourForm) {
    this.form = form;
    this.#baseline.reset();
    this.touched = { ...UNTOUCHED };
    this.refusal = null;
  }

  closeForm() {
    this.form = null;
    this.refusal = null;
  }

  #change(change: Partial<SchoolHourForm>, touched: keyof Touched) {
    if (!this.form) return;
    this.form = { ...this.form, ...change };
    this.touched[touched] = true;
    this.refusal = null;
  }

  setUnit(unitId: string) {
    this.#change({ unitId }, "unit");
  }

  setName(value: string) {
    this.#change({ name: value.slice(0, LIMITS.SCHOOL_HOUR_NAME_MAX) }, "name");
  }

  setStart(start: string) {
    this.#change({ start }, "times");
  }

  setEnd(end: string) {
    this.#change({ end }, "times");
  }

  setDays(days: Weekday[]) {
    this.#change({ days }, "days");
  }

  setFrom(from: string) {
    this.#change({ from }, "dates");
  }

  setTo(to: string) {
    this.#change({ to }, "dates");
  }

  async save() {
    const form = this.form;
    if (!form) return;
    this.touched = { unit: true, name: true, times: true, days: true, dates: true };
    if (!this.canSave) return;
    const unit = this.units.find((row) => row.value === form.unitId)?.label ?? "";
    if (!(await confirm.ask({ title: SchoolHourText.SAVE_TITLE, message: schoolHourMessage(unit, form.name.trim()), confirmLabel: SchoolHourText.SAVE }))) return;
    this.saving = true;
    const body = toSchoolHourBody(form);
    const result = form.id ? await updateSchoolHour(form.id, body) : await createSchoolHour(body);
    this.saving = false;

    switch (result.status) {
      case LoadStatus.OK:
        this.#setItems([...this.items.filter((item) => item.id !== result.data.id), result.data]);
        this.form = null;
        toast.success(SchoolHourText.SAVED);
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

  async remove(item: SchoolHour) {
    const confirmed = await confirm.ask({
      title: SchoolHourText.DELETE_TITLE,
      message: `${item.unit.name}, ${item.name}: ${SchoolHourText.DELETE_MESSAGE}`,
      confirmLabel: SchoolHourText.DELETE_CONFIRM,
    });
    if (!confirmed) return;
    const result = await removeSchoolHour(item.id);
    if (result.status === LoadStatus.OK || result.status === LoadStatus.NOT_FOUND) {
      this.#setItems(this.items.filter((row) => row.id !== item.id));
      if (result.status === LoadStatus.OK) toast.success(SchoolHourText.DELETED);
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
