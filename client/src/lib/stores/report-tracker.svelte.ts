import { fetchReportTracker } from "#lib/api/class-report-api.ts";
import { ClassFilterValue, LoadStatus } from "#lib/constants/academic.ts";
import { shiftMonth } from "#lib/utils/class-report.ts";
import { filterTracker, trackerChoiceOptions, trackerColumns, trackerMeta, trackerStats, trackerStatusOptions } from "#lib/utils/report-tracker.ts";
import { ClassTableText } from "#lib/constants/copy.ts";
import { monthLabel } from "#lib/utils/class-report.ts";
import type { ReportTrackerItem } from "#lib/validation/class-report.ts";
import { schoolToday } from "./attendance-day.svelte.ts";
import { TableViewState } from "./table-view.svelte.ts";

// The tracker of the reports of every class for one month, the current one first; a month ahead has nothing yet.
export class ReportTrackerState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  readonly current = schoolToday().slice(0, 7);
  month = $state(this.current);
  items = $state<ReportTrackerItem[]>([]);
  grade = $state<string>(ClassFilterValue.ALL);
  unit = $state<string>(ClassFilterValue.ALL);
  trackerStatus = $state<string>(ClassFilterValue.ALL);

  readonly filtered = $derived(filterTracker(this.items, { grade: this.grade, unit: this.unit, status: this.trackerStatus }));
  readonly view = new TableViewState<ReportTrackerItem>({
    rows: () => this.filtered,
    searchTexts: (row) => [row.class.name],
    sortValue: (row) => row.class.name,
    initialSort: null,
  });
  readonly stats = $derived(trackerStats(this.items));
  // Every class of a year shares its semester; the first one names the columns.
  readonly columns = $derived(trackerColumns(this.month, this.items.find((item) => item.semester)?.semester ?? null));
  readonly gradeOptions = $derived([...new Set(this.items.map((item) => item.class.grade_name))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })));
  readonly unitOptions = $derived([...new Set(this.items.map((item) => item.class.unit_name).filter((unit): unit is string => unit !== null))].sort());
  readonly gradeChoices = $derived(trackerChoiceOptions(ClassTableText.ALL_GRADES, this.gradeOptions));
  readonly unitChoices = $derived(trackerChoiceOptions(ClassTableText.ALL_UNITS, this.unitOptions));
  readonly statusChoices = trackerStatusOptions();
  readonly monthText = $derived(monthLabel(this.month));
  readonly meta = $derived(trackerMeta(this.filtered.length));
  readonly canNext = $derived(this.month < this.current);
  readonly filtersChanged = $derived(this.grade !== ClassFilterValue.ALL || this.unit !== ClassFilterValue.ALL || this.trackerStatus !== ClassFilterValue.ALL);

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchReportTracker(this.month);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.items = result.data.items;
    this.status = LoadStatus.OK;
  }

  step(by: 1 | -1) {
    const next = shiftMonth(this.month, by);
    if (next > this.current) return;
    this.month = next;
    this.view.goTo(1);
    void this.load();
  }

  setGrade(value: string) {
    this.grade = value;
    this.view.goTo(1);
  }

  setUnit(value: string) {
    this.unit = value;
    this.view.goTo(1);
  }

  setStatus(value: string) {
    this.trackerStatus = value;
    this.view.goTo(1);
  }

  resetFilters() {
    this.grade = ClassFilterValue.ALL;
    this.unit = ClassFilterValue.ALL;
    this.trackerStatus = ClassFilterValue.ALL;
    this.view.goTo(1);
  }
}

