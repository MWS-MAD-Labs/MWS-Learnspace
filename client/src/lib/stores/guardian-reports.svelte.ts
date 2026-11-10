import { fetchGuardianReports } from "#lib/api/guardian-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { GuardianReportItem } from "#lib/validation/guardian.ts";
import { guardianSession } from "./guardian-session.svelte.ts";

export class GuardianReportsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<GuardianReportItem[]>([]);
  studentId = $state("");
  #request = 0;

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchGuardianReports(this.studentId || undefined);
    if (request !== this.#request) return;
    if (result.status === LoadStatus.OK) {
      this.items = result.data.items;
      this.status = LoadStatus.OK;
    } else if (result.status === LoadStatus.REDIRECTING) {
      guardianSession.ended();
    } else if (result.status === LoadStatus.FORBIDDEN) {
      void guardianSession.closed();
    } else {
      this.status = result.status;
    }
  }

  setChild(studentId: string) {
    this.studentId = studentId;
    return this.load();
  }
}
