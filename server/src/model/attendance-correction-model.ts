import type { AttendanceCorrectionRequest, AttendanceCorrectionStatus, AttendanceStatus, Class, Student, User } from "../generated/prisma/client";
import { formatIsoDate } from "../utils/date";

type Values = { status: AttendanceStatus; minutes_late: number | null; notes: string | null };
type Person = { email: string; full_name: string | null };

export type CorrectionRequestResponse = {
  id: string;
  status: AttendanceCorrectionStatus;
  created_at: string;
  decided_at: string | null;
  decision_note: string | null;
  // The day the attendance is for.
  attendance_date: string;
  class: { id: string; name: string };
  student: { id: string; nis: string | null; full_name: string };
  previous: Values;
  proposed: Values;
  reason: string;
  requested_by: Person;
  decided_by: Person | null;
  can_cancel: boolean;
  can_decide: boolean;
  // False for a decision the requester has not looked at yet.
  seen: boolean;
};

export type CorrectionListResponse = {
  items: CorrectionRequestResponse[];
  paging: { page: number; size: number; total: number; total_pages: number };
};

export type CorrectionCountsResponse = { to_review: number; unseen_decided: number };

export type CorrectionRow = AttendanceCorrectionRequest & {
  requested_by: Pick<User, "email" | "full_name">;
  decided_by: Pick<User, "email" | "full_name"> | null;
  record: { date: Date; class: Pick<Class, "id" | "name">; student: Pick<Student, "id" | "nis" | "full_name"> };
};

export const correctionInclude = {
  requested_by: { select: { email: true, full_name: true } },
  decided_by: { select: { email: true, full_name: true } },
  record: { select: { date: true, class: { select: { id: true, name: true } }, student: { select: { id: true, nis: true, full_name: true } } } },
} as const;

export function toCorrectionResponse(row: CorrectionRow, viewer: { canCancel: boolean; canDecide: boolean }): CorrectionRequestResponse {
  const person = (user: Person) => ({ email: user.email, full_name: user.full_name });
  return {
    id: row.id,
    status: row.status,
    created_at: row.created_at.toISOString(),
    decided_at: row.decided_at?.toISOString() ?? null,
    decision_note: row.decision_note,
    attendance_date: formatIsoDate(row.record.date),
    class: row.record.class,
    student: row.record.student,
    previous: { status: row.previous_status, minutes_late: row.previous_minutes_late, notes: row.previous_notes },
    proposed: { status: row.proposed_status, minutes_late: row.proposed_minutes_late, notes: row.proposed_notes },
    reason: row.reason,
    requested_by: person(row.requested_by),
    decided_by: row.decided_by ? person(row.decided_by) : null,
    can_cancel: viewer.canCancel,
    can_decide: viewer.canDecide,
    seen: row.requester_seen_at !== null || row.status === "PENDING" || row.status === "CANCELLED",
  };
}
