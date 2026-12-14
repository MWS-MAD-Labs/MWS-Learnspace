import { LoadStatus } from "#lib/constants/academic.ts";
import { guardianAcknowledgePath, guardianMonthlyAcknowledgePath, guardianMonthlyReportPath, guardianMidAcknowledgePath, guardianMidReportPath, guardianMidReportsPath, guardianMonthlyReportsPath, guardianReportPath, guardianReportsPath, GuardianApiPath } from "#lib/constants/api.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { GuardianSignInResult } from "#lib/constants/guardian.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import {
  guardianMeResponseSchema,
  guardianMidListResponseSchema,
  guardianMidReportResponseSchema,
  type GuardianMidItem,
  type GuardianMidReport,
  guardianMonthlyListResponseSchema,
  guardianMonthlyReportResponseSchema,
  type GuardianMonthlyItem,
  type GuardianMonthlyReport,
  guardianPortalStatusResponseSchema,
  guardianReportListResponseSchema,
  guardianReportResponseSchema,
  type GuardianMe,
  type GuardianReport,
  type GuardianReportItem,
} from "#lib/validation/guardian.ts";
import type { ApiResult } from "./academic-api.ts";
import { getJson, postJson, type JsonResponse } from "./http.ts";

const TOO_MANY = 429;

// A 401 means "no guardian session": the page sends the guardian to sign in, never to the Hub.
function read<T>(response: JsonResponse, schema: { safeParse: (value: unknown) => { success: boolean; data?: { data: T } } }): ApiResult<T> {
  switch (response.status) {
    case HttpStatus.OK: {
      const parsed = schema.safeParse(response.body);
      return parsed.success && parsed.data ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
    }
    case HttpStatus.UNAUTHORIZED:
      return { status: LoadStatus.REDIRECTING };
    // Outside the hours of the portal, the session is kept.
    case HttpStatus.FORBIDDEN:
      return { status: LoadStatus.FORBIDDEN };
    case HttpStatus.NOT_FOUND:
    case HttpStatus.BAD_REQUEST:
      return { status: LoadStatus.NOT_FOUND };
    default:
      return { status: LoadStatus.UNAVAILABLE };
  }
}

export const fetchGuardianMe = async (): Promise<ApiResult<GuardianMe>> => read(await getJson(GuardianApiPath.ME), guardianMeResponseSchema);

export const fetchGuardianReports = async (studentId?: string): Promise<ApiResult<{ items: GuardianReportItem[] }>> =>
  read(await getJson(guardianReportsPath(studentId)), guardianReportListResponseSchema);

export const fetchGuardianReport = async (id: string): Promise<ApiResult<GuardianReport>> => read(await getJson(guardianReportPath(id)), guardianReportResponseSchema);

export const acknowledgeGuardianReport = async (id: string): Promise<ApiResult<GuardianReport>> =>
  read(await postJson(guardianAcknowledgePath(id), {}), guardianReportResponseSchema);

export const fetchGuardianMonthlyReports = async (studentId?: string): Promise<ApiResult<{ items: GuardianMonthlyItem[] }>> =>
  read(await getJson(guardianMonthlyReportsPath(studentId)), guardianMonthlyListResponseSchema);

export const fetchGuardianMonthlyReport = async (id: string): Promise<ApiResult<GuardianMonthlyReport>> => read(await getJson(guardianMonthlyReportPath(id)), guardianMonthlyReportResponseSchema);

export const acknowledgeGuardianMonthlyReport = async (id: string): Promise<ApiResult<GuardianMonthlyReport>> =>
  read(await postJson(guardianMonthlyAcknowledgePath(id), {}), guardianMonthlyReportResponseSchema);

export const fetchGuardianMidReports = async (studentId?: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ApiResult<{ items: GuardianMidItem[] }>> =>
  read(await getJson(guardianMidReportsPath(studentId, kind)), guardianMidListResponseSchema);

export const fetchGuardianMidReport = async (id: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ApiResult<GuardianMidReport>> => read(await getJson(guardianMidReportPath(id, kind)), guardianMidReportResponseSchema);

export const acknowledgeGuardianMidReport = async (id: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): Promise<ApiResult<GuardianMidReport>> =>
  read(await postJson(guardianMidAcknowledgePath(id, kind), {}), guardianMidReportResponseSchema);

export type PortalStatus = { open: boolean; message: string | null };

// Whether families can use the portal now. When it cannot be read the portal is taken as open, and the server says no.
export async function fetchGuardianPortalStatus(): Promise<PortalStatus> {
  const response = await getJson(GuardianApiPath.PORTAL_STATUS);
  const parsed = guardianPortalStatusResponseSchema.safeParse(response.body);
  return response.status === HttpStatus.OK && parsed.success ? parsed.data.data : { open: true, message: null };
}

export async function requestGuardianCode(email: string): Promise<GuardianSignInResult> {
  const response = await postJson(GuardianApiPath.CODE, { email: email.trim() });
  if (response.status === HttpStatus.OK) return GuardianSignInResult.OK;
  if (response.status === HttpStatus.FORBIDDEN) return GuardianSignInResult.CLOSED;
  return response.status === HttpStatus.BAD_REQUEST ? GuardianSignInResult.INVALID : GuardianSignInResult.UNAVAILABLE;
}

export type VerifyResult = { result: GuardianSignInResult.OK; me: GuardianMe } | { result: Exclude<GuardianSignInResult, GuardianSignInResult.OK> };

export async function verifyGuardianCode(email: string, code: string): Promise<VerifyResult> {
  const response = await postJson(GuardianApiPath.VERIFY, { email: email.trim(), code: code.trim() });
  if (response.status === HttpStatus.OK) {
    const parsed = guardianMeResponseSchema.safeParse(response.body);
    return parsed.success ? { result: GuardianSignInResult.OK, me: parsed.data.data } : { result: GuardianSignInResult.UNAVAILABLE };
  }
  if (response.status === HttpStatus.UNAUTHORIZED) return { result: GuardianSignInResult.WRONG_CODE };
  if (response.status === TOO_MANY) return { result: GuardianSignInResult.TOO_MANY };
  if (response.status === HttpStatus.FORBIDDEN) return { result: GuardianSignInResult.CLOSED };
  return { result: response.status === HttpStatus.BAD_REQUEST ? GuardianSignInResult.INVALID : GuardianSignInResult.UNAVAILABLE };
}

// Signs in with the token of the link in a mail. A link that has run out or is unknown answers 401, as a wrong code does.
export async function signInWithGuardianLink(token: string): Promise<VerifyResult> {
  const response = await postJson(GuardianApiPath.LINK, { token });
  if (response.status === HttpStatus.OK) {
    const parsed = guardianMeResponseSchema.safeParse(response.body);
    return parsed.success ? { result: GuardianSignInResult.OK, me: parsed.data.data } : { result: GuardianSignInResult.UNAVAILABLE };
  }
  if (response.status === HttpStatus.UNAUTHORIZED) return { result: GuardianSignInResult.WRONG_CODE };
  if (response.status === TOO_MANY) return { result: GuardianSignInResult.TOO_MANY };
  if (response.status === HttpStatus.FORBIDDEN) return { result: GuardianSignInResult.CLOSED };
  return { result: response.status === HttpStatus.BAD_REQUEST ? GuardianSignInResult.INVALID : GuardianSignInResult.UNAVAILABLE };
}

export const signOutGuardian = async () => void (await postJson(GuardianApiPath.LOGOUT, {}));
