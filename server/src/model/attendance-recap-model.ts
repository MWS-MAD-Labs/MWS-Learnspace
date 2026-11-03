import type { AttendanceStatus } from "../generated/prisma/client";

export const NOT_RECORDED = "NOT_RECORDED";

export type AttendanceTotals = Record<AttendanceStatus | typeof NOT_RECORDED, number>;

export type AttendanceRecapStudent = {
  student: { id: string; nis: string | null; full_name: string };
  // One entry per school day, in the same order as school_days.
  days: (AttendanceStatus | null)[];
  totals: AttendanceTotals;
  attendance_rate: number | null;
};

export type AttendanceRecapResponse = {
  from: string;
  to: string;
  school_days: string[];
  students: AttendanceRecapStudent[];
};
