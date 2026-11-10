import { fetchGuardianPortal, saveGuardianPortal } from "#lib/api/guardian-portal-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { FamilyPortalText, ToastMessage } from "#lib/constants/copy.ts";
import type { PortalDay } from "#lib/constants/guardian-portal.ts";
import { hasPortalErrors, portalErrors, portalFormOf, toPortalBody, type PortalForm } from "#lib/utils/guardian-portal.ts";
import type { GuardianPortal } from "#lib/validation/guardian-portal.ts";
import { Baseline } from "./baseline.svelte.ts";
import { toast } from "./toast.svelte.ts";

type Touched = { days: boolean; times: boolean; reportDays: boolean; sessionHours: boolean };
const UNTOUCHED: Touched = { days: false, times: false, reportDays: false, sessionHours: false };

// State of /family-portal: when families can sign in and how long they can read.
export class GuardianPortalState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  portal = $state<GuardianPortal | null>(null);
  form = $state<PortalForm | null>(null);
  touched = $state<Touched>({ ...UNTOUCHED });
  saving = $state(false);
  refusal = $state<string | null>(null);

  readonly #baseline = new Baseline(() => this.form);
  readonly errors = $derived(this.form ? portalErrors(this.form) : {});
  readonly canSave = $derived(this.form !== null && !hasPortalErrors(this.errors) && !this.saving && this.#baseline.dirty);
  readonly visibleErrors = $derived({
    days: this.touched.days ? this.errors.days : undefined,
    opens: this.touched.times ? this.errors.opens : undefined,
    closes: this.touched.times ? this.errors.closes : undefined,
    reportDays: this.touched.reportDays ? this.errors.reportDays : undefined,
    sessionHours: this.touched.sessionHours ? this.errors.sessionHours : undefined,
  });

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchGuardianPortal();
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.#show(result.data);
    this.status = LoadStatus.OK;
  }

  #show(portal: GuardianPortal) {
    this.portal = portal;
    this.form = portalFormOf(portal);
    this.#baseline.reset();
    this.touched = { ...UNTOUCHED };
    this.refusal = null;
  }

  #change(change: Partial<PortalForm>, touched?: keyof Touched) {
    if (!this.form) return;
    this.form = { ...this.form, ...change };
    if (touched) this.touched[touched] = true;
    this.refusal = null;
  }

  setOpen(open: boolean) {
    this.#change({ open });
  }

  setDays(days: PortalDay[]) {
    this.#change({ days }, "days");
  }

  setOpens(opens: string) {
    this.#change({ opens }, "times");
  }

  setCloses(closes: string) {
    this.#change({ closes }, "times");
  }

  setReportDays(reportDays: string) {
    this.#change({ reportDays: reportDays.replace(/\D/g, "").slice(0, 3) }, "reportDays");
  }

  setNoLimit(noLimit: boolean) {
    this.#change({ noLimit }, "reportDays");
  }

  setSessionHours(sessionHours: string) {
    this.#change({ sessionHours: sessionHours.replace(/\D/g, "").slice(0, 3) }, "sessionHours");
  }

  async save() {
    const form = this.form;
    if (!form) return;
    this.touched = { days: true, times: true, reportDays: true, sessionHours: true };
    if (!this.canSave) return;
    this.saving = true;
    const result = await saveGuardianPortal(toPortalBody(form));
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        this.#show(result.data);
        toast.success(FamilyPortalText.SAVED);
        return;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        return;
      case LoadStatus.REDIRECTING:
        return;
      case LoadStatus.FORBIDDEN:
        await this.load();
        return;
      default:
        toast.error(ToastMessage.FAILED);
    }
  }
}
