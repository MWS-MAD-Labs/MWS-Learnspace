import { SvelteSet } from "svelte/reactivity";
import { fetchReportTracker } from "#lib/api/class-report-api.ts";
import { approveNarratives } from "#lib/api/class-narrative-api.ts";
import { ReportTrackerText, TrackerState } from "#lib/constants/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { ClassFilterValue, LoadStatus } from "#lib/constants/academic.ts";
import { shiftMonth } from "#lib/utils/class-report.ts";
import { approveMessage, rowApprovals, trackerApprovals, approvalKey, filterTracker, trackerChoiceOptions, trackerColumns, trackerReportLabel, trackerState, trackerStatusOptions } from "#lib/utils/report-tracker.ts";
import { ClassTableText } from "#lib/constants/copy.ts";
import { monthLabel } from "#lib/utils/class-report.ts";
import type { ReportTrackerItem } from "#lib/validation/class-report.ts";
import { schoolToday } from "./attendance-day.svelte.ts";
import { TableViewState } from "./table-view.svelte.ts";
import { attention } from "./attention.svelte.ts";
import { WaitingReportsState } from "./waiting-reports.svelte.ts";
import { NarrativeKind } from "#lib/constants/class-narrative.ts";

// The tracker of the reports of every class for one month, the current one first; a month ahead has nothing yet.
export class ReportTrackerState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  readonly current = schoolToday().slice(0, 7);
  month = $state("");
  items = $state<ReportTrackerItem[]>([]);
  deadline = $state<string | null>(null);
  // What waits for the person in any month, above the table of one month.
  readonly waiting = new WaitingReportsState({ classes: true, iep: false });
  unit = $state<string>(ClassFilterValue.ALL);
  trackerStatus = $state<string>(ClassFilterValue.ALL);

  constructor(month: string | null = null) {
    this.month = month && month < this.current ? month : this.current;
  }

  readonly filtered = $derived(filterTracker(this.items, { unit: this.unit, status: this.trackerStatus }));
  readonly view = new TableViewState<ReportTrackerItem>({
    rows: () => this.filtered,
    searchTexts: (row) => [row.class.name],
    sortValue: (row) => row.class.name,
    initialSort: null,
  });
  // Every class of a year has the same report in a month; the first one names it.
  readonly reportName = $derived(trackerReportLabel(this.month, this.items[0]?.kind ?? NarrativeKind.MONTHLY, this.items[0]?.semester ?? null));
  readonly unitOptions = $derived([...new Set(this.items.map((item) => item.class.unit_name).filter((unit): unit is string => unit !== null))].sort());
  readonly unitChoices = $derived(trackerChoiceOptions(ClassTableText.ALL_UNITS, this.unitOptions));
  readonly statusChoices = trackerStatusOptions();
  readonly monthText = $derived(monthLabel(this.month));
  readonly canNext = $derived(this.month < this.current);
  // The narratives waiting for this reviewer; a class is ticked to approve all of its own together with others, and why one was not is kept by narrative.
  readonly approvals = $derived(trackerApprovals(this.items, this.month));
  readonly columns = $derived(trackerColumns(this.approvals.length > 0));
  // Every one of them is at the sign-off, or some are still reviewed.
  readonly approveLabel = $derived(this.items.every((item) => rowApprovals(item, this.month).length === 0 || trackerState(item.report) === TrackerState.SIGN_OFF) ? ReportTrackerText.SIGN_OFF_SELECTED : ReportTrackerText.APPROVE_SELECTED);
  readonly selected = new SvelteSet<string>();
  failures = $state<Record<string, string>>({});
  approving = $state(false);
  readonly chosen = $derived(this.items.filter((item) => this.selected.has(item.class.id)).flatMap((item) => rowApprovals(item, this.month)));
  // The classes shown that have something to approve.
  readonly pickable = $derived(this.filtered.filter((item) => rowApprovals(item, this.month).length > 0).map((item) => item.class.id));
  readonly allSelected = $derived(this.pickable.length > 0 && this.pickable.every((id) => this.selected.has(id)));
  // Nothing ticked, or more than one request takes, approves nothing.
  readonly canApprove = $derived(!this.approving && this.chosen.length > 0 && this.chosen.length <= LIMITS.NARRATIVE_BATCH_MAX);
  readonly filtersChanged = $derived(this.unit !== ClassFilterValue.ALL || this.trackerStatus !== ClassFilterValue.ALL);

  // One month of the table; `waiting` is read with the page and after a decision only.
  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchReportTracker(this.month);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.items = result.data.items;
    this.deadline = result.data.fill_deadline;
    const waiting = new Set(this.items.filter((item) => rowApprovals(item, this.month).length > 0).map((item) => item.class.id));
    for (const id of [...this.selected]) if (!waiting.has(id)) this.selected.delete(id);
    this.status = LoadStatus.OK;
  }

  toggle(classId: string) {
    if (this.selected.has(classId)) this.selected.delete(classId);
    else this.selected.add(classId);
  }

  toggleAll() {
    if (this.allSelected) this.selected.clear();
    else for (const id of this.pickable) this.selected.add(id);
  }

  async approveSelected() {
    if (!this.canApprove) return;
    const chosen = this.chosen;
    if (!(await confirm.ask({ title: ReportTrackerText.CONFIRM_TITLE, message: approveMessage(chosen.length), confirmLabel: ReportTrackerText.APPROVE }))) return;
    this.approving = true;
    const result = await approveNarratives(chosen);
    this.approving = false;
    if (result.status !== LoadStatus.OK) {
      toast.error("message" in result ? result.message : ReportTrackerText.APPROVE_FAILED);
      return;
    }
    const failed = result.data.filter((row) => !row.approved);
    this.failures = Object.fromEntries(failed.map((row) => [approvalKey(row), row.error ?? ReportTrackerText.APPROVE_FAILED]));
    const done = result.data.length - failed.length;
    if (done > 0) toast.success(`${done} ${done === 1 ? ReportTrackerText.APPROVED_ONE : ReportTrackerText.APPROVED_MANY}`);
    if (failed.length > 0) toast.error(`${failed.length} ${failed.length === 1 ? ReportTrackerText.NOT_APPROVED_ONE : ReportTrackerText.NOT_APPROVED_MANY}`);
    this.selected.clear();
    attention.again();
    void this.waiting.load();
    await this.load();
  }

  step(by: 1 | -1) {
    const next = shiftMonth(this.month, by);
    if (next > this.current) return;
    this.month = next;
    this.selected.clear();
    this.failures = {};
    this.view.goTo(1);
    void this.load();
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
    this.unit = ClassFilterValue.ALL;
    this.trackerStatus = ClassFilterValue.ALL;
    this.view.goTo(1);
  }
}
