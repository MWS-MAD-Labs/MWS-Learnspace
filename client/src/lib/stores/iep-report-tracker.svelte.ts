import { fetchIepReportTracker } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ReviewKind } from "#lib/constants/class-narrative.ts";
import { ClassTableText } from "#lib/constants/copy.ts";
import { monthLabel, readMonth, shiftMonth } from "#lib/utils/class-report.ts";
import { filterIepTracker, IepTrackerParam, iepTrackerColumns, isTrackerKind, kindOptions, NO_FILTERS, readDay, statesNotOf, weekOptions } from "#lib/utils/iep-report-tracker.ts";
import { trackerChoiceOptions, trackerStatusOptions, type TrackerFilters } from "#lib/utils/report-tracker.ts";
import type { IepReportTracker, IepReportTrackerItem, IepTrackerKind } from "#lib/validation/iep-report-tracker.ts";
import { schoolToday } from "./attendance-day.svelte.ts";
import { TableViewState } from "./table-view.svelte.ts";
import { WaitingReportsState } from "./waiting-reports.svelte.ts";

// The tracker of one kind of IEP document of every student for one month, the current one first.
export class IepReportTrackerState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  readonly current = schoolToday().slice(0, 7);
  month = $state("");
  kind = $state<IepTrackerKind>(ReviewKind.IEP_MONTHLY);
  week = $state<string | null>(null);
  data = $state.raw<IepReportTracker | null>(null);
  filters = $state<TrackerFilters>(NO_FILTERS);
  // What waits for the person in any month, above the table of one month.
  readonly waiting = new WaitingReportsState({ classes: false, iep: true });
  #request = 0;

  constructor(search: Pick<URLSearchParams, "get"> = new URLSearchParams()) {
    const asked = search.get(IepTrackerParam.MONTH);
    const kind = search.get(IepTrackerParam.KIND);
    this.month = (asked && readMonth(asked)) || this.current;
    if (isTrackerKind(kind)) this.kind = kind;
    this.week = readDay(search.get(IepTrackerParam.WEEK));
  }

  readonly items = $derived(this.data?.items ?? []);
  readonly filtered = $derived(filterIepTracker(this.items, this.filters));
  readonly view = new TableViewState<IepReportTrackerItem>({
    rows: () => this.filtered,
    searchTexts: (row) => [row.student.full_name],
    sortValue: (row) => row.student.full_name,
    initialSort: null,
  });
  readonly monthText = $derived(monthLabel(this.month));
  // A semester ahead that is already prepared can be opened; other months ahead have nothing yet.
  readonly canNext = $derived(this.month < (this.data?.last_month ?? this.current));
  readonly kinds = $derived(kindOptions(this.data?.kinds ?? []));
  readonly weeks = $derived(this.kind === ReviewKind.IEP_WEEKLY ? weekOptions(this.data?.weeks ?? []) : []);
  readonly columns = $derived(iepTrackerColumns(this.kind));
  readonly unitChoices = $derived(trackerChoiceOptions(ClassTableText.ALL_UNITS, [...new Set(this.items.map((item) => item.unit_name).filter((unit): unit is string => unit !== null))].sort()));
  readonly statusChoices = $derived(trackerStatusOptions(statesNotOf(this.kind)));
  readonly filtersChanged = $derived(this.filters.unit !== NO_FILTERS.unit || this.filters.status !== NO_FILTERS.status);

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchIepReportTracker({ month: this.month, kind: this.kind, ...(this.week ? { week: this.week } : {}) });
    // Another month or kind was asked for meanwhile.
    if (request !== this.#request) return;
    if (result.status === LoadStatus.OK) {
      this.data = result.data;
      // The server shows the monthly reports where the month does not have the kind asked for.
      this.kind = result.data.kind;
      this.week = result.data.week;
    }
    this.status = result.status;
  }

  step(by: 1 | -1) {
    if (by === 1 && !this.canNext) return;
    this.month = shiftMonth(this.month, by);
    this.week = null;
    this.#again();
  }

  setKind(value: string) {
    if (!isTrackerKind(value)) return;
    this.kind = value;
    this.week = null;
    // A state the kind does not have would hide every row.
    this.filters = { ...this.filters, status: NO_FILTERS.status };
    this.#again();
  }

  setWeek(value: string) {
    this.week = value;
    this.#again();
  }

  setFilters(change: Partial<TrackerFilters>) {
    this.filters = { ...this.filters, ...change };
    this.view.goTo(1);
  }

  resetFilters() {
    this.setFilters(NO_FILTERS);
  }

  #again() {
    this.view.goTo(1);
    void this.load();
  }
}
