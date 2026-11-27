// Who writes a subject of the class monthly report of a class: the subject teachers of the class for it, or the homeroom teachers when it has none.
export enum ReportSubjectSource {
  SUBJECT_TEACHER = "SUBJECT_TEACHER",
  HOMEROOM = "HOMEROOM",
}

export enum ClassReportErrorMessage {
  INVALID_GRADE_ID = "Invalid grade id",
  GRADE_NOT_FOUND = "Grade not found",
  SUBJECT_NOT_FOUND = "A subject was not found",
  SUBJECT_REPEATED = "A subject is listed twice",
  SUBJECTS_REQUIRED = "The subjects are required",
  INVALID_SUBJECT_ID = "Invalid subject id",
}
