export const GUARDIAN_SESSION_COOKIE = "learnspace_guardian";

export enum GuardianAuthMessage {
  UNAUTHORIZED = "Unauthorized",
  CODE_INVALID = "The code is wrong or has expired",
  CODE_TOO_MANY_ATTEMPTS = "Too many wrong codes. Request a new code",
}

export const GUARDIAN_MAIL_SUBJECT = "Your Learnspace sign-in code";
