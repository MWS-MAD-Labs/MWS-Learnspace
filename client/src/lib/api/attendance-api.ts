import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { attendanceAuditPath, attendanceCorrectionActionPath, attendanceCorrectionCountsPath, attendanceCorrectionsPath, attendanceCorrectionsSeenPath, attendanceOverviewPath, classAttendanceCorrectionPath, type OverviewFilters, classAttendanceHistoryPath, classAttendancePath, classAttendanceRecapPath, type CorrectionQuery } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { redirectToSso } from "#lib/utils/sso.ts";
import {
  attendanceDayResponseSchema,
  attendanceAuditResponseSchema,
  attendanceHistoryResponseSchema,
  attendanceOverviewResponseSchema,
  attendanceRecapResponseSchema,
  attendanceSaveResponseSchema,
  attendanceCorrectionCountsResponseSchema,
  attendanceCorrectionListResponseSchema,
  attendanceCorrectionResponseSchema,
  errorBodySchema,
  type AttendanceChange,
  type AttendanceAudit,
  type AttendanceDay,
  type AttendanceOverview,
  type AttendanceRecap,
  type AttendanceSaveBody,
  type AttendanceSaveRecord,
  type AttendanceCorrection,
  type AttendanceCorrectionCounts,
  type AttendanceCorrectionList,
} from "#lib/validation/attendance.ts";
import type { ApiResult } from "./academic-api.ts";
import { getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh, type JsonResponse } from "./http.ts";
import { change, type ChangeResult } from "./change-result.ts";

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

const correction = (response: JsonResponse): ChangeResult<AttendanceCorrection> =>
  change(response, [HttpStatus.OK, HttpStatus.CREATED], (body) => attendanceCorrectionResponseSchema.safeParse(body).data?.data ?? null);

export const requestAttendanceCorrection = async (classId: string, body: Omit<AttendanceSaveRecord, "student_id"> & { date: string; student_id: string; reason: string }) =>
  correction(await postJsonWithRefresh(classAttendanceCorrectionPath(classId), body));

export const fetchAttendanceCorrections = async (params: Partial<Record<CorrectionQuery, string>>): Promise<ApiResult<AttendanceCorrectionList>> =>
  loadData(await getJsonWithRefresh(attendanceCorrectionsPath(params)), attendanceCorrectionListResponseSchema);

export const fetchAttendanceCorrectionCounts = async (): Promise<ApiResult<AttendanceCorrectionCounts>> =>
  loadData(await getJsonWithRefresh(attendanceCorrectionCountsPath()), attendanceCorrectionCountsResponseSchema);

export const markAttendanceCorrectionsSeen = () => postJsonWithRefresh(attendanceCorrectionsSeenPath(), {});
export const cancelAttendanceCorrection = async (id: string) => correction(await postJsonWithRefresh(attendanceCorrectionActionPath(id, "cancel"), {}));
export const approveAttendanceCorrection = async (id: string, note: string | null) => correction(await postJsonWithRefresh(attendanceCorrectionActionPath(id, "approve"), note ? { note } : {}));
export const rejectAttendanceCorrection = async (id: string, note: string) => correction(await postJsonWithRefresh(attendanceCorrectionActionPath(id, "reject"), { note }));
