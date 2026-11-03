import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { draftRowErrors, hasRowErrors, parseMinutes, type DraftRow, type RowErrors } from "#lib/utils/attendance.ts";

type BulkEdit = { status: AttendanceStatus | null; notes: string; minutes: string };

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

// Row selection and the bulk Set Status dialog. The selection survives search and paging.
export class AttendanceSelectionState {
  selected = $state<string[]>([]);
  bulk = $state<BulkEdit | null>(null);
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

  readonly bulkErrors = $derived<RowErrors>(
    this.bulk?.status
      ? draftRowErrors({ status: this.bulk.status, notes: this.bulk.notes, minutes_late: parseMinutes(this.bulk.minutes) })
      : {},
  );
  readonly canApplyBulk = $derived(
    this.bulk !== null && this.bulk.status !== null && this.selected.length > 0 && !hasRowErrors(this.bulkErrors),
  );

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
    this.bulk = null;
  }

  // Drops rows that are no longer selectable, such as ones submitted after a reload.
  prune() {
    const open = new Set(this.#source.openIds());
    this.selected = this.selected.filter((id) => open.has(id));
    if (this.selected.length === 0) this.bulk = null;
  }

  openBulk() {
    if (this.selected.length > 0) this.bulk = { status: null, notes: "", minutes: "" };
  }

  closeBulk() {
    this.bulk = null;
  }

  setBulkStatus(status: AttendanceStatus) {
    if (this.bulk) this.bulk = { ...this.bulk, status, minutes: status === AttendanceStatus.LATE ? this.bulk.minutes : "" };
  }

  setBulkNotes(notes: string) {
    if (this.bulk) this.bulk = { ...this.bulk, notes };
  }

  setBulkMinutes(minutes: string) {
    if (this.bulk) this.bulk = { ...this.bulk, minutes };
  }

  applyBulk() {
    if (!this.bulk?.status || !this.canApplyBulk) return;
    const { status, notes } = this.bulk;
    const late = status === AttendanceStatus.LATE;
    this.#source.apply(this.selected, { status, notes, minutes_late: late ? parseMinutes(this.bulk.minutes) : null });
    this.clear();
  }
}
