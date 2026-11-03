import { LoadStatus } from "#lib/constants/academic.ts";
import { historyItems } from "#lib/utils/attendance-history.ts";
import type { AttendanceChange, AttendanceRecord } from "#lib/validation/attendance.ts";

// The Details dialog of one student: the record, and its history once that is loaded.
// Only a submitted record has a history.
export class AttendanceDetailsState {
  readonly record: AttendanceRecord;
  historyStatus = $state<LoadStatus | null>(null);
  entries = $state<AttendanceChange[]>([]);

  constructor(record: AttendanceRecord) {
    this.record = record;
    if (record.submitted) this.historyStatus = LoadStatus.LOADING;
  }

  readonly items = $derived(historyItems(this.entries));

  finishHistory(status: LoadStatus, entries: AttendanceChange[] = []) {
    this.historyStatus = status;
    this.entries = status === LoadStatus.OK ? entries : [];
  }
}
