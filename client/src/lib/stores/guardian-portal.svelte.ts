import { addPortalPeriod, changePortalPeriod, fetchGuardianPortal, fetchPortalPeriods, removePortalPeriod, saveGuardianPortal } from "#lib/api/guardian-portal-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { GuardianAccessMode } from "#lib/constants/guardian-portal.ts";
import { FamilyPortalText, ToastMessage } from "#lib/constants/copy.ts";
import { emptyPeriodForm, hasPeriodErrors, periodErrors, periodFormOf, readingDaysOf, toPeriodBody, type PeriodForm } from "#lib/utils/guardian-portal.ts";
import type { GuardianPortal, GuardianPortalBody, PortalPeriod } from "#lib/validation/guardian-portal.ts";
import { Baseline } from "./baseline.svelte.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

type Touched = { name: boolean; dates: boolean };
const UNTOUCHED: Touched = { name: false, dates: false };

// State of /family-portal: whether the portal is on and for how long people stay in, which each change saves at once, and the
// periods in which families can open it.
export class GuardianPortalState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  portal = $state<GuardianPortal | null>(null);
  periods = $state<PortalPeriod[]>([]);
  saving = $state(false);
  form = $state<PeriodForm | null>(null);
  touched = $state<Touched>({ ...UNTOUCHED });
  formSaving = $state(false);
  refusal = $state<string | null>(null);

  readonly #baseline = new Baseline(() => this.form);
  readonly errors = $derived(this.form ? periodErrors(this.form, this.periods) : {});
  readonly canSave = $derived(this.form !== null && !hasPeriodErrors(this.errors) && !this.formSaving && (this.form.id === null || this.#baseline.dirty));
  readonly visibleErrors = $derived({
    name: this.touched.name ? this.errors.name : undefined,
    opens: this.touched.dates ? this.errors.opens : undefined,
    closes: this.touched.dates ? this.errors.closes : undefined,
    due: this.touched.dates ? this.errors.due : undefined,
    covers: this.touched.dates ? this.errors.covers : undefined,
  });

  async load() {
    this.status = LoadStatus.LOADING;
    const [portal, periods] = await Promise.all([fetchGuardianPortal(), fetchPortalPeriods()]);
    if (portal.status !== LoadStatus.OK) {
      this.status = portal.status;
      return;
    }
    if (periods.status !== LoadStatus.OK) {
      this.status = periods.status === LoadStatus.FORBIDDEN ? LoadStatus.FORBIDDEN : LoadStatus.UNAVAILABLE;
      return;
    }
    this.portal = portal.data;
    this.periods = periods.data;
    this.status = LoadStatus.OK;
  }

  // ---- The switch and the two selects: a change is saved as soon as it is made.

  async #apply(change: Partial<GuardianPortalBody>) {
    if (!this.portal || this.saving) return;
    this.saving = true;
    const body: GuardianPortalBody = { is_open: this.portal.is_open, access_mode: this.portal.access_mode, report_days: this.portal.report_days, session_hours: this.portal.session_hours, ...change };
    const result = await saveGuardianPortal(body);
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        this.portal = result.data;
        toast.success(FamilyPortalText.SAVED);
        return;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        toast.error(result.message);
        return;
      case LoadStatus.REDIRECTING:
        return;
      case LoadStatus.FORBIDDEN:
        this.status = LoadStatus.FORBIDDEN;
        return;
      default:
        toast.error(ToastMessage.FAILED);
    }
  }

  // Closing the portal takes it away from every family at once, so it asks first. Opening does not.
  async setOpen(open: boolean) {
    if (!open) {
      const sure = await confirm.ask({ title: FamilyPortalText.CLOSE_TITLE, message: FamilyPortalText.CLOSE_MESSAGE, confirmLabel: FamilyPortalText.CLOSE_CONFIRM });
      if (!sure) return;
    }
    await this.#apply({ is_open: open });
  }

  // Choosing periods can close the portal for every family until one is open, so it asks first. Always open does not.
  async setMode(mode: GuardianAccessMode) {
    if (!this.portal || mode === this.portal.access_mode) return;
    if (mode === GuardianAccessMode.PERIODS) {
      const sure = await confirm.ask({ title: FamilyPortalText.PERIODS_TITLE, message: FamilyPortalText.PERIODS_MESSAGE, confirmLabel: FamilyPortalText.PERIODS_CONFIRM });
      if (!sure) return;
    }
    await this.#apply({ access_mode: mode });
  }

  setSession(value: string) {
    return this.#apply({ session_hours: Number(value) });
  }

  setReading(value: string) {
    return this.#apply({ report_days: readingDaysOf(value) });
  }

  // ---- The periods

  openAdd() {
    this.#open(emptyPeriodForm());
  }

  openEdit(period: PortalPeriod) {
    this.#open(periodFormOf(period));
  }

  #open(form: PeriodForm) {
    this.form = form;
    this.#baseline.reset();
    this.touched = { ...UNTOUCHED };
    this.refusal = null;
  }

  closeForm() {
    this.form = null;
    this.refusal = null;
  }

  setField(field: keyof Omit<PeriodForm, "id">, value: string) {
    if (!this.form) return;
    this.form = { ...this.form, [field]: field === "name" ? value.slice(0, 100) : value };
    this.touched[field === "name" ? "name" : "dates"] = true;
    this.refusal = null;
  }

  async save() {
    const form = this.form;
    if (!form) return;
    this.touched = { name: true, dates: true };
    if (!this.canSave) return;
    this.formSaving = true;
    const body = toPeriodBody(form);
    const result = form.id ? await changePortalPeriod(form.id, body) : await addPortalPeriod(body);
    this.formSaving = false;
    switch (result.status) {
      case LoadStatus.OK:
        this.periods = [...this.periods.filter((item) => item.id !== result.data.id), result.data].sort((left, right) => right.opens_on.localeCompare(left.opens_on));
        this.form = null;
        toast.success(FamilyPortalText.SAVED);
        return;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        return;
      case LoadStatus.NOT_FOUND:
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

  async remove(period: PortalPeriod) {
    const sure = await confirm.ask({ title: FamilyPortalText.DELETE_TITLE, message: `${period.name}: ${FamilyPortalText.DELETE_MESSAGE}`, confirmLabel: FamilyPortalText.DELETE });
    if (!sure) return;
    const result = await removePortalPeriod(period.id);
    if (result.status === LoadStatus.OK || result.status === LoadStatus.NOT_FOUND) {
      this.periods = this.periods.filter((item) => item.id !== period.id);
      if (result.status === LoadStatus.OK) toast.success(FamilyPortalText.DELETED);
    } else if (result.status === LoadStatus.FORBIDDEN) {
      this.status = LoadStatus.FORBIDDEN;
    } else if (result.status !== LoadStatus.REDIRECTING) {
      toast.error(ToastMessage.FAILED);
    }
  }
}
