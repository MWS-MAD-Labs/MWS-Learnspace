import { fetchReportProgress } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { ClassProgress } from "#lib/validation/class-report.ts";

// The overview of the monthly reports of a class: how it stands over the months, and for the month looked at how far it is written and who needs attention.
export class ClassReportProgressState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  progress = $state<ClassProgress | null>(null);

  constructor(readonly classId: string) {}

  async load(month?: string) {
    this.status = this.progress === null ? LoadStatus.LOADING : this.status;
    const result = await fetchReportProgress(this.classId, month);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.progress = result.data;
    this.status = LoadStatus.OK;
  }
}
