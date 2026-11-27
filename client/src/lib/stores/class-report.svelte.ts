import { fetchClassReport, fetchReportOverview } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { ClassReport, ReportOverview } from "#lib/validation/class-report.ts";

export const HOMEROOM_PART = "homeroom";
export type ReportEditing = { kind: "subject"; subjectId: string } | { kind: "student"; studentId: string; part: string };

// The monthly report of one class and month: its subjects and the overview of every student against every subject.
export class ClassReportState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  report = $state<ClassReport | null>(null);
  overview = $state<ReportOverview | null>(null);
  // What the person opened from the overview: a subject of the class, or a part of one student.
  editing = $state<ReportEditing | null>(null);
  readonly classId: string;
  readonly month: string;

  constructor(classId: string, month: string) {
    this.classId = classId;
    this.month = month;
  }

  // Reading the report first makes it for a month that has none, which the overview needs.
  async load() {
    this.status = LoadStatus.LOADING;
    const report = await fetchClassReport(this.classId, this.month);
    if (report.status !== LoadStatus.OK) {
      this.status = report.status;
      return;
    }
    this.report = report.data;
    const overview = await fetchReportOverview(this.classId, this.month);
    if (overview.status !== LoadStatus.OK) {
      this.status = overview.status;
      return;
    }
    this.overview = overview.data;
    this.status = LoadStatus.OK;
  }

  // The overview alone, after something was saved.
  async refreshOverview() {
    const overview = await fetchReportOverview(this.classId, this.month);
    if (overview.status === LoadStatus.OK) this.overview = overview.data;
  }

  editSubject(subjectId: string) {
    this.editing = { kind: "subject", subjectId };
  }

  editStudent(studentId: string, part: string) {
    this.editing = { kind: "student", studentId, part };
  }

  close() {
    this.editing = null;
  }

  applyReport(report: ClassReport) {
    this.report = report;
  }
}
