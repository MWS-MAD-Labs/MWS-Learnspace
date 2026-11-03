import { fetchAcademicYears, fetchMyAssignments, fetchMySupportStudents } from "#lib/api/academic-api.ts";
import { fetchAttendanceDay, fetchAttendanceOverview } from "#lib/api/attendance-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { DashboardText } from "#lib/constants/copy.ts";
import { attendanceDateProblem } from "#lib/utils/attendance.ts";
import { dashboardClasses, summarizeDay, summarizeOverview, type ClassToday, type SchoolSummary } from "#lib/utils/dashboard.ts";
import { defaultAttendanceDate, schoolToday } from "./attendance-day.svelte.ts";
import { holidays } from "./holidays.svelte.ts";

// State of the home page: the user's classes and, for those who may, the whole school, on the last school day.
// Each part loads on its own, so one failing leaves the others.
export class DashboardState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  message = $state<string | null>(null);
  date = $state("");
  classes = $state<ClassToday[]>([]);
  classesFailed = $state(false);
  school = $state<SchoolSummary | null>(null);
  schoolFailed = $state(false);
  readonly canSeeSchool: boolean;

  constructor(canSeeSchool: boolean) {
    this.canSeeSchool = canSeeSchool;
  }

  readonly hasContent = $derived(this.classes.length > 0 || this.classesFailed || this.school !== null || this.schoolFailed);

  async load() {
    this.status = LoadStatus.LOADING;
    this.date = defaultAttendanceDate();
    const [years, assignments, supported] = await Promise.all([fetchAcademicYears(), fetchMyAssignments(), fetchMySupportStudents()]);
    if (years.status !== LoadStatus.OK) {
      this.status = years.status;
      return;
    }
    const year = years.data.find((item) => item.is_active);
    if (!year) {
      this.message = DashboardText.NO_YEAR;
      this.status = LoadStatus.INVALID;
      return;
    }
    const problem = attendanceDateProblem(this.date, { today: schoolToday(), yearStart: year.start_date, holidayName: holidays.nameOn });
    if (problem) {
      this.message = DashboardText.NOT_OPEN;
      this.status = LoadStatus.INVALID;
      return;
    }

    this.classesFailed = assignments.status !== LoadStatus.OK || supported.status !== LoadStatus.OK;
    const mine = dashboardClasses(assignments.status === LoadStatus.OK ? assignments.data : [], supported.status === LoadStatus.OK ? supported.data : []);
    const [days, overview] = await Promise.all([
      Promise.all(mine.map((klass) => fetchAttendanceDay(klass.id, this.date))),
      this.canSeeSchool ? fetchAttendanceOverview(this.date, this.date) : null,
    ]);
    this.classes = mine.map((klass, index) => {
      const day = days[index]!;
      return { ...klass, summary: day.status === LoadStatus.OK ? summarizeDay(day.data) : null };
    });
    this.school = overview?.status === LoadStatus.OK ? summarizeOverview(overview.data) : null;
    this.schoolFailed = overview !== null && overview.status !== LoadStatus.OK;
    this.status = LoadStatus.OK;
  }

  reload() {
    return this.load();
  }
}
