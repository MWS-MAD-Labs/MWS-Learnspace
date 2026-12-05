import { fetchReport, fetchStudentReports } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepReportType } from "#lib/constants/iep.ts";
import type { IepReport, IepReportItem } from "#lib/validation/iep-report.ts";

// State of one month of the IEP of a student as a document: the monthly report the system made from the approved weekly reports. Its narrative
// is written on the Narrative tab; this page reads it.
export class IepMonthState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  // The reports of the student, for the weeks of the month to find theirs.
  items = $state<IepReportItem[]>([]);
  report = $state<IepReport | null>(null);
  #request = 0;

  constructor(readonly studentId: string) {}

  async load(month: string) {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const list = await fetchStudentReports(this.studentId, { [IepReportQuery.SIZE]: "100" });
    if (request !== this.#request) return;
    if (list.status !== LoadStatus.OK) {
      this.status = list.status;
      return;
    }
    this.items = list.data.items;
    const found = list.data.items.find((item) => item.report_type === IepReportType.MONTHLY && item.period_start.startsWith(month));
    const detail = found ? await fetchReport(found.id) : null;
    if (request !== this.#request) return;
    if (detail && detail.status !== LoadStatus.OK) {
      this.status = detail.status;
      return;
    }
    this.report = detail ? detail.data : null;
    this.status = LoadStatus.OK;
  }
}
