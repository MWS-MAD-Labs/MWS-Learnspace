import { fetchClassReport, fetchReportOverview } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { ClassReport, ReportOverview } from "#lib/validation/class-report.ts";

// The monthly report of one class and month: its subjects and the overview of every student against every subject.
export class ClassReportState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  report = $state<ClassReport | null>(null);
  overview = $state<ReportOverview | null>(null);

  constructor(
    readonly classId: string,
    readonly month: string,
  ) {}

  // Reading the report first makes it for a month that has none, which the overview needs.
  async load() {
    this.status = LoadStatus.LOADING;
    const report = await fetchClassReport(this.classId, this.month);
    if (report.status !== LoadStatus.OK) return void (this.status = report.status);
    this.report = report.data;
    const overview = await fetchReportOverview(this.classId, this.month);
    if (overview.status !== LoadStatus.OK) return void (this.status = overview.status);
    this.overview = overview.data;
    this.status = LoadStatus.OK;
  }
}
