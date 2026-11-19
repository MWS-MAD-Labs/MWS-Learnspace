// Which strategies a list shows: the active ones (the default), the retired ones, or both. Retired and both are for a manager.
export enum MtssActiveFilter {
  TRUE = "true",
  FALSE = "false",
  ALL = "all",
}

// Who a person is looked for as: a lead needs to write cases, a team member only to see them.
export enum MtssPeopleRole {
  LEAD = "LEAD",
  MEMBER = "MEMBER",
}

// The status of a student in a roster: the status Central gives, active or not.
export enum MtssStudentStatus {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
}

export enum MtssStudentSort {
  NIS = "nis",
}

export enum MtssSortOrder {
  ASC = "asc",
  DESC = "desc",
}

export enum MtssErrorMessage {
  INVALID_GENDER = "Invalid gender",
  INVALID_STUDENT_STATUS = "Status must be ACTIVE or INACTIVE",
  INVALID_SORT = "Students can be sorted by nis only",
  INVALID_ORDER = "Order must be asc or desc",
  CLASS_NOT_FOUND = "Class not found",
  INVALID_PEOPLE_ROLE = "role must be LEAD or MEMBER",
  INVALID_ID = "Invalid id",
  INVALID_PAGE = "Page must be a whole number of 1 or more",
  INVALID_PAGE_SIZE = "Page size is out of range",
  INVALID_AREA = "Invalid area",
  INVALID_TIER = "Invalid tier",
  INVALID_STATUS = "Invalid case status",
  INVALID_ACTIVE = "is_active must be true, false or all",
  INVALID_VERSION = "Invalid version",
  POINT_ONE_LINE = "A point is written on one line",
  DUPLICATE_VALUE = "A value is listed twice",
  STUDENT_NOT_FOUND = "Student not found",
  CASE_NOT_FOUND = "Case not found",
  STRATEGY_NOT_FOUND = "Strategy not found",
  STRATEGY_EXISTS = "A strategy with this name already exists",
  CASE_OPEN_FOR_AREA = "This student already has an open case for this area",
  CASE_NOT_INTAKE = "The case is past intake and can no longer be edited here",
  VERSION_CONFLICT = "This changed while you were looking. Reload and try again",
  SAFETY_STOP = "A safety concern needs a formal pathway before MTSS",
  PATHWAY_REFERENCE_NOT_ALLOWED = "A pathway reference goes with a formal pathway only",
  LEAD_NOT_FOUND = "The lead has to be someone who may write MTSS cases",
  MEMBER_NOT_FOUND = "A team member has to be someone who may see MTSS cases",
  MANAGER_ONLY_FILTER = "Only a manager can list retired strategies",
  INVALID_DECISION_TYPE = "Invalid decision type",
  INVALID_DECISION_STATUS = "Invalid decision status",
  INVALID_DATE = "Dates are written as YYYY-MM-DD",
  DECISION_NOT_FOUND = "Decision not found",
  DECISION_PENDING = "This case already has a decision waiting for a manager",
  DECISION_NOT_ALLOWED = "This decision does not fit the tier the case is at",
  DECISION_NOT_PENDING = "This decision was already decided",
  DECISION_OWN = "Another manager has to decide on a proposal you made",
  DECISION_NOT_YOURS = "Only the person who proposed a decision can withdraw it",
  CASE_CLOSED = "The case is closed",
  REVIEW_DATE_REQUIRED = "A review date is needed",
  REVIEW_DATE_NOT_ALLOWED = "Closing a case takes no review date",
  REVIEW_DATE_PAST = "The review date must come after today",
  REVIEW_DATE_FAR = "The review date is too far ahead",
  CLOSURE_REASON_REQUIRED = "Closing a case needs a reason",
  CLOSURE_REASON_NOT_ALLOWED = "Only closing a case takes a closure reason",
  NOTE_REQUIRED = "Write why the decision is refused",
}
