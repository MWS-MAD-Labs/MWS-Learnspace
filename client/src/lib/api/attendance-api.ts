import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { attendanceAuditPath, attendanceOverviewPath, type OverviewFilters, classAttendanceHistoryPath, classAttendancePath, classAttendanceRecapPath } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { redirectToSso } from "#lib/utils/sso.ts";
import {
  attendanceDayResponseSchema,
  attendanceAuditResponseSchema,
  attendanceHistoryResponseSchema,
  attendanceOverviewResponseSchema,
  attendanceRecapResponseSchema,
  attendanceSaveResponseSchema,
  errorBodySchema,
  type AttendanceChange,
  type AttendanceAudit,
  type AttendanceDay,
  type AttendanceOverview,
  type AttendanceRecap,
  type AttendanceSaveBody,
} from "#lib/validation/attendance.ts";
import type { ApiResult } from "./academic-api.ts";
import { getJsonWithRefresh, putJsonWithRefresh, type JsonResponse } from "./http.ts";

export type SaveResult =
  | { status: LoadStatus.OK; version: string }
  | { status: LoadStatus.INVALID; message: string }
  | { status: LoadStatus.CONFLICT | LoadStatus.FORBIDDEN | LoadStatus.NOT_FOUND | LoadStatus.UNAVAILABLE | LoadStatus.REDIRECTING };

function commonStatus(response: JsonResponse) {
  switch (response.status) {
    case HttpStatus.UNAUTHORIZED:
      redirectToSso();
      return LoadStatus.REDIRECTING;
    case HttpStatus.FORBIDDEN:
      return LoadStatus.FORBIDDEN;
    case HttpStatus.NOT_FOUND:
      return LoadStatus.NOT_FOUND;
    default:
      return LoadStatus.UNAVAILABLE;
  }
}

async function loadData<T>(response: JsonResponse, schema: z.ZodType<{ data: T }>): Promise<ApiResult<T>> {
  if (response.status === HttpStatus.OK) {
    const parsed = schema.safeParse(response.body);
    return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
  }
  if (response.status === HttpStatus.BAD_REQUEST) return { status: LoadStatus.UNAVAILABLE };
  return { status: commonStatus(response) };
}

export async function fetchAttendanceDay(classId: string, date: string): Promise<ApiResult<AttendanceDay>> {
  return loadData(await getJsonWithRefresh(classAttendancePath(classId, date)), attendanceDayResponseSchema);
}

export async function fetchAttendanceHistory(classId: string, date: string, studentId: string): Promise<ApiResult<AttendanceChange[]>> {
  return loadData(await getJsonWithRefresh(classAttendanceHistoryPath(classId, date, studentId)), attendanceHistoryResponseSchema);
}

export async function fetchAttendanceRecap(classId: string, from: string, to: string): Promise<ApiResult<AttendanceRecap>> {
  return loadData(await getJsonWithRefresh(classAttendanceRecapPath(classId, from, to)), attendanceRecapResponseSchema);
}

export async function fetchAttendanceOverview(from: string, to: string, filters?: OverviewFilters): Promise<ApiResult<AttendanceOverview>> {
  return loadData(await getJsonWithRefresh(attendanceOverviewPath(from, to, filters)), attendanceOverviewResponseSchema);
}

export async function fetchAttendanceAudit(params: Parameters<typeof attendanceAuditPath>[0]): Promise<ApiResult<AttendanceAudit>> {
  return loadData(await getJsonWithRefresh(attendanceAuditPath(params)), attendanceAuditResponseSchema);
}

export async function saveAttendance(classId: string, body: AttendanceSaveBody): Promise<SaveResult> {
  const response = await putJsonWithRefresh(classAttendancePath(classId), body);
  switch (response.status) {
    case HttpStatus.OK: {
      const parsed = attendanceSaveResponseSchema.safeParse(response.body);
      return parsed.success ? { status: LoadStatus.OK, version: parsed.data.data.version } : { status: LoadStatus.UNAVAILABLE };
    }
    case HttpStatus.CONFLICT:
      return { status: LoadStatus.CONFLICT };
    case HttpStatus.BAD_REQUEST: {
      const parsed = errorBodySchema.safeParse(response.body);
      return parsed.success ? { status: LoadStatus.INVALID, message: parsed.data.errors } : { status: LoadStatus.UNAVAILABLE };
    }
    default:
      return { status: commonStatus(response) };
  }
}
