import { fetchClassReport, fetchReportOverview, fetchStudentPublications, fetchStudentReport } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { ClassReport, ReportOverview, StudentPublications, StudentReport } from "#lib/validation/class-report.ts";

// The document of one student for one month: the subjects of the class, each with what the class learned and aimed at and what is said of the
// student, then the parts of the homeroom summary. Its words and levels are supplied by the narrative; photos remain here.
export class ReportDocumentState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  report = $state<ClassReport | null>(null);
  student = $state<StudentReport | null>(null);
  overview = $state<ReportOverview | null>(null);
  // What the guardians of the student were given and what became of each notice; empty until the report is shared.
  publications = $state<StudentPublications["items"]>([]);

  constructor(
    readonly classId: string,
    readonly month: string,
    readonly studentId: string,
  ) {}

  async load() {
    this.status = LoadStatus.LOADING;
    // Reading the report first makes it for a month that has none.
    const report = await fetchClassReport(this.classId, this.month);
    if (report.status !== LoadStatus.OK) return void (this.status = report.status);
    const student = await fetchStudentReport(this.classId, this.month, this.studentId);
    if (student.status !== LoadStatus.OK) return void (this.status = student.status);
    this.report = report.data;
    this.student = student.data;
    await this.refreshOverview();
    const publications = await fetchStudentPublications(this.classId, this.month, this.studentId);
    this.publications = publications.status === LoadStatus.OK ? publications.data.items : [];
    this.status = LoadStatus.OK;
  }

  async refreshOverview() {
    const overview = await fetchReportOverview(this.classId, this.month);
    if (overview.status === LoadStatus.OK) this.overview = overview.data;
  }

  // The report of the student as the server has it after something was done to it that is not written in a form, such as a photo.
  applyStudent(student: StudentReport) {
    this.student = student;
  }

  section(subjectId: string) {
    return this.report?.subjects.find((row) => row.subject.id === subjectId);
  }

  entry(subjectId: string) {
    return this.student?.subjects.find((row) => row.subject.id === subjectId);
  }

  get narrativeApproved() {
    return this.student?.narrative_approved ?? false;
  }

  // The homeroom teacher adds the photos; the words are the narrative's.
  get canEditHomeroom() {
    return this.student?.can_write ?? false;
  }

  // Photos stay open after approval until the report is sent, for the Final Check.
  get canEditPhotos() {
    return this.student?.can_add_photos ?? false;
  }

}
