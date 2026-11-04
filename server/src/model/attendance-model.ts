import type { AttendanceChange, AttendanceRecord, AttendanceStatus, Student, User } from "../generated/prisma/client";
import { EMPTY_ATTENDANCE_VERSION } from "../constants/attendance";
import { formatIsoDate } from "../utils/date";

export type AttendanceRecordResponse = {
  student: { id: string; nis: string | null; full_name: string; nick_name: string };
  status: AttendanceStatus | null;
  minutes_late: number | null;
  notes: string | null;
  updated_at: string | null;
  submitted: boolean;
  submitted_at: string | null;
  corrected: boolean;
  // For a submitted record: true when the user may ask for a correction.
  can_edit: boolean;
  // The correction request waiting for a decision, if any.
  pending_correction: string | null;
};

export type AttendanceDayResponse = {
  date: string;
  version: string;
  can_edit: boolean;
  academic_year: { start_date: string; end_date: string | null };
  records: AttendanceRecordResponse[];
};

export type AttendanceSaveResponse = { date: string; version: string; saved_count: number };

type AttendanceValues = { status: AttendanceStatus; minutes_late: number | null; notes: string | null };

export type AttendanceChangeResponse = {
  changed_at: string;
  changed_by: string;
  changed_by_name: string | null;
  // Who approved the correction, null for a first submit.
  approved_by: string | null;
  approved_by_name: string | null;
  previous: AttendanceValues | null;
  current: AttendanceValues;
  reason: string | null;
};

export type RecordWithChangeCount = AttendanceRecord & { _count: { changes: number } };

type Person = Pick<User, "email" | "full_name">;

// Changes whenever a record of the day is added or saved, so a stale save can be refused.
export function attendanceVersion(records: Pick<AttendanceRecord, "updated_at">[]): string {
  if (records.length === 0) return EMPTY_ATTENDANCE_VERSION;
  const latest = Math.max(...records.map((record) => record.updated_at.getTime()));
  return `${records.length}-${latest}`;
}

// More than one change means the first submit was corrected afterwards.
export function toAttendanceRecordResponse(
  student: Student,
  record: RecordWithChangeCount | undefined,
  canEdit: boolean,
  pendingCorrection: string | null = null,
): AttendanceRecordResponse {
  return {
    student: { id: student.id, nis: student.nis, full_name: student.full_name, nick_name: student.nick_name },
    status: record?.status ?? null,
    minutes_late: record?.minutes_late ?? null,
    notes: record?.notes ?? null,
    updated_at: record ? record.updated_at.toISOString() : null,
    submitted: Boolean(record),
    submitted_at: record ? record.created_at.toISOString() : null,
    corrected: (record?._count.changes ?? 0) > 1,
    can_edit: canEdit,
    pending_correction: pendingCorrection,
  };
}

export const toAcademicYearRange = (year: { start_date: Date; end_date: Date | null }) => ({
  start_date: formatIsoDate(year.start_date),
  end_date: year.end_date ? formatIsoDate(year.end_date) : null,
});

export function toAttendanceChangeResponse(change: AttendanceChange & { changed_by: Person; approved_by: Person | null }): AttendanceChangeResponse {
  return {
    changed_at: change.created_at.toISOString(),
    changed_by: change.changed_by.email,
    changed_by_name: change.changed_by.full_name,
    approved_by: change.approved_by?.email ?? null,
    approved_by_name: change.approved_by?.full_name ?? null,
    previous: change.previous_status
      ? { status: change.previous_status, minutes_late: change.previous_minutes_late, notes: change.previous_notes }
      : null,
    current: { status: change.status, minutes_late: change.minutes_late, notes: change.notes },
    reason: change.reason,
  };
}
