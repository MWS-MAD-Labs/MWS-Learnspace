import { PeriodKind } from "#lib/constants/class-report.ts";
import { fetchMidOverview, fetchMidReport } from "#lib/api/class-report-api.ts";
import { fetchAcademicYears, fetchClasses } from "#lib/api/academic-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { midStudentsDone, midSemesters, readSemester, rememberStand } from "#lib/utils/mid-report.ts";
import type { Semester } from "#lib/validation/academic.ts";
import type { MidOverview, MidReport } from "#lib/validation/mid-report.ts";

// The Mid Semester report of one class: the semesters that have one, the one looked at, its activities, and every student against every activity.
export class MidReportState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  semesters = $state<Semester[]>([]);
  semesterId = $state("");
  report = $state<MidReport | null>(null);
  overview = $state<MidOverview | null>(null);

  constructor(
    readonly classId: string,
    private readonly today: string,
    readonly kind: PeriodKind = PeriodKind.MID_SEMESTER,
  ) {}

  // `asked` is the semester in the address. Reading the report first makes it for a semester that has none, which the overview needs.
  async load(asked: string | null) {
    this.status = LoadStatus.LOADING;
    const classes = await fetchClasses();
    if (classes.status !== LoadStatus.OK) return void (this.status = classes.status);
    const klass = classes.data.find((item) => item.id === this.classId);
    if (!klass) return void (this.status = LoadStatus.NOT_FOUND);
    const years = await fetchAcademicYears();
    if (years.status !== LoadStatus.OK) return void (this.status = years.status);
    // Future semesters are not available until their first day, just like future monthly reports.
    this.semesters = midSemesters(years.data, klass.academic_year_id, this.kind).filter((semester) => semester.start_date <= this.today);
    this.semesterId = readSemester(asked, this.semesters, this.today);
    if (this.semesterId === "") {
      this.report = null;
      this.overview = null;
      return void (this.status = LoadStatus.OK);
    }
    const report = await fetchMidReport(this.classId, this.semesterId, this.kind);
    if (report.status !== LoadStatus.OK) return void (this.status = report.status);
    this.report = report.data;
    const overview = await fetchMidOverview(this.classId, this.semesterId, this.kind);
    if (overview.status !== LoadStatus.OK) return void (this.status = overview.status);
    this.overview = overview.data;
    rememberStand(this.classId, this.kind, this.semesterId, report.data.status, midStudentsDone(overview.data));
    this.status = LoadStatus.OK;
  }
}
