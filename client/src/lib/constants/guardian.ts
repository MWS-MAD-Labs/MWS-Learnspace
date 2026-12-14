export enum GuardianStep {
  EMAIL = "email",
  SENT = "sent",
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
  CLOSED = "closed",
  UNAVAILABLE = "unavailable",
}

export enum GuardianGoalStatus {
  ACTIVE = "ACTIVE",
  ACHIEVED = "ACHIEVED",
}

// The query parameter of the sign-in link in the mails, as the server writes it.
export const GUARDIAN_LINK_PARAM = "link";

// What a report in the list of a guardian is; the reports of a semester stand out.
export enum GuardianReportKind {
  IEP = "iep",
  MONTHLY = "monthly",
  MID_SEMESTER = "mid-semester",
  SEMESTER = "semester",
}

// A report shared longer ago than this, in months, is under Earlier Reports.
export const GUARDIAN_RECENT_MONTHS = 3;

export const GUARDIAN_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The parts of the monthly report as a family reads it on a screen, each an anchor the links at its side go to.
export enum GuardianReadingSection {
  FOCUS = "learning-focus",
  HIGHLIGHTS = "highlights",
  AREAS_OF_GROWTH = "areas-of-growth",
  GOALS_NEXT_MONTH = "goals-next-month",
  CLASSROOM_SUPPORT = "classroom-support",
  PARENTAL_SUPPORT = "parental-support",
  CLOSING = "positive-note",
  OBJECTIVES = "learning-objectives",
  PHOTOS = "photos",
}
