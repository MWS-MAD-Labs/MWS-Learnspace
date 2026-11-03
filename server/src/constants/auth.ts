export enum HubSource {
  EMPLOYEE = "employee",
  INTERN = "intern",
  STUDENT = "student",
}

export const ALLOWED_HUB_SOURCES: readonly HubSource[] = [HubSource.EMPLOYEE];

export enum HubSessionStep {
  OK = "ok",
  RESTORE = "restore",
  HUB = "hub",
}

export enum SsoRestoreFlag {
  RESTORED = "1",
}

export enum AccessDecision {
  ALLOWED = "ALLOWED",
  DENIED = "DENIED",
  UNAVAILABLE = "UNAVAILABLE",
}

export enum AccessDenialReason {
  SOURCE_NOT_ALLOWED = "SOURCE_NOT_ALLOWED",
  ENTITLEMENT_NOT_FOUND = "ENTITLEMENT_NOT_FOUND",
  ENTITLEMENT_INACTIVE = "ENTITLEMENT_INACTIVE",
  PERSON_MISMATCH = "PERSON_MISMATCH",
  APPLICATION_MISMATCH = "APPLICATION_MISMATCH",
  ORGANIZATION_MISMATCH = "ORGANIZATION_MISMATCH",
  INVALID_ENTITLEMENT = "INVALID_ENTITLEMENT",
  MISSING_USE_PERMISSION = "MISSING_USE_PERMISSION",
}

export enum AuthErrorMessage {
  UNAUTHORIZED = "Unauthorized",
  ACCESS_DENIED = "Access denied",
  UNAVAILABLE = "Access check unavailable",
  INVALID_RETURN_TO = "Invalid return address",
  RETURN_TO_TOO_LONG = "Return address is too long",
}

export const AUTH_CACHE_TTL_SECONDS = {
  ALLOWED: 60,
  DENIED: 30,
} as const;
