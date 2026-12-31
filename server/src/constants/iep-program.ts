// The sections of the IEP of a semester, in the order of the school's document. The numbers shown are counted from this order, so the
// document never skips one.
export enum IepProgramSection {
  IDENTITY = "IDENTITY",
  TEAM = "TEAM",
  PERFORMANCE = "PERFORMANCE",
  SERVICES = "SERVICES",
  GOALS = "GOALS",
  SCHEDULE = "SCHEDULE",
  MEASURES = "MEASURES",
  HOME = "HOME",
  CONSENT = "CONSENT",
}

export const IEP_PROGRAM_SECTIONS = Object.values(IepProgramSection);

// The sections the SE teacher marks done: the team comes from Central and the consent is recorded once the IEP is sent. Marking the
// last of them done sends the IEP to the coordinator.
export const IEP_PROGRAM_REQUIRED_SECTIONS: IepProgramSection[] = [
  IepProgramSection.IDENTITY,
  IepProgramSection.PERFORMANCE,
  IepProgramSection.SERVICES,
  IepProgramSection.GOALS,
  IepProgramSection.SCHEDULE,
  IepProgramSection.MEASURES,
  IepProgramSection.HOME,
];

// Why the student needs an IEP.
export enum IepNeedBasis {
  IDENTIFIED = "IDENTIFIED",
  NOT_FORMAL = "NOT_FORMAL",
}

// The members of the team that sign the IEP.
export enum IepTeamRole {
  PRINCIPAL = "PRINCIPAL",
  CLASS_TEACHER = "CLASS_TEACHER",
  SE_TEACHER = "SE_TEACHER",
  SE_HEAD = "SE_HEAD",
  PARENT = "PARENT",
}

// How a subject or a service is adapted: a modification, an accommodation, or a choice.
export enum IepAdaptation {
  MODIFICATION = "MODIFICATION",
  ACCOMMODATION = "ACCOMMODATION",
  OPTION = "OPTION",
}

// How long a session lasts, and how often it comes: "10 to 30 minutes", "2 to 3 times per week".
export enum IepDurationUnit {
  MINUTES = "MINUTES",
  HOURS = "HOURS",
  DAYS = "DAYS",
}

export enum IepFrequencyPeriod {
  DAY = "DAY",
  WEEK = "WEEK",
  MONTH = "MONTH",
}

// The days a service is given on, and a duration or frequency that is whatever the timetable of the school says.
export enum IepWeekday {
  MONDAY = "MONDAY",
  TUESDAY = "TUESDAY",
  WEDNESDAY = "WEDNESDAY",
  THURSDAY = "THURSDAY",
  FRIDAY = "FRIDAY",
  SATURDAY = "SATURDAY",
  SUNDAY = "SUNDAY",
}

export enum IepByTimetable {
  TIMETABLE = "TIMETABLE",
}

export enum IepConsentDecision {
  AGREE = "AGREE",
  DISAGREE = "DISAGREE",
}

export enum IepProgramCommand {
  SUBMIT = "SUBMIT",
  APPROVE = "APPROVE",
  REQUEST_REVISION = "REQUEST_REVISION",
  PULL_BACK = "PULL_BACK",
  REOPEN = "REOPEN",
  MARK_DONE = "MARK_DONE",
  REOPEN_SECTION = "REOPEN_SECTION",
}

export enum IepProgramErrorMessage {
  INVALID_SECTION = "Section must be one of the sections of the IEP",
  INVALID_KIND = "Kind must be a kind of IEP list",
  INVALID_COMMAND = "Command must be SUBMIT, APPROVE, REQUEST_REVISION, PULL_BACK, REOPEN, MARK_DONE or REOPEN_SECTION",
  SECTION_REQUIRED = "Say which section is marked done or opened again",
  SECTION_NOT_REQUIRED = "This section is not one the SE teacher marks done",
  SECTION_DONE = "This section is done. Open it again to change it",
  SECTION_NOT_DONE = "This section is not done",
  SECTION_NOT_FILLED = "Fill in this section before marking it done",
  PLAN_IEP_NOT_APPROVED = "The weekly work opens once the Plan IEP of the semester is approved",
  INVALID_DATE = "Dates are written as YYYY-MM-DD",
  INVALID_ACTIVE = "Active must be true or false",
  NOT_FOUND = "IEP not found",
  OPEN_NOTES = "Answer the points of the coordinator first",
  POINTS_NOT_SENT = "Request the revision or remove its points before approving",
  UNCLEAR_LEFT = "Reply to or close every unclear point first",
  NO_POINTS = "Add at least one point to revise first",
  NOTE_SECTION = "The team and the consent are not revised here",
  NOTE_SENT = "This point was already sent",
  NOTE_ANSWERED = "This point was already answered",
  NOTE_NOT_UNCLEAR = "Only an unclear point is replied to or closed",
  SECTION_NOT_ASKED = "Only the sections of the revision are open",
  SEMESTER_NOT_FOUND = "Semester not found",
  SEMESTER_CLOSED = "A Plan IEP can be started only for the semester that is running or the next one",
  ALREADY_EXISTS = "This student already has an IEP for the semester",
  NOT_DRAFT = "The IEP can be written only while it is a draft",
  TEAM_NOT_EDITABLE = "The team is read from Central and is not written here",
  RANGE = "The second number cannot be less than the first",
  NOT_IN_REVIEW = "The IEP is not waiting for a review",
  NOT_YOUR_PHASE = "The IEP waits for the reviewers of another phase",
  OWN_STUDENT = "You support this student, so another reviewer decides on this IEP",
  NOT_APPROVED = "The IEP is not approved",
  CONSENT_INCOMPLETE = "The consent needs the decision, the full name and the date",
  CONSENT_NOT_YET = "The consent is recorded once the IEP is with the coordinator or approved",
  REASON_REQUIRED = "Say why the IEP goes back",
  INCOMPLETE = "Fill in every section except the team and the consent before sending the IEP. Still empty:",
  NOT_IN_LIST = "Choose from the list of the school",
  DUPLICATE = "Each choice can be made once",
  CATALOG_NOT_FOUND = "List item not found",
  CATALOG_EXISTS = "This item is already in the list",
  KEPT_IN_CENTRAL = "This list is kept in Central",
  SUBJECTS_FROM_CENTRAL = "The subjects come from Central and are not kept here",
}
