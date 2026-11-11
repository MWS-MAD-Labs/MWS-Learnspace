import { LoadStatus } from "#lib/constants/academic.ts";
import { ApiPath, guardianPortalPeriodPath } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import {
  guardianPortalResponseSchema,
  portalPeriodRemovedResponseSchema,
  portalPeriodResponseSchema,
  portalPeriodsResponseSchema,
  type GuardianPortal,
  type GuardianPortalBody,
  type PortalPeriod,
  type PortalPeriodBody,
} from "#lib/validation/guardian-portal.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { deleteJsonWithRefresh, getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

const portal = (body: unknown) => {
  const parsed = guardianPortalResponseSchema.safeParse(body);
  return parsed.success ? parsed.data.data : null;
};
const period = (body: unknown) => {
  const parsed = portalPeriodResponseSchema.safeParse(body);
  return parsed.success ? parsed.data.data : null;
};

export async function fetchGuardianPortal(): Promise<ApiResult<GuardianPortal>> {
  const response = await getJsonWithRefresh(ApiPath.GUARDIAN_PORTAL);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const data = portal(response.body);
  return data ? { status: LoadStatus.OK, data } : { status: LoadStatus.UNAVAILABLE };
}

export async function saveGuardianPortal(body: GuardianPortalBody): Promise<ChangeResult<GuardianPortal>> {
  return change(await putJsonWithRefresh(ApiPath.GUARDIAN_PORTAL, body), [HttpStatus.OK], portal);
}

export async function fetchPortalPeriods(): Promise<ApiResult<PortalPeriod[]>> {
  const response = await getJsonWithRefresh(ApiPath.GUARDIAN_PORTAL_PERIODS);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = portalPeriodsResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

export async function addPortalPeriod(body: PortalPeriodBody): Promise<ChangeResult<PortalPeriod>> {
  return change(await postJsonWithRefresh(ApiPath.GUARDIAN_PORTAL_PERIODS, body), [HttpStatus.CREATED], period);
}

export async function changePortalPeriod(id: string, body: PortalPeriodBody): Promise<ChangeResult<PortalPeriod>> {
  return change(await putJsonWithRefresh(guardianPortalPeriodPath(id), body), [HttpStatus.OK], period);
}

export async function removePortalPeriod(id: string): Promise<ChangeResult<string>> {
  return change(await deleteJsonWithRefresh(guardianPortalPeriodPath(id)), [HttpStatus.OK], (body) => {
    const parsed = portalPeriodRemovedResponseSchema.safeParse(body);
    return parsed.success ? parsed.data.data.id : null;
  });
}
