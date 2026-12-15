import { fetchAcademicYears } from "#lib/api/academic-api.ts";
import { fetchIepSemesterWeeks, updateIepWeek } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { SchoolWeekText, ToastMessage } from "#lib/constants/copy.ts";
import { addDays } from "#lib/utils/school-date.ts";
import { hasWeekErrors, openingSemester, toWeekForm, weekFormErrors, weekIsFixed, type WeekForm } from "#lib/utils/iep-weeks.ts";
import type { Semester } from "#lib/validation/academic.ts";
import type { IepCalendarWeek } from "#lib/validation/iep.ts";
import { Baseline } from "./baseline.svelte.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// State of /school-weeks: the weeks of one semester of the active year, and the form that moves the dates of one of them.
export class SchoolWeeksState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  semesters = $state<Semester[]>([]);
  semesterId = $state("");
  items = $state<IepCalendarWeek[]>([]);
  // False while the weeks of another semester are on their way, so the table never shows the old ones as the new.
  reading = $state(false);
  form = $state<WeekForm | null>(null);
  // A field shows its problem only after it was touched.
  touched = $state(false);
  saving = $state(false);
  // What the server refused, such as an overlap, shown in the form.
  refusal = $state<string | null>(null);
  #request = 0;

  readonly semester = $derived(this.semesters.find((item) => item.id === this.semesterId) ?? null);
  get errors() {
    return this.form ? weekFormErrors(this.form, this.semester, this.today()) : {};
  }
  // The first day of the semester and its last day stay: the weeks beside it have none to give.
  readonly startFixed = $derived(this.form !== null && this.items[0]?.id === this.form.id);
  readonly endFixed = $derived(this.form !== null && this.items.at(-1)?.id === this.form.id);
  // The earliest first day: the day after today.
  get earliestStart() {
    return addDays(this.today(), 1);
  }
  get visibleError() {
    return this.touched ? this.errors.dates : undefined;
  }
  readonly #baseline = new Baseline(() => this.form);
  // Saving needs dates in order, inside the semester, and a change.
  readonly canSave = $derived(this.form !== null && !hasWeekErrors(this.errors) && !this.saving && this.#baseline.dirty);

  constructor(private readonly today: () => string) {}

  async load() {
    this.status = LoadStatus.LOADING;
    const years = await fetchAcademicYears();
    if (years.status !== LoadStatus.OK) {
      this.status = years.status;
      return;
    }
    this.semesters = years.data.find((year) => year.is_active)?.semesters ?? [];
    const opening = openingSemester(this.semesters, this.today());
    if (!opening) {
      this.status = LoadStatus.INVALID;
      return;
    }
    this.semesterId = opening.id;
    await this.#loadWeeks();
  }

  async #loadWeeks() {
    const request = ++this.#request;
    this.reading = true;
    const result = await fetchIepSemesterWeeks(this.semesterId);
    if (request !== this.#request) return;
    this.reading = false;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.items = [...result.data].sort((a, b) => a.start_date.localeCompare(b.start_date));
    this.status = LoadStatus.OK;
  }

  async selectSemester(semesterId: string) {
    if (semesterId === this.semesterId) return;
    this.semesterId = semesterId;
    this.form = null;
    await this.#loadWeeks();
  }

  reload() {
    return this.load();
  }

  openEdit(week: IepCalendarWeek) {
    if (weekIsFixed(week)) return;
    this.form = toWeekForm(week);
    this.#baseline.reset();
    this.touched = false;
    this.refusal = null;
  }

  closeForm() {
    if (this.saving) return;
    this.form = null;
    this.refusal = null;
  }

  setStart(value: string) {
    if (!this.form) return;
    this.form = { ...this.form, start: value };
    this.touched = true;
    this.refusal = null;
  }

  setEnd(value: string) {
    if (!this.form) return;
    this.form = { ...this.form, end: value };
    this.touched = true;
    this.refusal = null;
  }

  async save() {
    const form = this.form;
    if (!form) return;
    this.touched = true;
    if (!this.canSave) return;
    if (!(await confirm.ask({ title: SchoolWeekText.SAVE_TITLE, message: SchoolWeekText.SAVE_MESSAGE, confirmLabel: SchoolWeekText.SAVE }))) return;
    this.saving = true;
    const result = await updateIepWeek(form.id, { start_date: form.start, end_date: form.end });
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        // The weeks beside it moved with it, so all of them are read again.
        this.form = null;
        toast.success(SchoolWeekText.SAVED);
        await this.#loadWeeks();
        return;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        // A week made locked or started since the page was read shows so.
        if (result.status === LoadStatus.CONFLICT) await this.#loadWeeks();
        return;
      case LoadStatus.NOT_FOUND:
        this.form = null;
        await this.#loadWeeks();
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
}
