import { fetchAcademicYears, fetchClasses, fetchMyAssignments, fetchMySupportStudents } from "#lib/api/academic-api.ts";
import { fetchAttendanceOverview } from "#lib/api/attendance-api.ts";
import { ClassFilterValue, LoadStatus } from "#lib/constants/academic.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { RecapChoice } from "#lib/utils/recap-period.ts";
import { dailyCompositionPoints, dailyRatePoints, summaryKpis, summaryStats } from "#lib/utils/dashboard-summary.ts";
import { summarizeOverview } from "#lib/utils/dashboard.ts";
import { breakdownRows } from "#lib/utils/recap-chart.ts";
import type { AcademicYear, SchoolClass } from "#lib/validation/academic.ts";
import type { AttendanceOverview } from "#lib/validation/attendance.ts";
import { RecapPeriodState } from "./recap-period.svelte.ts";

type Option = { value: string; label: string };

const byLabel = (left: Option, right: Option) => left.label.localeCompare(right.label, undefined, { numeric: true });

// State of the attendance summary on the Dashboard: the whole school for one period, narrowed to a unit or a grade.
export class SchoolSummaryState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  message = $state<string | null>(null);
  year = $state<AcademicYear | null>(null);
  years = $state<AcademicYear[]>([]);
  classes = $state<SchoolClass[]>([]);
  data = $state<AttendanceOverview | null>(null);
  unit = $state<string>(ClassFilterValue.ALL);
  grade = $state<string>(ClassFilterValue.ALL);
  truncated = $state(false);
  #request = 0;
  readonly #wide: boolean;
  readonly period = new RecapPeriodState(() => this.#fetch(), RecapChoice.WEEK);
  readonly yearOptions = $derived(this.years.map((year) => ({ value: year.id, label: year.name })));

  readonly unitOptions = $derived.by((): Option[] => {
    const units = new Map(this.classes.flatMap((klass) => (klass.unit ? [[klass.unit.id, klass.unit.name] as const] : [])));
    return [...units].map(([value, label]) => ({ value, label })).sort(byLabel);
  });
  // Grades follow the unit picked, so a grade that unit does not have is never offered.
  readonly gradeOptions = $derived.by((): Option[] => {
    const inUnit = this.classes.filter((klass) => this.unit === ClassFilterValue.ALL || klass.unit?.id === this.unit);
    const grades = new Map(inUnit.map((klass) => [klass.grade.id, klass.grade.name] as const));
    return [...grades].map(([value, label]) => ({ value, label })).sort(byLabel);
  });
  readonly filtered = $derived(this.unit !== ClassFilterValue.ALL || this.grade !== ClassFilterValue.ALL);
  readonly kpis = $derived(this.data ? summaryKpis(this.data.summary, this.data.scope) : null);
  readonly progress = $derived(this.data ? summarizeOverview(this.data) : null);
  readonly stats = $derived(this.kpis && this.progress ? summaryStats(this.kpis, this.progress.classesTotal - this.progress.classesComplete) : []);
  readonly ratePoints = $derived(this.data ? dailyRatePoints(this.data.daily) : []);
  readonly compositionPoints = $derived(this.data ? dailyCompositionPoints(this.data.daily) : []);
  readonly breakdown = $derived(breakdownRows(this.compositionPoints, this.ratePoints));
  readonly hasRecords = $derived(this.ratePoints.some((point) => point.rate !== null));
  readonly empty = $derived(this.data !== null && this.data.summary.student_count === 0);

  constructor(permissions: readonly string[] = []) {
    this.#wide = permissions.includes(Permission.ATTENDANCE_READ) || permissions.includes(Permission.ATTENDANCE_MANAGE);
  }

  async load() {
    this.status = LoadStatus.LOADING;
    const [years, classes, assignments, supported] = await Promise.all([
      fetchAcademicYears(),
      fetchClasses(),
      this.#wide ? Promise.resolve(null) : fetchMyAssignments(),
      this.#wide ? Promise.resolve(null) : fetchMySupportStudents(),
    ]);
    if (years.status !== LoadStatus.OK) {
      this.status = years.status;
      return;
    }
    if (classes.status !== LoadStatus.OK) {
      this.status = classes.status;
      return;
    }
    this.years = this.#wide ? years.data : years.data.filter((year) => year.is_active);
    this.year = years.data.find((year) => year.is_active) ?? null;
    if (!this.year) {
      this.status = LoadStatus.INVALID;
      return;
    }
    this.period.setYear(this.year);
    if (this.#wide) {
      this.classes = classes.data;
    } else {
      const ownIds = new Set([
        ...(assignments?.status === LoadStatus.OK ? assignments.data.map((assignment) => assignment.class.id) : []),
        ...(supported?.status === LoadStatus.OK ? supported.data.flatMap((student) => (student.class ? [student.class.id] : [])) : []),
      ]);
      this.classes = classes.data.filter((klass) => ownIds.has(klass.id));
    }
    await this.#fetch();
  }

  // Answers that arrive after a newer choice are dropped, so a slow reply never replaces a newer one.
  async #fetch() {
    const period = this.period.resolve();
    if (!period) return;
    const request = ++this.#request;
    if ("problem" in period) {
      this.message = period.problem;
      this.status = LoadStatus.INVALID;
      return;
    }
    this.status = LoadStatus.LOADING;
    const result = await fetchAttendanceOverview(period.range.from, period.range.to, {
      unitId: this.unit === ClassFilterValue.ALL ? undefined : this.unit,
      gradeId: this.grade === ClassFilterValue.ALL ? undefined : this.grade,
    });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.truncated = period.truncated === true;
    this.message = null;
    this.status = LoadStatus.OK;
  }

  setUnit(value: string) {
    this.unit = value;
    // A grade the new unit does not have is dropped, instead of asking for a class that can not exist.
    if (!this.gradeOptions.some((option) => option.value === this.grade)) this.grade = ClassFilterValue.ALL;
    return this.#fetch();
  }

  setGrade(value: string) {
    this.grade = value;
    return this.#fetch();
  }

  async setYear(yearId: string) {
    if (!this.#wide) return;
    const year = this.years.find((item) => item.id === yearId);
    if (!year) return;
    this.year = year;
    this.period.setYear(year);
    const classes = await fetchClasses(year.id);
    if (classes.status !== LoadStatus.OK) {
      this.status = classes.status;
      return;
    }
    this.classes = classes.data;
    this.unit = ClassFilterValue.ALL;
    this.grade = ClassFilterValue.ALL;
    await this.#fetch();
  }

  resetFilters() {
    this.unit = ClassFilterValue.ALL;
    this.grade = ClassFilterValue.ALL;
    return this.#fetch();
  }

  reload() {
    return this.load();
  }
}
