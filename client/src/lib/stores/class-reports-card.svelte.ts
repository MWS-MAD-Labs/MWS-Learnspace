import { fetchAcademicYears, fetchClasses } from "#lib/api/academic-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
import { ClassReportState } from "#lib/stores/class-report.svelte.ts";
import { MidReportState } from "#lib/stores/mid-report.svelte.ts";
import { periodMonthsOf } from "#lib/utils/school-date.ts";
import { REPORT_CHOICE_LABEL, monthlyRow, periodRow, periodsInSeason, stillInSeason, type ReportsRow } from "#lib/utils/class-reports-overview.ts";

export type ReportChoice = PeriodKind | "monthly";
type Period = { kind: PeriodKind; semesterId: string; endsThisMonth: boolean; state: MidReportState };

// The Reports card of the class Overview: the monthly report of this month, and a Mid Semester or Semester report only in its season. With more than one, one is shown at a time.
// The month of a Mid Semester or Semester report has no monthly one.
export class ClassReportsCardState {
  periods = $state.raw<Period[]>([]);
  picked = $state<ReportChoice | null>(null);

  monthly = $state.raw<ClassReportState | null>(null);
  #read = $state(false);

  constructor(
    readonly classId: string,
    readonly today: string = schoolToday(),
  ) {}

  readonly rows = $derived.by(() => this.#rows());

  #rows() {
    const periods = this.periods.flatMap(({ kind, endsThisMonth, state }) =>
      state.status === LoadStatus.OK && state.report && state.overview && stillInSeason(state.report, endsThisMonth) ? [{ choice: kind as ReportChoice, row: periodRow(kind, this.classId, state.report, state.overview) }] : [],
    );
    const report = this.monthly;
    const monthly = report?.status === LoadStatus.OK && report.report && report.overview ? [{ choice: "monthly" as ReportChoice, row: monthlyRow(this.classId, report.report, report.overview) }] : [];
    return [...periods, ...monthly] as { choice: ReportChoice; row: ReportsRow }[];
  }

  readonly choices = $derived(this.rows.map(({ choice }) => ({ value: choice, label: REPORT_CHOICE_LABEL[choice] })));
  // The period report first, its deadline being the one that matters, until another is picked.
  readonly selected = $derived(this.rows.find(({ choice }) => choice === this.picked) ?? this.rows[0] ?? null);
  readonly loading = $derived.by(() => this.#loading());

  #loading() {
    return !this.#read || this.monthly?.status === LoadStatus.LOADING || this.periods.some(({ state }) => state.status === LoadStatus.LOADING);
  }

  async load() {
    const [classes, years] = await Promise.all([fetchClasses(), fetchAcademicYears()]);
    this.#read = true;
    if (classes.status !== LoadStatus.OK || years.status !== LoadStatus.OK) return;
    const klass = classes.data.find((item) => item.id === this.classId);
    const year = years.data.find((row) => row.id === klass?.academic_year_id) ?? null;
    const semesters = year?.semesters ?? [];
    const month = this.today.slice(0, 7);
    if (!periodMonthsOf(year).includes(month)) {
      this.monthly = new ClassReportState(this.classId, month);
      void this.monthly.load();
    }
    this.periods = periodsInSeason(semesters, this.today).map((season) => ({ ...season, state: new MidReportState(this.classId, this.today, season.kind) }));
    await Promise.all(this.periods.map(({ state, semesterId }) => state.load(semesterId)));
  }
}
