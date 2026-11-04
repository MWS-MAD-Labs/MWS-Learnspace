import { ATTENDANCE_STATUS_LABEL, AttendanceStatus, STATUSES_NEEDING_NOTES } from "#lib/constants/attendance.ts";
import { AttendanceText, ClassText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { AttendanceRecord, AttendanceSaveRecord } from "#lib/validation/attendance.ts";
import { isIsoDate, isWeekday } from "./school-date.ts";

// What the teacher has picked for one student, before submitting.
export type DraftRow = { status: AttendanceStatus | null; minutes_late: number | null; notes: string };
export type Draft = Record<string, DraftRow>;

export const toDraftRow = (record: AttendanceRecord): DraftRow => ({
  status: record.status,
  minutes_late: record.minutes_late,
  notes: record.notes ?? "",
});

export const toDraft = (records: AttendanceRecord[]): Draft =>
  Object.fromEntries(records.map((record) => [record.student.id, toDraftRow(record)]));

export const sameDraftRow = (left: DraftRow, right: DraftRow) =>
  left.status === right.status && left.minutes_late === right.minutes_late && left.notes.trim() === right.notes.trim();

// Rows still open for the first submit. Submitted rows are locked; only a correction changes them.
export const isOpenRow = (record: AttendanceRecord) => record.can_edit && !record.submitted;

export const toSaveRecord = (studentId: string, row: DraftRow & { status: AttendanceStatus }): AttendanceSaveRecord => ({
  student_id: studentId,
  status: row.status,
  ...(row.status === AttendanceStatus.LATE && row.minutes_late !== null ? { minutes_late: row.minutes_late } : {}),
  notes: row.notes.trim() || null,
});

// Only open rows that have a status are sent; the rest stay as they are.
export function changedRecords(records: AttendanceRecord[], draft: Draft): AttendanceSaveRecord[] {
  return records.flatMap((record) => {
    const row = draft[record.student.id];
    return isOpenRow(record) && row?.status ? [toSaveRecord(record.student.id, { ...row, status: row.status })] : [];
  });
}

// Open rows without a status start as Present: most of a class is there, so the teacher only changes who is not.
export function withDefaults(records: AttendanceRecord[], draft: Draft): Draft {
  const filled = { ...draft };
  for (const record of records) {
    const row = filled[record.student.id];
    if (isOpenRow(record) && row && row.status === null) filled[record.student.id] = { ...row, status: AttendanceStatus.PRESENT, minutes_late: null };
  }
  return filled;
}

// After a reload, rows still open keep what the teacher picked; the rest come from the server.
export function mergeDraftAfterReload(records: AttendanceRecord[], previous: Draft): Draft {
  const fresh = toDraft(records);
  for (const record of records) {
    const kept = previous[record.student.id];
    if (isOpenRow(record) && kept) fresh[record.student.id] = kept;
  }
  return fresh;
}

export type RowErrors = { minutes?: string; notes?: string };

// Same limits as the server, so a bad value never leaves the browser.
export function draftRowErrors(row: DraftRow): RowErrors {
  const errors: RowErrors = {};
  const { minutes_late: minutes } = row;
  if (row.status === AttendanceStatus.LATE && minutes !== null) {
    if (!Number.isInteger(minutes) || minutes < LIMITS.MINUTES_LATE_MIN || minutes > LIMITS.MINUTES_LATE_MAX) {
      errors.minutes = AttendanceText.MINUTES_RANGE;
    }
  }
  const notes = row.notes.trim();
  if (row.status && STATUSES_NEEDING_NOTES.includes(row.status) && notes === "") errors.notes = AttendanceText.NOTES_REQUIRED;
  else if (notes.length > LIMITS.ATTENDANCE_NOTES_MAX) errors.notes = AttendanceText.NOTES_TOO_LONG;
  return errors;
}

export const hasRowErrors = (errors: RowErrors) => Object.keys(errors).length > 0;

export function reasonError(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed === "") return AttendanceText.REASON_REQUIRED;
  return trimmed.length > LIMITS.CORRECTION_REASON_MAX ? AttendanceText.REASON_TOO_LONG : null;
}

// "18 Present, 1 Late", only the statuses that occur.
export const statusBreakdown = (statuses: AttendanceStatus[]) => {
  const { counts } = summarize(statuses);
  return Object.values(AttendanceStatus)
    .filter((status) => counts[status] > 0)
    .map((status) => `${counts[status]} ${ATTENDANCE_STATUS_LABEL[status]}`)
    .join(", ");
};

export const submitSummary = (count: number, breakdown = "") =>
  `${AttendanceText.SUBMIT_FOR} ${count} ${count === 1 ? ClassText.STUDENT_COUNT_ONE : ClassText.STUDENT_COUNT_MANY}${breakdown ? ` (${breakdown})` : ""}? ${AttendanceText.LOCKED_NOTE}`;

export type AttendanceTotals = { counts: Record<AttendanceStatus, number>; notRecorded: number };

export function summarize(statuses: (AttendanceStatus | null)[]): AttendanceTotals {
  const counts = Object.fromEntries(Object.values(AttendanceStatus).map((status) => [status, 0])) as Record<AttendanceStatus, number>;
  let notRecorded = 0;
  for (const status of statuses) {
    if (status) counts[status] += 1;
    else notRecorded += 1;
  }
  return { counts, notRecorded };
}

// Empty or not a number means "no minutes given".
export const parseMinutes = (value: string): number | null => (value.trim() === "" ? null : Number(value));

// holidayName tells whether a day is a school holiday, and which.
export type DateBounds = { today: string; yearStart: string; holidayName?: (date: string) => string | null };

// Same rules as the server; checked first so a bad link never calls the API.
export function attendanceDateProblem(date: string, bounds: DateBounds): string | null {
  if (!isIsoDate(date)) return AttendanceText.INVALID_DATE;
  if (!isWeekday(date)) return AttendanceText.WEEKEND;
  if (date > bounds.today) return AttendanceText.FUTURE_DATE;
  if (date < bounds.yearStart) return AttendanceText.BEFORE_YEAR;
  const holiday = bounds.holidayName?.(date);
  if (holiday) return `${AttendanceText.HOLIDAY}: ${holiday}`;
  return null;
}
