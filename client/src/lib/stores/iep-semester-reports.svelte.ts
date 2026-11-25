import { fetchStudentReports } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepReportType } from "#lib/constants/iep.ts";
import type { IepReportItem } from "#lib/validation/iep-report.ts";

// The reports of the semester of a student: the middle of it and the whole of it, which the months do not list.
export class IepSemesterReportsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<IepReportItem[]>([]);

  constructor(readonly studentId: string) {}

  async load() {
    const result = await fetchStudentReports(this.studentId, { [IepReportQuery.SIZE]: "100" });
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.items = result.data.items.filter((item) => item.report_type === IepReportType.MID_SEMESTER || item.report_type === IepReportType.SEMESTER).sort((a, b) => a.period_start.localeCompare(b.period_start) || a.period_end.localeCompare(b.period_end));
    this.status = LoadStatus.OK;
  }
}
