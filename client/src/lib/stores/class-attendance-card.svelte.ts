import { fetchAttendanceRecap } from "#lib/api/attendance-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
import { attendanceCard, type AttendanceCard } from "#lib/utils/recap-chart.ts";
import { monthRange, shiftMonth } from "#lib/utils/school-date.ts";

// The attendance card of the class Overview: this month up to today, against the whole month before. A month before that cannot be read only leaves the comparison out.
export class ClassAttendanceCardState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  card = $state<AttendanceCard | null>(null);
  readonly classId: string;
  readonly today: string;
  readonly month: string;
  readonly previousMonth: string;

  constructor(classId: string, today: string = schoolToday()) {
    this.classId = classId;
    this.today = today;
    this.month = today.slice(0, 7);
    this.previousMonth = shiftMonth(today, -1).slice(0, 7);
  }

  async load() {
    this.status = LoadStatus.LOADING;
    const before = monthRange(shiftMonth(this.today, -1));
    const [current, previous] = await Promise.all([fetchAttendanceRecap(this.classId, monthRange(this.today).from, this.today), fetchAttendanceRecap(this.classId, before.from, before.to)]);
    if (current.status !== LoadStatus.OK) {
      this.status = current.status;
      return;
    }
    this.card = attendanceCard(current.data, previous.status === LoadStatus.OK ? previous.data : null);
    this.status = LoadStatus.OK;
  }
}
