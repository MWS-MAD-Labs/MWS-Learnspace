import type { AttendanceTotals } from "./attendance-recap-model";

export type AttendanceOverviewClass = {
  class: { id: string; name: string; grade_name: string };
  student_count: number;
  totals: AttendanceTotals;
  attendance_rate: number | null;
};

export type AttendanceOverviewResponse = {
  from: string;
  to: string;
  // Monday to Friday days in the period.
  school_days: number;
  classes: AttendanceOverviewClass[];
  summary: { student_count: number; totals: AttendanceTotals; attendance_rate: number | null };
  scope: { classes: number; students: number; homeroom_teachers: number | null; se_teachers: number | null };
  daily: { date: string; totals: AttendanceTotals; attendance_rate: number | null }[];
};
