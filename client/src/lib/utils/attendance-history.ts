import type { AttendanceChange } from "#lib/validation/attendance.ts";
import type { DraftRow } from "./attendance.ts";

export enum HistoryKind {
  SUBMITTED = "submitted",
  CORRECTED = "corrected",
}

export type HistoryItem = {
  // Entries have no id, so the position in the server's order keys them.
  key: string;
  entry: AttendanceChange;
  kind: HistoryKind;
  // The newest entry is the version in force, so there is nothing to restore.
  latest: boolean;
  // The values this entry left behind, for Restore This Version.
  restoreRow: DraftRow;
};

// The server sends oldest first; an audit log reads newest first.
export function historyItems(entries: readonly AttendanceChange[]): HistoryItem[] {
  return entries
    .map((entry, index) => ({
      key: String(index),
      entry,
      kind: entry.previous === null ? HistoryKind.SUBMITTED : HistoryKind.CORRECTED,
      latest: index === entries.length - 1,
      restoreRow: { status: entry.current.status, minutes_late: entry.current.minutes_late, notes: entry.current.notes ?? "" },
    }))
    .reverse();
}
