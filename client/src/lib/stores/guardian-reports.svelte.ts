import { PeriodKind } from "#lib/constants/class-report.ts";
import { fetchGuardianMidReports, fetchGuardianMonthlyReports, fetchGuardianReports } from "#lib/api/guardian-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { guardianListItems } from "#lib/utils/guardian.ts";
import type { GuardianMidItem, GuardianMonthlyItem, GuardianReportItem } from "#lib/validation/guardian.ts";
import { guardianSession } from "./guardian-session.svelte.ts";

// The reports of the children of a guardian: those of the IEP, and the monthly reports of their classes, in one list. The monthly ones come in
// when they are read, and a list that is slow or does not come never keeps the others from showing.
export class GuardianReportsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  iep = $state<GuardianReportItem[]>([]);
  monthly = $state<GuardianMonthlyItem[]>([]);
  mid = $state<GuardianMidItem[]>([]);
  semester = $state<GuardianMidItem[]>([]);
  studentId = $state("");
  readonly items = $derived(guardianListItems(this.iep, this.monthly, this.mid, this.semester));
  #request = 0;

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    this.monthly = [];
    this.mid = [];
    this.semester = [];
    void this.#loadMonthly(request);
    void this.#loadMid(request);
    void this.#loadSemester(request);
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

  async #loadMid(request: number) {
    const result = await fetchGuardianMidReports(this.studentId || undefined);
    if (request === this.#request && result.status === LoadStatus.OK) this.mid = result.data.items;
  }

  async #loadSemester(request: number) {
    const result = await fetchGuardianMidReports(this.studentId || undefined, PeriodKind.SEMESTER);
    if (request === this.#request && result.status === LoadStatus.OK) this.semester = result.data.items;
  }

  setChild(studentId: string) {
    this.studentId = studentId;
    return this.load();
  }
}
