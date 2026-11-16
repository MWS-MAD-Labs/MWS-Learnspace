import { Permission } from "#lib/constants/permissions.ts";
import type { Me } from "#lib/validation/auth.ts";
import type { AttendanceOverview } from "#lib/validation/attendance.ts";

const ATTENDANCE_PERMISSIONS: readonly Permission[] = [
  Permission.ATTENDANCE_READ,
  Permission.ATTENDANCE_RECORD,
  Permission.ATTENDANCE_MANAGE,
  Permission.ATTENDANCE_APPROVE,
];

export const showsAttendanceDashboard = (user: Pick<Me, "permissions">) =>
  ATTENDANCE_PERMISSIONS.some((permission) => user.permissions.includes(permission));

// The weekly work of the SE teacher is for those who write the evidence, nobody else.
export const showsIepWork = (user: Pick<Me, "permissions">) => user.permissions.includes(Permission.IEP_WRITE);

const byName = (left: { name: string }, right: { name: string }) => left.name.localeCompare(right.name, undefined, { numeric: true });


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
