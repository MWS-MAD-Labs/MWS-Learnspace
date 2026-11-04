import { fetchAcademicYears, fetchMyAssignments, fetchMySupportStudents } from "#lib/api/academic-api.ts";
import { fetchAttendanceDay } from "#lib/api/attendance-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { DashboardText } from "#lib/constants/copy.ts";
import { attendanceDateProblem } from "#lib/utils/attendance.ts";
import { dashboardClasses, summarizeDay, type ClassToday } from "#lib/utils/dashboard.ts";
import { defaultAttendanceDate, schoolToday } from "./attendance-day.svelte.ts";
import { holidays } from "./holidays.svelte.ts";

// State of the home page: the user's own classes on the last school day.
// The school summary has its own state, so one failing leaves the other.
export class DashboardState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  message = $state<string | null>(null);
  date = $state("");
  classes = $state<ClassToday[]>([]);
  classesFailed = $state(false);
  readonly hasContent = $derived(this.classes.length > 0 || this.classesFailed);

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
    const days = await Promise.all(mine.map((klass) => fetchAttendanceDay(klass.id, this.date)));
    this.classes = mine.map((klass, index) => {
      const day = days[index]!;
      return { ...klass, summary: day.status === LoadStatus.OK ? summarizeDay(day.data) : null };
    });
    this.status = LoadStatus.OK;
  }

  reload() {
    return this.load();
  }
}
