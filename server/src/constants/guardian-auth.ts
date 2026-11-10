export const GUARDIAN_SESSION_COOKIE = "learnspace_guardian";

export enum GuardianAuthMessage {
  UNAUTHORIZED = "Unauthorized",
  CODE_INVALID = "The code is wrong or has expired",
  REPORT_NOT_FOUND = "Report not found",
  REPORT_REPLACED = "This report was replaced by a newer one",
  INVALID_ID = "Invalid id",
  CODE_TOO_MANY_ATTEMPTS = "Too many wrong codes. Request a new code",
  PORTAL_CLOSED = "The family portal is closed right now",
}

export enum GuardianPortalMessage {
  INVALID_TIME = "Time must be HH:MM, from 00:00 to 23:59",
  INVALID_DAY = "Days must be Monday to Sunday",
  DAYS_REQUIRED = "Pick at least one day",
  DUPLICATE_DAY = "Each day can appear only once",
  TIME_ORDER = "The portal must open before it closes",
}

export const GUARDIAN_PORTAL_ID = "default";

export const GUARDIAN_MAIL_SUBJECT = "Your Learnspace sign-in code";
export const GUARDIAN_NOTICE_SUBJECT = "A new report is ready on Learnspace";
export const GUARDIAN_SIGN_IN_PATH = "/guardian/sign-in";
