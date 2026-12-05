import { fetchReport, fetchStudentReports } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepReportType } from "#lib/constants/iep.ts";
import type { IepReport, IepReportItem } from "#lib/validation/iep-report.ts";

// State of the mid semester of a student as a document: the report the system made from the months, its notes are written on the Narrative tab.
export class IepMidSemesterState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  // The reports of the student, for the months to find theirs.
  items = $state<IepReportItem[]>([]);
  report = $state<IepReport | null>(null);
  #request = 0;

  constructor(readonly studentId: string) {}

  noteOf(goalId: string): string {
    return this.report?.current.snapshot.goal_notes?.find((item) => item.goal_id === goalId)?.text ?? "";
  }

  // `reportId` is the report chosen in the card beside the page; without one the latest report of the middle of the semester is read.
  async load(reportId: string | null = null) {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const list = await fetchStudentReports(this.studentId, { [IepReportQuery.SIZE]: "100" });
    if (request !== this.#request) return;
    if (list.status !== LoadStatus.OK) {
      this.status = list.status;
      return;
    }
    this.items = list.data.items;
    const mids = list.data.items.filter((item) => item.report_type === IepReportType.MID_SEMESTER).sort((a, b) => b.period_start.localeCompare(a.period_start));
    const found = mids.find((item) => item.id === reportId) ?? mids[0];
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
