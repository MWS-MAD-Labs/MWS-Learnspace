import { AttendanceText, ClassTabLabel } from "#lib/constants/copy.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classAttendanceRoute, classMidReportRoute, classMonthlyReportRoute, classNarrativeRoute, classOverviewRoute, classInterventionsRoute, classRoute, classSubjectsRoute, classTeachersRoute } from "#lib/constants/routes.ts";

// Who records or corrects the attendance of a day.
export const canUseAttendanceTab = (permissions: readonly string[]) =>
  permissions.includes(Permission.ATTENDANCE_RECORD) || permissions.includes(Permission.ATTENDANCE_MANAGE);

// Who has the Attendance tab: those who record or correct, and those who read the recap.
export const canReadAttendanceTab = (permissions: readonly string[]) => canUseAttendanceTab(permissions) || permissions.includes(Permission.ATTENDANCE_READ);

export enum AttendanceView {
  DAY = "day",
  RECAP = "recap",
}

// The views of the Attendance tab the person has: the day for whoever records or corrects, the recap for everyone with the tab.
export const attendanceViews = (permissions: readonly string[]) => [
  ...(canUseAttendanceTab(permissions) ? [{ value: AttendanceView.DAY, label: AttendanceText.VIEW_DAY }] : []),
  ...(canReadAttendanceTab(permissions) ? [{ value: AttendanceView.RECAP, label: AttendanceText.VIEW_RECAP }] : []),
];

// The view an address asks for, if the person has it, else the first one they have.
export const attendanceViewOf = (views: readonly { value: AttendanceView }[], asked: string | null) =>
  views.find((view) => view.value === asked)?.value ?? views[0]?.value ?? AttendanceView.RECAP;

export function visibleClassTabs(permissions: readonly string[], classId: string) {
  return [
    { label: ClassTabLabel.OVERVIEW, href: classOverviewRoute(classId) },
    { label: ClassTabLabel.STUDENTS, href: classRoute(classId) },
    { label: ClassTabLabel.TEACHERS, href: classTeachersRoute(classId) },
    { label: ClassTabLabel.SUBJECTS, href: classSubjectsRoute(classId) },
    ...(permissions.includes(Permission.MTSS_READ) ? [{ label: ClassTabLabel.INTERVENTIONS, href: classInterventionsRoute(classId) }] : []),
    ...(canReadAttendanceTab(permissions) ? [{ label: ClassTabLabel.ATTENDANCE, href: classAttendanceRoute(classId) }] : []),
    ...(permissions.includes(Permission.REPORT_READ) ? [{ label: ClassTabLabel.NARRATIVE, href: classNarrativeRoute(classId) }, { label: ClassTabLabel.MONTHLY_REPORT, href: classMonthlyReportRoute(classId) }, { label: ClassTabLabel.MID_SEMESTER, href: classMidReportRoute(classId) }, { label: ClassTabLabel.SEMESTER, href: classMidReportRoute(classId, undefined, PeriodKind.SEMESTER) }] : []),
  ];
}
