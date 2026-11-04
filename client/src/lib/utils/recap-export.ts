import { ATTENDANCE_STATUS_LABEL, AttendanceStatus } from "#lib/constants/attendance.ts";
import { RecapText } from "#lib/constants/copy.ts";
import type { AttendanceRecap } from "#lib/validation/attendance.ts";
import { toCsv, type CsvCell } from "./csv.ts";
import { RecapDisplay, recapTotalsColumns } from "./recap.ts";

const STATUSES = Object.values(AttendanceStatus);

export function recapCsv(recap: AttendanceRecap, { display, weekDays = [] }: { display: RecapDisplay; weekDays?: readonly string[] }): string {
  const leading = recapTotalsColumns().slice(0, 3).map((column) => column.label);
  const day = display === RecapDisplay.DAY;
  const week = display === RecapDisplay.WEEK;
  const header: CsvCell[] = [
    ...leading,
    ...(day ? [RecapText.STATUS] : []),
    ...(week ? weekDays : []),
    ...(!day ? STATUSES.map((status) => ATTENDANCE_STATUS_LABEL[status]) : []),
    ...(display === RecapDisplay.TOTALS ? [RecapText.NOT_RECORDED] : []),
    ...(!day ? [RecapText.EXPORT_RATE] : []),
  ];
  const rows = recap.students.map((row, index): CsvCell[] => [
    index + 1,
    row.student.nis,
    row.student.full_name,
    ...(day ? [row.days[0] ? ATTENDANCE_STATUS_LABEL[row.days[0]] : null] : []),
    ...(week ? weekDays.map((date) => {
      const status = row.days[recap.school_days.indexOf(date)];
      return status ? ATTENDANCE_STATUS_LABEL[status] : null;
    }) : []),
    ...(!day ? STATUSES.map((status) => row.totals[status]) : []),
    ...(display === RecapDisplay.TOTALS ? [row.totals.NOT_RECORDED] : []),
    ...(!day ? [row.attendance_rate] : []),
  ]);
  return toCsv([header, ...rows]);
}

export const recapFileName = (recap: Pick<AttendanceRecap, "from" | "to">) => `attendance-recap-${recap.from}_${recap.to}.csv`;
