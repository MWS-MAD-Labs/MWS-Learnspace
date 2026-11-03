import { ATTENDING_STATUSES } from "../constants/attendance";
import { AttendanceStatus } from "../generated/prisma/client";
import { NOT_RECORDED, type AttendanceTotals } from "../model/attendance-recap-model";

const PERCENT = 100;
const ONE_DECIMAL = 10;

export const emptyTotals = (): AttendanceTotals => ({
  ...(Object.fromEntries(Object.values(AttendanceStatus).map((status) => [status, 0])) as Record<AttendanceStatus, number>),
  [NOT_RECORDED]: 0,
});

// Present and late over recorded days, as a percentage with one decimal.
export function attendanceRate(totals: AttendanceTotals, schoolDays: number): number | null {
  const recorded = schoolDays - totals[NOT_RECORDED];
  if (recorded === 0) return null;
  const attending = ATTENDING_STATUSES.reduce((sum, status) => sum + totals[status], 0);
  return Math.round((attending / recorded) * PERCENT * ONE_DECIMAL) / ONE_DECIMAL;
}
