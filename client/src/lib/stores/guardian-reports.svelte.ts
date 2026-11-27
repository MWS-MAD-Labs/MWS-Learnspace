import { fetchGuardianMonthlyReports, fetchGuardianReports } from "#lib/api/guardian-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { guardianListItems } from "#lib/utils/guardian.ts";
import type { GuardianMonthlyItem, GuardianReportItem } from "#lib/validation/guardian.ts";
import { guardianSession } from "./guardian-session.svelte.ts";

// The reports of the children of a guardian: those of the IEP, and the monthly reports of their classes, in one list. The monthly ones come in
// when they are read, and a list that is slow or does not come never keeps the others from showing.
export class GuardianReportsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  iep = $state<GuardianReportItem[]>([]);
  monthly = $state<GuardianMonthlyItem[]>([]);
  studentId = $state("");
  readonly items = $derived(guardianListItems(this.iep, this.monthly));
  #request = 0;

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    this.monthly = [];
    void this.#loadMonthly(request);
    const result = await fetchGuardianReports(this.studentId || undefined);
    if (request !== this.#request) return;
    if (result.status === LoadStatus.OK) {
      this.iep = result.data.items;
      this.status = LoadStatus.OK;
    } else if (result.status === LoadStatus.REDIRECTING) {
      guardianSession.ended();
    } else if (result.status === LoadStatus.FORBIDDEN) {
      void guardianSession.closed();
    } else {
      this.status = result.status;
    }
  }

  async #loadMonthly(request: number) {
    const result = await fetchGuardianMonthlyReports(this.studentId || undefined);
    if (request === this.#request && result.status === LoadStatus.OK) this.monthly = result.data.items;
  }

  setChild(studentId: string) {
    this.studentId = studentId;
    return this.load();
  }
}
