import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { ClassAnalyticsColumnLabel, ClassText } from "#lib/constants/copy.ts";
import type { TableColumn } from "#lib/constants/ui.ts";
import type { ClassTableRow } from "#lib/utils/academic.ts";
import type { AttendanceTotals } from "#lib/utils/attendance.ts";
import type { AttendanceOverview } from "#lib/validation/attendance.ts";

export type ClassAnalyticsRow = ClassTableRow & {
  students: number;
  totals: AttendanceOverview["classes"][number]["totals"];
  rate: number | null;
};

export enum ClassAnalyticsColumn {
  CLASS = "class",
  GRADE = "grade",
  UNIT = "unit",
  STUDENTS = "students",
  PRESENT = "present",
  LATE = "late",
  SICK = "sick",
  EXCUSED = "excused",
  UNEXCUSED = "unexcused",
  NOT_RECORDED = "not-recorded",
  RATE = "rate",
}

const column = (key: ClassAnalyticsColumn, label: ClassAnalyticsColumnLabel): TableColumn => ({ key, label, sortable: true });

export const CLASS_ANALYTICS_COLUMNS: readonly TableColumn[] = [
  column(ClassAnalyticsColumn.CLASS, ClassAnalyticsColumnLabel.CLASS),
  column(ClassAnalyticsColumn.GRADE, ClassAnalyticsColumnLabel.GRADE),
  column(ClassAnalyticsColumn.UNIT, ClassAnalyticsColumnLabel.UNIT),
  column(ClassAnalyticsColumn.STUDENTS, ClassAnalyticsColumnLabel.STUDENTS),
  column(ClassAnalyticsColumn.PRESENT, ClassAnalyticsColumnLabel.PRESENT),
  column(ClassAnalyticsColumn.LATE, ClassAnalyticsColumnLabel.LATE),
  column(ClassAnalyticsColumn.SICK, ClassAnalyticsColumnLabel.SICK),
  column(ClassAnalyticsColumn.EXCUSED, ClassAnalyticsColumnLabel.EXCUSED),
  column(ClassAnalyticsColumn.UNEXCUSED, ClassAnalyticsColumnLabel.UNEXCUSED),
  column(ClassAnalyticsColumn.NOT_RECORDED, ClassAnalyticsColumnLabel.NOT_RECORDED),
  column(ClassAnalyticsColumn.RATE, ClassAnalyticsColumnLabel.RATE),
];

const emptyTotals = (): ClassAnalyticsRow["totals"] => ({
  PRESENT: 0,
  LATE: 0,
  SICK: 0,
  EXCUSED_ABSENCE: 0,
  UNEXCUSED_ABSENCE: 0,
  NOT_RECORDED: 0,
});

export function joinClassAnalytics(classes: readonly ClassTableRow[], overview: AttendanceOverview): ClassAnalyticsRow[] {
  const byClass = new Map(overview.classes.map((row) => [row.class.id, row]));
  return classes.map((klass) => {
    const attendance = byClass.get(klass.id);
    return {
      ...klass,
      students: attendance?.student_count ?? 0,
      totals: attendance?.totals ?? emptyTotals(),
      rate: attendance?.attendance_rate ?? null,
    };
  });
}

export const analyticsSearchTexts = (row: ClassAnalyticsRow) => [row.name, row.grade, row.unit ?? ""];

export function analyticsSortValue(row: ClassAnalyticsRow, key: string): string {
  switch (key) {
    case ClassAnalyticsColumn.CLASS:
      return row.name;
    case ClassAnalyticsColumn.GRADE:
      return row.grade;
    case ClassAnalyticsColumn.UNIT:
      return row.unit ?? "";
    case ClassAnalyticsColumn.STUDENTS:
      return String(row.students);
    case ClassAnalyticsColumn.PRESENT:
      return String(row.totals.PRESENT);
    case ClassAnalyticsColumn.LATE:
      return String(row.totals.LATE);
    case ClassAnalyticsColumn.SICK:
      return String(row.totals.SICK);
    case ClassAnalyticsColumn.EXCUSED:
      return String(row.totals.EXCUSED_ABSENCE);
    case ClassAnalyticsColumn.UNEXCUSED:
      return String(row.totals.UNEXCUSED_ABSENCE);
    case ClassAnalyticsColumn.NOT_RECORDED:
      return String(row.totals.NOT_RECORDED);
    case ClassAnalyticsColumn.RATE:
      return row.rate === null ? "" : String(row.rate);
    default:
      return "";
  }
}

export function analyticsCell(row: ClassAnalyticsRow, key: string): string {
  switch (key) {
    case ClassAnalyticsColumn.GRADE:
      return row.grade;
    case ClassAnalyticsColumn.UNIT:
      return row.unit ?? ClassText.NO_UNIT;
    case ClassAnalyticsColumn.STUDENTS:
      return String(row.students);
    case ClassAnalyticsColumn.PRESENT:
      return String(row.totals.PRESENT);
    case ClassAnalyticsColumn.LATE:
      return String(row.totals.LATE);
    case ClassAnalyticsColumn.SICK:
      return String(row.totals.SICK);
    case ClassAnalyticsColumn.EXCUSED:
      return String(row.totals.EXCUSED_ABSENCE);
    case ClassAnalyticsColumn.UNEXCUSED:
      return String(row.totals.UNEXCUSED_ABSENCE);
    case ClassAnalyticsColumn.NOT_RECORDED:
      return String(row.totals.NOT_RECORDED);
    case ClassAnalyticsColumn.RATE:
      return row.rate === null ? ClassText.EMPTY_VALUE : `${row.rate}%`;
    default:
      return "";
  }
}

export function analyticsTotals(rows: readonly ClassAnalyticsRow[]): { summary: AttendanceTotals; rate: number | null; coverage: number | null; students: number } {
  const counts = Object.fromEntries(Object.values(AttendanceStatus).map((status) => [status, 0])) as Record<AttendanceStatus, number>;
  let notRecorded = 0;
  for (const row of rows) {
    for (const status of Object.values(AttendanceStatus)) counts[status] += row.totals[status];
    notRecorded += row.totals.NOT_RECORDED;
  }
  const recorded = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const attending = counts.PRESENT + counts.LATE;
  const expected = recorded + notRecorded;
  return {
    summary: { counts, notRecorded },
    rate: recorded === 0 ? null : Math.round((attending / recorded) * 1000) / 10,
    coverage: expected === 0 ? null : Math.round((recorded / expected) * 1000) / 10,
    students: rows.reduce((sum, row) => sum + row.students, 0),
  };
}

export const isIncompleteDay = (row: ClassAnalyticsRow) => row.totals.NOT_RECORDED > 0;
