import { AttendanceStatus } from "#lib/constants/attendance.ts";
import type { AttendanceAudit, AttendanceAuditItem, AttendanceDay, AttendanceOverview, AttendanceRecap, AttendanceRecord } from "#lib/validation/attendance.ts";
import { YEAR_START } from "./academic-fixtures.ts";

export const ANA_ID = "5d2c0000-0000-4000-8000-000000000001";
export const ZED_ID = "5d2c0000-0000-4000-8000-000000000002";
export const SCHOOL_DAY = "2026-10-30";
export const SATURDAY = "2026-10-31";

export const record = (overrides: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  student: { id: ANA_ID, nis: "2400123", full_name: "Ana", nick_name: "Ana" },
  status: null,
  minutes_late: null,
  notes: null,
  updated_at: null,
  submitted: false,
  submitted_at: null,
  corrected: false,
  can_edit: true,
  pending_correction: null,
  ...overrides,
});

export const zed = (overrides: Partial<AttendanceRecord> = {}) =>
  record({ student: { id: ZED_ID, nis: null, full_name: "Zed", nick_name: "Zed" }, ...overrides });

export const attendanceDay = (records: AttendanceRecord[] = [record(), zed()], overrides: Partial<AttendanceDay> = {}): AttendanceDay => ({
  date: SCHOOL_DAY,
  version: "0",
  can_edit: records.some((item) => item.can_edit),
  academic_year: { start_date: YEAR_START, end_date: "2027-06-30" },
  records,
  ...overrides,
});

// A record already submitted, so it is locked. A manager can still correct it (can_edit).
export const recorded = (status: AttendanceStatus, overrides: Partial<AttendanceRecord> = {}) =>
  record({ status, updated_at: "2026-10-30T01:00:00.000Z", submitted: true, submitted_at: "2026-10-30T01:00:00.000Z", can_edit: false, ...overrides });

export const WEEK_DAYS = ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30"];

type RecapStudent = AttendanceRecap["students"][number];

export const recapStudent = (overrides: Partial<RecapStudent> = {}): RecapStudent => ({
  student: { id: ANA_ID, nis: "2400123", full_name: "Ana" },
  days: [AttendanceStatus.PRESENT, AttendanceStatus.LATE, null, AttendanceStatus.SICK, AttendanceStatus.PRESENT],
  totals: { PRESENT: 2, LATE: 1, SICK: 1, EXCUSED_ABSENCE: 0, UNEXCUSED_ABSENCE: 0, NOT_RECORDED: 1 },
  attendance_rate: 75,
  ...overrides,
});

export const attendanceRecap = (students: RecapStudent[] = [recapStudent()], overrides: Partial<AttendanceRecap> = {}): AttendanceRecap => ({
  from: WEEK_DAYS[0]!,
  to: WEEK_DAYS[4]!,
  school_days: WEEK_DAYS,
  students,
  ...overrides,
});

type OverviewClass = AttendanceOverview["classes"][number];

const totals = (overrides: Partial<OverviewClass["totals"]> = {}): OverviewClass["totals"] => ({
  PRESENT: 0,
  LATE: 0,
  SICK: 0,
  EXCUSED_ABSENCE: 0,
  UNEXCUSED_ABSENCE: 0,
  NOT_RECORDED: 0,
  ...overrides,
});

export const overviewClass = (overrides: Partial<OverviewClass> = {}): OverviewClass => ({
  class: { id: "7c1e0000-0000-4000-8000-000000000001", name: "Class 1A", grade_name: "Grade 1" },
  student_count: 3,
  totals: totals({ PRESENT: 2, SICK: 1, NOT_RECORDED: 12 }),
  attendance_rate: 66.7,
  ...overrides,
});

export const attendanceOverview = (classes: OverviewClass[] = [overviewClass()], overrides: Partial<AttendanceOverview> = {}): AttendanceOverview => ({
  from: WEEK_DAYS[0]!,
  to: WEEK_DAYS[4]!,
  school_days: 5,
  classes,
  summary: {
    student_count: classes.reduce((sum, row) => sum + row.student_count, 0),
    totals: totals(
      Object.fromEntries(Object.keys(totals()).map((key) => [key, classes.reduce((sum, row) => sum + row.totals[key as keyof typeof row.totals], 0)])),
    ),
    attendance_rate: 66.7,
  },
  scope: { classes: classes.length, students: classes.reduce((sum, row) => sum + row.student_count, 0), homeroom_teachers: 2, se_teachers: 1 },
  daily: WEEK_DAYS.map((date) => ({ date, totals: totals({ PRESENT: 2, SICK: 1 }), attendance_rate: 66.7 })),
  ...overrides,
});

export { totals as overviewTotals };

export const auditItem = (overrides: Partial<AttendanceAuditItem> = {}): AttendanceAuditItem => ({
  changed_at: "2026-10-30T03:00:00.000Z",
  changed_by: "admin@millennia21.id",
  changed_by_name: null,
  kind: "CORRECTED" as AttendanceAuditItem["kind"],
  class: { id: "7c1e0000-0000-4000-8000-000000000001", name: "Class 1A" },
  student: { id: "5d2c0000-0000-4000-8000-000000000001", nis: "2400123", full_name: "Ana" },
  attendance_date: "2026-10-30",
  previous: { status: AttendanceStatus.SICK, minutes_late: null, notes: "Flu" },
  current: { status: AttendanceStatus.PRESENT, minutes_late: null, notes: null },
  reason: "Parent called",
  ...overrides,
});

export const attendanceAudit = (items: AttendanceAuditItem[] = [auditItem()], paging: Partial<AttendanceAudit["paging"]> = {}): AttendanceAudit => ({
  items,
  paging: { page: 1, size: 10, total: items.length, total_pages: 1, ...paging },
});
