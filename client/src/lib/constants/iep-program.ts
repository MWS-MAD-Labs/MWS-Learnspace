// The sections of the IEP of a semester, in the order of the document. The numbers shown come from this order.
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

export enum IepProgramStatus {
  DRAFT = "DRAFT",
  IN_REVIEW = "IN_REVIEW",
  APPROVED = "APPROVED",
}

export enum IepNeedBasis {
  IDENTIFIED = "IDENTIFIED",
  NOT_FORMAL = "NOT_FORMAL",
}

export enum IepTeamRole {
  PRINCIPAL = "PRINCIPAL",
  CLASS_TEACHER = "CLASS_TEACHER",
  SE_TEACHER = "SE_TEACHER",
  SE_HEAD = "SE_HEAD",
  PARENT = "PARENT",
}

export enum IepAdaptation {
  MODIFICATION = "MODIFICATION",
  ACCOMMODATION = "ACCOMMODATION",
  OPTION = "OPTION",
}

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

// The days a service is given on, and a duration or a frequency that is whatever the timetable of the school says.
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
  RETURN = "RETURN",
  PULL_BACK = "PULL_BACK",
  REOPEN = "REOPEN",
  MARK_DONE = "MARK_DONE",
  REOPEN_SECTION = "REOPEN_SECTION",
}

// The lists the IEP chooses from, which the coordinator keeps.
export enum IepCatalogKind {
  PLACEMENT = "PLACEMENT",
  SUBJECT = "SUBJECT",
  PERFORMANCE_AREA = "PERFORMANCE_AREA",
  ACCOMMODATION_INSTRUCTIONAL = "ACCOMMODATION_INSTRUCTIONAL",
  ACCOMMODATION_ENVIRONMENT = "ACCOMMODATION_ENVIRONMENT",
  ACCOMMODATION_ASSESSMENT = "ACCOMMODATION_ASSESSMENT",
  EVALUATION_METHOD = "EVALUATION_METHOD",
  PARENT_COMMUNICATION = "PARENT_COMMUNICATION",
  NON_ACADEMIC_SERVICE = "NON_ACADEMIC_SERVICE",
}
