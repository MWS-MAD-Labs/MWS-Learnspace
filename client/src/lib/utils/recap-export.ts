import { ATTENDANCE_STATUS_LABEL, AttendanceStatus } from "#lib/constants/attendance.ts";
import { RecapText } from "#lib/constants/copy.ts";
import type { AttendanceRecap } from "#lib/validation/attendance.ts";
import { toCsv, type CsvCell } from "./csv.ts";
import { recapTotalsColumns } from "./recap.ts";

const STATUSES = Object.values(AttendanceStatus);

// One row per student. A day column holds the status written out, or nothing when it was not recorded.
// days: the same choice as the table, a matrix of days for a week or a month and totals only otherwise.
export function recapCsv(recap: AttendanceRecap, { days }: { days: boolean }): string {
  const leading = recapTotalsColumns().slice(0, 3).map((column) => column.label);
  const header: CsvCell[] = [
    ...leading,
    ...(days ? recap.school_days : []),
    ...STATUSES.map((status) => ATTENDANCE_STATUS_LABEL[status]),
    RecapText.NOT_RECORDED,
    RecapText.EXPORT_RATE,
  ];
  const rows = recap.students.map((row, index): CsvCell[] => [
    index + 1,
    row.student.nis,
    row.student.full_name,
    ...(days ? row.days.map((status) => (status ? ATTENDANCE_STATUS_LABEL[status] : null)) : []),
    ...STATUSES.map((status) => row.totals[status]),
    row.totals.NOT_RECORDED,
    row.attendance_rate,
  ]);
  return toCsv([header, ...rows]);
}

export const recapFileName = (recap: Pick<AttendanceRecap, "from" | "to">) => `attendance-recap-${recap.from}_${recap.to}.csv`;
