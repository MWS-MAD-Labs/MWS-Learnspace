export const GUARDIAN_SESSION_COOKIE = "learnspace_guardian";

export enum GuardianAuthMessage {
  UNAUTHORIZED = "Unauthorized",
  CODE_INVALID = "The code is wrong or has expired",
  REPORT_NOT_FOUND = "Report not found",
  REPORT_REPLACED = "This report was replaced by a newer one",
  INVALID_ID = "Invalid id",
  CODE_TOO_MANY_ATTEMPTS = "Too many wrong codes. Request a new code",
  PORTAL_CLOSED = "The family portal is closed right now",
  LINK_INVALID = "This link has expired or is not valid",
}

export enum GuardianPortalMessage {
  INVALID_ID = "Invalid period id",
  NAME_REQUIRED = "Give the period a name",
  DATE_ORDER = "The portal must close on or after the day it opens",
  PERIOD_TOO_LONG = "A period can last at most 62 days",
  DEADLINE_ORDER = "The deadline for the notes must come before the portal opens",
  COVERS_TOGETHER = "Give both days the reports cover, or neither",
  COVERS_ORDER = "The first day covered must not be after the last",
  COVERS_BEFORE_DEADLINE = "The days covered must end by the deadline",
  OVERLAP = "Another period already shares a day with this one",
  NOT_FOUND = "Period not found",
}

export const GUARDIAN_PORTAL_ID = "default";

export const GUARDIAN_MAIL_SUBJECT = "Your Learnspace sign-in code";
export const GUARDIAN_NOTICE_SUBJECT = "A new report is ready on Learnspace";
export const GUARDIAN_SIGN_IN_PATH = "/guardian/sign-in";
// The sign-in page reads the token of a link in the mail from this query parameter.
export const GUARDIAN_LINK_PARAM = "link";
// A PNG, as mail programs do not show SVG. Served by the client from static/brand.
export const GUARDIAN_MAIL_LOGO_PATH = "/brand/millennia-logo-mail.png";
export const GUARDIAN_PERIOD_OPEN_SUBJECT = "Your child's report is ready on Learnspace";
export const GUARDIAN_PERIOD_CLOSING_SUBJECT = "The Learnspace report portal closes soon";
export const STAFF_DEADLINE_SUBJECT = "Notes for the reports are due soon";
