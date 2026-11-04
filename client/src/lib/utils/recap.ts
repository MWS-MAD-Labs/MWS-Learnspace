import { ATTENDANCE_STATUS_ABBREVIATION, ATTENDANCE_STATUS_LABEL, AttendanceStatus } from "#lib/constants/attendance.ts";
import { ClassText, RecapText } from "#lib/constants/copy.ts";
import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
import type { AttendanceRecap } from "#lib/validation/attendance.ts";
import { addDays, longDateLabel, shortDateLabel, weekdayName, weekRange } from "./school-date.ts";

export enum RecapColumn {
  NUMBER = "number",
  NIS = "nis",
  STUDENT = "student",
  STATUS = "status",
  NOT_RECORDED = "not-recorded",
  RATE = "rate",
}

// Day and total columns carry their date or status after the prefix.
export enum RecapColumnPrefix {
  DAY = "day:",
  TOTAL = "total:",
}

export enum RecapDisplay {
  DAY = "day",
  WEEK = "week",
  TOTALS = "totals",
}

const fixed = (key: RecapColumn, label: string): TableColumn => ({ key, label });
const leading = [fixed(RecapColumn.NUMBER, "No."), fixed(RecapColumn.NIS, "NIS"), fixed(RecapColumn.STUDENT, "Student")];
const statusColumns = Object.values(AttendanceStatus).map((status) => ({
  key: `${RecapColumnPrefix.TOTAL}${status}`,
  label: ATTENDANCE_STATUS_LABEL[status],
}));

export const recapDayColumns = (): TableColumn[] => [
  ...leading,
  fixed(RecapColumn.STATUS, RecapText.STATUS),
];

export const recapWeekDays = (anchor: string): string[] => {
  const monday = weekRange(anchor).from;
  return Array.from({ length: 5 }, (_, index) => addDays(monday, index));
};

// Five stable weekday slots, then totals. Missing server days remain visible as unavailable slots.
export const recapWeekColumns = (weekDays: readonly string[]): TableColumn[] => [
  ...leading,
  ...weekDays.map((day) => ({
    key: `${RecapColumnPrefix.DAY}${day}`,
    label: weekdayName(day).slice(0, 3),
    sublabel: shortDateLabel(day),
    accessibleLabel: longDateLabel(day),
    align: TableAlignment.CENTER,
  })),
  ...statusColumns,
  fixed(RecapColumn.RATE, RecapText.RATE),
];

// Totals only. For a semester, the whole year, or a range of your own.
export const recapTotalsColumns = (): TableColumn[] => [
  ...leading,
  ...statusColumns,
  fixed(RecapColumn.NOT_RECORDED, RecapText.NOT_RECORDED),
  fixed(RecapColumn.RATE, RecapText.RATE),
];

export const columnPart = (key: string, prefix: RecapColumnPrefix) => (key.startsWith(prefix) ? key.slice(prefix.length) : null);

type RecapStudent = AttendanceRecap["students"][number];

export function recapCell(student: RecapStudent, column: TableColumn, schoolDays: readonly string[], index: number): string {
  switch (column.key) {
    case RecapColumn.NUMBER:
      return String(index + 1);
    case RecapColumn.NIS:
      return student.student.nis ?? ClassText.EMPTY_VALUE;
    case RecapColumn.STUDENT:
      return student.student.full_name;
    case RecapColumn.STATUS: {
      const status = student.days[0];
      return status ? ATTENDANCE_STATUS_LABEL[status] : ClassText.EMPTY_VALUE;
    }
    case RecapColumn.NOT_RECORDED:
      return String(student.totals.NOT_RECORDED);
    case RecapColumn.RATE:
      return student.attendance_rate === null ? ClassText.EMPTY_VALUE : `${student.attendance_rate}%`;
  }
  const day = columnPart(column.key, RecapColumnPrefix.DAY);
  if (day) {
    const status = student.days[schoolDays.indexOf(day)];
    return status ? ATTENDANCE_STATUS_ABBREVIATION[status] : ClassText.EMPTY_VALUE;
  }
  const total = columnPart(column.key, RecapColumnPrefix.TOTAL);
  return total ? String(student.totals[total as AttendanceStatus]) : "";
}
