import { AttendanceStatus } from "#lib/constants/attendance.ts";
import type { DraftRow } from "#lib/utils/attendance.ts";

// Where the selection reads rows from and writes the picked status to.
type SelectionSource = {
  // Selectable rows on the page shown.
  pageIds: () => string[];
  // Selectable rows across every page of the current search.
  filteredIds: () => string[];
  // Selectable rows on the whole day, whatever the search.
  openIds: () => string[];
  apply: (ids: string[], row: DraftRow & { status: AttendanceStatus }) => void;
};

// Row selection and setting a status on the selected rows. The selection survives search and paging.
export class AttendanceSelectionState {
  selected = $state<string[]>([]);
  readonly #source: SelectionSource;

  constructor(source: SelectionSource) {
    this.#source = source;
  }

  readonly #selectedSet = $derived(new Set(this.selected));
  readonly count = $derived(this.selected.length);
  readonly pageEligibleCount = $derived.by(() => this.#source.pageIds().length);
  readonly pageSelectedCount = $derived.by(() => this.#source.pageIds().filter((id) => this.#selectedSet.has(id)).length);
  readonly pageAllSelected = $derived.by(() => this.#source.pageIds().length > 0 && this.pageSelectedCount === this.#source.pageIds().length);
  readonly pageSomeSelected = $derived(this.pageSelectedCount > 0 && !this.pageAllSelected);
  // How many matching rows are not selected yet, for the Select All action.
  readonly unselectedMatching = $derived.by(() => this.#source.filteredIds().filter((id) => !this.#selectedSet.has(id)).length);
  readonly matchingCount = $derived.by(() => this.#source.filteredIds().length);

  isSelected(studentId: string) {
    return this.#selectedSet.has(studentId);
  }

  toggle(studentId: string, checked: boolean) {
    this.selected = checked ? [...new Set([...this.selected, studentId])] : this.selected.filter((id) => id !== studentId);
  }

  togglePage(checked: boolean) {
    const pageIds = this.#source.pageIds();
    const drop = new Set(pageIds);
    this.selected = checked ? [...new Set([...this.selected, ...pageIds])] : this.selected.filter((id) => !drop.has(id));
  }

  selectAllMatching() {
    this.selected = [...new Set([...this.selected, ...this.#source.filteredIds()])];
  }

  clear() {
    this.selected = [];
  }

  // Drops rows that are no longer selectable, such as ones submitted after a reload.
  prune() {
    const open = new Set(this.#source.openIds());
    this.selected = this.selected.filter((id) => open.has(id));
  }

  // Sets the status on every selected row at once. Late, Sick and Excused get their notes at the review step.
  applyStatus(status: AttendanceStatus) {
    if (this.selected.length === 0) return;
    this.#source.apply(this.selected, { status, notes: "", minutes_late: null });
    this.selected = [];
  }
}
