import { fetchAttendanceOverview } from "#lib/api/attendance-api.ts";
import { fetchAcademicYears, fetchClasses } from "#lib/api/academic-api.ts";
import { ClassFilterValue, LoadStatus } from "#lib/constants/academic.ts";
import { ClassAnalyticsColumn } from "#lib/utils/class-analytics.ts";
import { SortDirection } from "#lib/constants/ui.ts";
import {
  analyticsSearchTexts,
  analyticsSortValue,
  analyticsTotals,
  joinClassAnalytics,
  type ClassAnalyticsRow,
} from "#lib/utils/class-analytics.ts";
import { classCoverages, COMPARISON_CLASSES_SHOWN } from "#lib/utils/recap-chart.ts";
import { toClassTableRow } from "#lib/utils/academic.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import { RecapChoice } from "#lib/utils/recap-period.ts";
import { RecapPeriodState } from "./recap-period.svelte.ts";
import { TableViewState } from "./table-view.svelte.ts";

export class ClassAnalyticsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  rows = $state<ClassAnalyticsRow[]>([]);
  year = $state<AcademicYear | null>(null);
  grade = $state<string>(ClassFilterValue.ALL);
  unit = $state<string>(ClassFilterValue.ALL);
  message = $state<string | null>(null);
  truncated = $state(false);
  #request = 0;
  readonly period = new RecapPeriodState(() => this.#fetch(), RecapChoice.DAY);
  readonly view = new TableViewState<ClassAnalyticsRow>({
    rows: () => this.filteredRows,
    searchTexts: analyticsSearchTexts,
    sortValue: analyticsSortValue,
    initialSort: { key: ClassAnalyticsColumn.CLASS, direction: SortDirection.ASC },
  });

  readonly filteredRows = $derived.by(() =>
    this.rows.filter(
      (row) =>
        (this.grade === ClassFilterValue.ALL || row.grade === this.grade) &&
        (this.unit === ClassFilterValue.ALL || (row.unit ?? "") === this.unit),
    ),
  );
  readonly gradeOptions = $derived([...new Set(this.rows.map((row) => row.grade))].sort());
  readonly unitOptions = $derived([...new Set(this.rows.map((row) => row.unit).filter((unit): unit is string => unit !== null))].sort());
  readonly totals = $derived(analyticsTotals(this.view.filtered));
  readonly chart = $derived(classCoverages(this.view.filtered, COMPARISON_CLASSES_SHOWN));
  readonly day = $derived(this.period.choice === RecapChoice.DAY);

  async load() {
    this.status = LoadStatus.LOADING;
    const [years, classes] = await Promise.all([fetchAcademicYears(), fetchClasses()]);
    if (years.status !== LoadStatus.OK) {
      this.status = years.status;
      return;
    }
    if (classes.status !== LoadStatus.OK) {
      this.status = classes.status;
      return;
    }
    this.year = years.data.find((year) => year.is_active) ?? null;
    if (!this.year) {
      this.status = LoadStatus.INVALID;
      return;
    }
    this.period.year = this.year;
    const classRows = classes.data.map((klass) => toClassTableRow(klass, this.year?.name ?? null));
    this.rows = classRows.map((row) => ({
      ...row,
      students: 0,
      totals: { PRESENT: 0, LATE: 0, SICK: 0, EXCUSED_ABSENCE: 0, UNEXCUSED_ABSENCE: 0, NOT_RECORDED: 0 },
      rate: null,
    }));
    await this.#fetch();
  }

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
    const result = await fetchAttendanceOverview(period.range.from, period.range.to);
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.rows = joinClassAnalytics(this.rows, result.data);
    this.truncated = period.truncated === true;
    this.message = null;
    this.status = LoadStatus.OK;
  }

  setGrade(value: string) {
    this.grade = value;
    this.view.goTo(1);
  }

  setUnit(value: string) {
    this.unit = value;
    this.view.goTo(1);
  }

  resetFilters() {
    this.grade = ClassFilterValue.ALL;
    this.unit = ClassFilterValue.ALL;
    this.view.setSearch("");
  }

  reload() {
    return this.load();
  }
}
