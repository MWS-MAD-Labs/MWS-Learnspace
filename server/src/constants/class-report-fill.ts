// What is left out when texts are put into many students at once, and the parts of a report that may be filled.
export enum ReportFillSkip {
  ALREADY_WRITTEN = "ALREADY_WRITTEN",
  NOT_WRITER = "NOT_WRITER",
  UNKNOWN_STUDENT = "UNKNOWN_STUDENT",
  UNKNOWN_SUBJECT = "UNKNOWN_SUBJECT",
  TOO_LONG = "TOO_LONG",
}

export enum MonthlyFillField {
  HIGHLIGHT = "highlight",
  AREAS_OF_GROWTH = "areas_of_growth",
  GOALS_NEXT_MONTH = "goals_next_month",
  CLASSROOM_SUPPORT = "classroom_support",
  PARENTAL_SUPPORT = "parental_support",
  CLOSING = "closing",
}

export enum PeriodFillField {
  ACCOMPLISHMENTS = "accomplishments",
  AREAS_OF_GROWTH = "areas_of_growth",
  CLASSROOM_SUPPORT = "classroom_support",
  PARENTAL_SUPPORT = "parental_support",
  CLOSING = "closing",
}
