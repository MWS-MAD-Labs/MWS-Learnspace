import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { ClassText, DashboardColumnLabel, DashboardText } from "#lib/constants/copy.ts";
import type { TableColumn } from "#lib/constants/ui.ts";
import type { SupportedStudent, TeachingAssignment } from "#lib/validation/academic.ts";
import type { AttendanceDay, AttendanceOverview } from "#lib/validation/attendance.ts";
import type { DailyRate } from "./recap-chart.ts";
import { groupAssignmentsByClass } from "./academic.ts";
import { isOpenRow } from "./attendance.ts";
import { isWeekday } from "./school-date.ts";

export type DashboardClass = { id: string; name: string; duties: string[] };

const byName = (left: { name: string }, right: { name: string }) => left.name.localeCompare(right.name, undefined, { numeric: true });

// The classes the user has a part in: where they teach, and where they support a student. Each class once.
export function dashboardClasses(assignments: readonly TeachingAssignment[], supported: readonly SupportedStudent[]): DashboardClass[] {
  const classes = new Map<string, DashboardClass>(
    groupAssignmentsByClass([...assignments]).map(({ class: klass, duties }) => [klass.id, { id: klass.id, name: klass.name, duties: [...duties] }]),
  );
  for (const student of supported) {
    if (!student.class) continue;
    const entry = classes.get(student.class.id) ?? { id: student.class.id, name: student.class.name, duties: [] };
    if (!entry.duties.includes(DashboardText.SUPPORT_DUTY)) entry.duties.push(DashboardText.SUPPORT_DUTY);
    classes.set(entry.id, entry);
  }
  return [...classes.values()].sort(byName);
}

// A class of the user, and what it looks like on the day. summary is null when the day could not be loaded.
export type ClassToday = DashboardClass & { summary: DaySummary | null };

export enum DashboardColumn {
  CLASS = "class",
  DUTIES = "duties",
  STUDENTS = "students",
  SUBMITTED = "submitted",
  REMAINING = "remaining",
  ACTIONS = "actions",
}

export const DASHBOARD_COLUMNS: readonly TableColumn[] = [
  { key: DashboardColumn.CLASS, label: DashboardColumnLabel.CLASS },
  { key: DashboardColumn.DUTIES, label: DashboardColumnLabel.DUTIES },
  { key: DashboardColumn.STUDENTS, label: DashboardColumnLabel.STUDENTS },
  { key: DashboardColumn.SUBMITTED, label: DashboardColumnLabel.SUBMITTED },
  { key: DashboardColumn.REMAINING, label: DashboardColumnLabel.REMAINING },
  { key: DashboardColumn.ACTIONS, label: DashboardColumnLabel.ACTIONS },
];

// One value per cell. A class whose day did not load shows a dash for the counts.
export function dashboardCell(klass: ClassToday, key: string): string {
  const { summary } = klass;
  switch (key) {
    case DashboardColumn.CLASS:
      return klass.name;
    case DashboardColumn.DUTIES:
      return klass.duties.join(", ") || ClassText.EMPTY_VALUE;
    case DashboardColumn.STUDENTS:
      return summary ? String(summary.students) : ClassText.EMPTY_VALUE;
    case DashboardColumn.SUBMITTED:
      return summary ? String(summary.submitted) : ClassText.EMPTY_VALUE;
    case DashboardColumn.REMAINING:
      return summary ? String(summary.remaining) : ClassText.EMPTY_VALUE;
    default:
      return "";
  }
}

export const percentText = (value: number | null) => (value === null ? ClassText.EMPTY_VALUE : `${value}%`);

export type DaySummary = { students: number; submitted: number; remaining: number; canRecord: boolean };

// What one class looks like to this user on a day: the students they may see, how many are locked, and how many
// they can still fill in.
export function summarizeDay(day: AttendanceDay): DaySummary {
  const remaining = day.records.filter(isOpenRow).length;
  return { students: day.records.length, submitted: day.records.filter((record) => record.submitted).length, remaining, canRecord: remaining > 0 };
}

export type IncompleteClass = { id: string; name: string; notRecorded: number };

export type SchoolSummary = {
  classesTotal: number;
  classesComplete: number;
  rate: number | null;
  coverage: number | null;
  notRecorded: number;
  incomplete: IncompleteClass[];
  // Incomplete classes beyond the ones listed.
  hidden: number;
};

export const INCOMPLETE_CLASSES_SHOWN = 8;
export const DASHBOARD_TREND_SCHOOL_DAYS = 10;

const ONE_DECIMAL = 10;
const PERCENT = 100;

// One day across every class: which are done, and which have the most left. A class without students has
// nothing to submit and is left out of the count.
export function summarizeOverview(overview: AttendanceOverview, limit = INCOMPLETE_CLASSES_SHOWN): SchoolSummary {
  const withStudents = overview.classes.filter((row) => row.student_count > 0);
  const incomplete = withStudents
    .filter((row) => row.totals.NOT_RECORDED > 0)
    .map((row) => ({ id: row.class.id, name: row.class.name, notRecorded: row.totals.NOT_RECORDED }))
    .sort((left, right) => right.notRecorded - left.notRecorded || byName(left, right));
  const { totals } = overview.summary;
  const recorded = totals.PRESENT + totals.LATE + totals.SICK + totals.EXCUSED_ABSENCE + totals.UNEXCUSED_ABSENCE;
  const expected = recorded + totals.NOT_RECORDED;
  return {
    classesTotal: withStudents.length,
    classesComplete: withStudents.length - incomplete.length,
    rate: overview.summary.attendance_rate,
    coverage: expected === 0 ? null : Math.round((recorded / expected) * PERCENT * ONE_DECIMAL) / ONE_DECIMAL,
    notRecorded: totals.NOT_RECORDED,
    incomplete: incomplete.slice(0, limit),
    hidden: Math.max(0, incomplete.length - limit),
  };
}

export function overviewCoverageTrend(overview: AttendanceOverview): DailyRate[] {
  return overview.daily.map((day) => {
    const recorded = Object.values(AttendanceStatus).reduce((sum, status) => sum + day.totals[status], 0);
    const expected = recorded + day.totals.NOT_RECORDED;
    const rate = expected === 0 ? null : Math.round((recorded / expected) * PERCENT * ONE_DECIMAL) / ONE_DECIMAL;
    return { date: day.date, rate, recorded };
  });
}


// Why today is not a school day, or null when it is.
export function noSchoolReason(today: string, holidayName: (date: string) => string | null): string | null {
  const holiday = holidayName(today);
  if (holiday) return `${DashboardText.NO_SCHOOL_HOLIDAY} ${holiday}.`;
  return isWeekday(today) ? null : DashboardText.NO_SCHOOL_WEEKEND;
}
