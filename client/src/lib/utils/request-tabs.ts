import { AttendanceRequestText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";

// Who makes attendance correction requests: those who record or manage attendance.
export const canRequestCorrection = (permissions: readonly string[]) =>
  permissions.includes(Permission.ATTENDANCE_RECORD) || permissions.includes(Permission.ATTENDANCE_MANAGE);

// Who decides them.
export const canReviewCorrection = (permissions: readonly string[]) => permissions.includes(Permission.ATTENDANCE_APPROVE);

// The sections of Attendance Requests a person has something to do in. Someone who only decides never makes
// requests, and someone who only asks never reviews, so each sees only their own.
export function visibleRequestTabs(permissions: readonly string[]) {
  return [
    ...(canRequestCorrection(permissions) ? [{ label: AttendanceRequestText.MY_REQUESTS, href: Route.ATTENDANCE_REQUESTS }] : []),
    ...(canReviewCorrection(permissions) ? [{ label: AttendanceRequestText.TO_REVIEW, href: Route.ATTENDANCE_REQUESTS_REVIEW }] : []),
  ];
}

// Where a person lands: their first section, or nowhere when the whole feature is not theirs.
export const requestsHome = (permissions: readonly string[]) => visibleRequestTabs(permissions)[0]?.href ?? null;
