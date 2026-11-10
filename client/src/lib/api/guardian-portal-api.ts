import { LoadStatus } from "#lib/constants/academic.ts";
import { ApiPath } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { guardianPortalResponseSchema, type GuardianPortal, type GuardianPortalBody } from "#lib/validation/guardian-portal.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { getJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

const parse = (body: unknown) => {
  const parsed = guardianPortalResponseSchema.safeParse(body);
  return parsed.success ? parsed.data.data : null;
};

export async function fetchGuardianPortal(): Promise<ApiResult<GuardianPortal>> {
  const response = await getJsonWithRefresh(ApiPath.GUARDIAN_PORTAL);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const data = parse(response.body);
  return data ? { status: LoadStatus.OK, data } : { status: LoadStatus.UNAVAILABLE };
}

export async function saveGuardianPortal(body: GuardianPortalBody): Promise<ChangeResult<GuardianPortal>> {
  return change(await putJsonWithRefresh(ApiPath.GUARDIAN_PORTAL, body), [HttpStatus.OK], parse);
}
