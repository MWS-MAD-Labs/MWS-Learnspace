import { ClassTabLabel } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classAttendanceRoute, classRecapRoute, classRoute, classTeachersRoute } from "#lib/constants/routes.ts";

// Who has something to do on the Attendance tab: those who record or correct. Readers use Students and Recap.
export const canUseAttendanceTab = (permissions: readonly string[]) =>
  permissions.includes(Permission.ATTENDANCE_RECORD) || permissions.includes(Permission.ATTENDANCE_MANAGE);

export function visibleClassTabs(permissions: readonly string[], classId: string) {
  return [
    { label: ClassTabLabel.STUDENTS, href: classRoute(classId) },
    { label: ClassTabLabel.TEACHERS, href: classTeachersRoute(classId) },
    ...(canUseAttendanceTab(permissions) ? [{ label: ClassTabLabel.ATTENDANCE, href: classAttendanceRoute(classId) }] : []),
    { label: ClassTabLabel.RECAP, href: classRecapRoute(classId) },
  ];
}
