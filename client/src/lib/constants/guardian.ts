export enum GuardianStep {
  EMAIL = "email",
  CODE = "code",
}

export enum GuardianSessionStatus {
  LOADING = "loading",
  SIGNED_IN = "signed-in",
  SIGNED_OUT = "signed-out",
  CLOSED = "closed",
  UNAVAILABLE = "unavailable",
}

export enum GuardianSignInResult {
  OK = "ok",
  INVALID = "invalid",
  WRONG_CODE = "wrong-code",
  TOO_MANY = "too-many",
  CLOSED = "closed",
  UNAVAILABLE = "unavailable",
}

export enum GuardianGoalStatus {
  ACTIVE = "ACTIVE",
  ACHIEVED = "ACHIEVED",
}

export const GUARDIAN_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
