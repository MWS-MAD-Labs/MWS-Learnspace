import { fetchReportSheet } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { ReportSheet } from "#lib/validation/class-report.ts";

// The report of one student for one month, whole, for the sheet.
export class ReportSheetState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  sheet = $state<ReportSheet | null>(null);

  constructor(
    readonly classId: string,
    readonly month: string,
    readonly studentId: string,
  ) {}

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchReportSheet(this.classId, this.month, this.studentId);
    if (result.status !== LoadStatus.OK) return void (this.status = result.status);
    this.sheet = result.data;
    this.status = LoadStatus.OK;
  }
}
