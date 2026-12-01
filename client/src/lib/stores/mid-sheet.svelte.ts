import { PeriodKind } from "#lib/constants/class-report.ts";
import { fetchMidStudent } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { MidStudentReport } from "#lib/validation/mid-report.ts";

// What the page that shows the PDF of a student says around it: who and which semester, as the document of the student has it.
export class MidSheetState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  student = $state<MidStudentReport | null>(null);

  constructor(
    readonly classId: string,
    readonly semesterId: string,
    readonly studentId: string,
    readonly kind: PeriodKind = PeriodKind.MID_SEMESTER,
  ) {}

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchMidStudent(this.classId, this.semesterId, this.studentId, this.kind);
    if (result.status !== LoadStatus.OK) return void (this.status = result.status);
    this.student = result.data;
    this.status = LoadStatus.OK;
  }
}
