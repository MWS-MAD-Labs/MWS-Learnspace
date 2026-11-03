import type { AttendanceChangeKind } from "../constants/attendance";
import type { AttendanceChangeResponse } from "./attendance-model";

export type AttendanceAuditItem = AttendanceChangeResponse & {
  kind: Exclude<AttendanceChangeKind, AttendanceChangeKind.ALL>;
  class: { id: string; name: string };
  student: { id: string; nis: string | null; full_name: string };
  // The day the attendance is for, not when it was changed.
  attendance_date: string;
};

export type AttendanceAuditResponse = {
  items: AttendanceAuditItem[];
  paging: { page: number; size: number; total: number; total_pages: number };
};
