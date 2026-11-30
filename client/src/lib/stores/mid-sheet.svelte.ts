import { fetchMidSheet } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { MidSheet } from "#lib/validation/mid-report.ts";

// The whole report of one student for the sheet.
export class MidSheetState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  sheet = $state<MidSheet | null>(null);

  constructor(
    readonly classId: string,
    readonly semesterId: string,
    readonly studentId: string,
  ) {}

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchMidSheet(this.classId, this.semesterId, this.studentId);
    if (result.status !== LoadStatus.OK) return void (this.status = result.status);
    this.sheet = result.data;
    this.status = LoadStatus.OK;
  }
}
