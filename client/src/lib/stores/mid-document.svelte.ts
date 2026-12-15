import { fetchMidOverview, fetchMidPublications, fetchMidReport, fetchMidStudent } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import type { StudentPublications } from "#lib/validation/class-report.ts";
import type { MidActivity, MidOverview, MidReport, MidStudentActivity, MidStudentReport } from "#lib/validation/mid-report.ts";

// The document of one student for the Mid Semester report: the activities of the class under their pillars, each with the learning focus of the class and what
// is said of the student. Text comes from Narrative; assigned teachers add activity gallery photos here.
export class MidDocumentState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  report = $state<MidReport | null>(null);
  student = $state<MidStudentReport | null>(null);
  overview = $state<MidOverview | null>(null);
  // What became of the copies of this student sent to the guardians: each copy, its guardians, the notice to each and whether each has read it.
  publications = $state<StudentPublications["items"]>([]);

  constructor(
    readonly classId: string,
    readonly semesterId: string,
    readonly studentId: string,
    readonly kind: PeriodKind = PeriodKind.MID_SEMESTER,
  ) {}

  async load() {
    this.status = LoadStatus.LOADING;
    // Reading the report first makes it for a semester that has none.
    const report = await fetchMidReport(this.classId, this.semesterId, this.kind);
    if (report.status !== LoadStatus.OK) return void (this.status = report.status);
    const student = await fetchMidStudent(this.classId, this.semesterId, this.studentId, this.kind);
    if (student.status !== LoadStatus.OK) return void (this.status = student.status);
    this.report = report.data;
    this.student = student.data;
    await this.refreshOverview();
    const publications = await fetchMidPublications(this.classId, this.semesterId, this.studentId, this.kind);
    this.publications = publications.status === LoadStatus.OK ? publications.data.items : [];
    this.status = LoadStatus.OK;
  }


  async refreshOverview() {
    const overview = await fetchMidOverview(this.classId, this.semesterId, this.kind);
    if (overview.status === LoadStatus.OK) this.overview = overview.data;
  }

  // The report of the student as the server has it after something was done to it that is not written in a form, such as a photo.
  applyStudent(student: MidStudentReport) {
    this.student = student;
  }

  activity(subjectId: string): MidActivity | undefined {
    return this.report?.pillars.flatMap((group) => group.activities).find((row) => row.subject.id === subjectId);
  }

  entry(subjectId: string): MidStudentActivity | undefined {
    return this.student?.pillars.flatMap((group) => group.activities).find((row) => row.subject.id === subjectId);
  }

  // The person writes this activity: for the photos, which the narrative does not write.
  canEdit(subjectId: string) {
    return this.entry(subjectId)?.can_write ?? false;
  }

  galleryCount() {
    return (this.student?.pillars ?? []).flatMap((group) => group.activities).reduce((total, activity) => total + activity.photos.length, 0)
      + (this.student?.events ?? []).reduce((total, event) => total + event.photos.length, 0);
  }

}
