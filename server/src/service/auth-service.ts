import type { HubSessionClaims } from "mws-central-auth/server";
import {
  ALLOWED_HUB_SOURCES,
  AUTH_CACHE_TTL_SECONDS,
  AccessDecision,
  AccessDenialReason,
  AuthErrorMessage,
  HubSessionStep,
  HubSource,
  SsoRestoreFlag,
} from "../constants/auth";
import { CacheKey, cacheKey } from "../constants/cache";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { Cache } from "../lib/cache";
import { env } from "../lib/env";
import { hubSession } from "../lib/hub-session";
import { logger } from "../lib/logger";
import type {
  AuthPrincipal,
  CachedPrincipal,
  MeResponse,
} from "../model/auth-model";
import type { UserResponse } from "../model/user-model";
import { resolveReturnTo, type SsoQuery } from "../validation/auth-validation";
import { Permission } from "../permissions";
import { EmployeeUnitService } from "./employee-unit-service";
import { EntitlementService } from "./entitlement-service";
import { UserService } from "./user-service";

function deny(personId: string, reason: AccessDenialReason): never {
  logger.warn("Access denied", { personId, reason });
  throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
}

async function resolveUser(claims: HubSessionClaims): Promise<UserResponse> {
  const key = cacheKey(CacheKey.AUTH_PRINCIPAL, claims.sub);
  const cached = await Cache.get<CachedPrincipal>(key);
  if (cached?.decision === AccessDecision.ALLOWED) return cached.user;
  if (cached?.decision === AccessDecision.DENIED) {
    throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
  }

  const access = await EntitlementService.resolve(claims.sub);

  if (access.decision === AccessDecision.UNAVAILABLE) {
    throw new ResponseError(503, AuthErrorMessage.UNAVAILABLE);
  }

  if (access.decision === AccessDecision.DENIED) {
    await UserService.disable(claims.sub);
    await Cache.set(
      key,
      { decision: AccessDecision.DENIED },
      AUTH_CACHE_TTL_SECONDS.DENIED,
    );
    deny(claims.sub, access.reason);
  }

  // Who sees every unit needs no unit, so Central is not asked.
  const employee = await EmployeeUnitService.profileOf(claims.sub);
  const unitCentralId = access.permissions.includes(Permission.SCOPE_ORGANIZATION)
    ? undefined
    : employee === undefined
      ? undefined
      : employee?.unitId ?? null;
  const user = await UserService.upsertFromHub({
    personId: claims.sub,
    fullName: employee?.fullName,
    email: claims.email.toLowerCase().slice(0, LIMITS.EMAIL_MAX),
    role: access.role,
    permissions: access.permissions,
    entitlementVersion: access.version,
    unitCentralId,
  });
  await Cache.set(
    key,
    { decision: AccessDecision.ALLOWED, user },
    AUTH_CACHE_TTL_SECONDS.ALLOWED,
  );
  return user;
}

export class AuthService {
  static async authenticate(
    cookieHeader: string | undefined,
  ): Promise<AuthPrincipal> {
    const claims = await hubSession.fromCookieHeader(cookieHeader ?? null);
    if (!claims) throw new ResponseError(401, AuthErrorMessage.UNAUTHORIZED);

    if (!ALLOWED_HUB_SOURCES.includes(claims.source as HubSource)) {
      deny(claims.sub, AccessDenialReason.SOURCE_NOT_ALLOWED);
    }

    return { user: await resolveUser(claims), claims };
  }

  static async ssoRedirect(
    query: SsoQuery,
    cookieHeader: string | undefined,
  ): Promise<string> {
    const returnTo = query.returnTo
      ? resolveReturnTo(query.returnTo)!
      : env.APP_BASE_URL;
    const claims = await hubSession.fromCookieHeader(cookieHeader ?? null);
    const step = hubSession.step({
      claims,
      restored: query.restored === SsoRestoreFlag.RESTORED,
    }) as HubSessionStep;

    switch (step) {
      case HubSessionStep.OK:
        return returnTo;
      case HubSessionStep.RESTORE: {
        const back = new URL(`${env.APP_BASE_URL}/api/auth/sso`);
        back.searchParams.set("returnTo", returnTo);
        back.searchParams.set("restored", SsoRestoreFlag.RESTORED);
        return hubSession.restoreUrl(back.toString());
      }
      case HubSessionStep.HUB:
        return hubSession.homeUrl();
    }
  }

  static toMeResponse(principal: AuthPrincipal): MeResponse {
    const { unit_central_id: _unit, ...user } = principal.user;
    return {
      ...user,
      hub: {
        home_url: hubSession.homeUrl(),
        refresh_url: hubSession.refreshUrl(),
      },
      expires_in: Math.max(
        0,
        principal.claims.exp - Math.floor(Date.now() / 1000),
      ),
    };
  }
}
