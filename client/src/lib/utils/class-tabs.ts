import { ClassTabLabel } from "#lib/constants/copy.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classAttendanceRoute, classMidReportRoute, classMonthlyReportRoute, classNarrativeRoute, classOverviewRoute, classInterventionsRoute, classRoute, classSubjectsRoute, classTeachersRoute } from "#lib/constants/routes.ts";

// Who has something to do on the Attendance tab: those who record or correct. Readers use Students and Recap.
export const canUseAttendanceTab = (permissions: readonly string[]) =>
  permissions.includes(Permission.ATTENDANCE_RECORD) || permissions.includes(Permission.ATTENDANCE_MANAGE);

export function visibleClassTabs(permissions: readonly string[], classId: string) {
  return [
    { label: ClassTabLabel.OVERVIEW, href: classOverviewRoute(classId) },
    { label: ClassTabLabel.STUDENTS, href: classRoute(classId) },
    { label: ClassTabLabel.TEACHERS, href: classTeachersRoute(classId) },
    { label: ClassTabLabel.SUBJECTS, href: classSubjectsRoute(classId) },
    ...(permissions.includes(Permission.MTSS_READ) ? [{ label: ClassTabLabel.INTERVENTIONS, href: classInterventionsRoute(classId) }] : []),
    ...(canUseAttendanceTab(permissions) ? [{ label: ClassTabLabel.ATTENDANCE, href: classAttendanceRoute(classId) }] : []),
    ...(permissions.includes(Permission.REPORT_READ) ? [{ label: ClassTabLabel.NARRATIVE, href: classNarrativeRoute(classId) }, { label: ClassTabLabel.MONTHLY_REPORT, href: classMonthlyReportRoute(classId) }, { label: ClassTabLabel.MID_SEMESTER, href: classMidReportRoute(classId) }, { label: ClassTabLabel.SEMESTER, href: classMidReportRoute(classId, undefined, PeriodKind.SEMESTER) }] : []),
  ];
}
