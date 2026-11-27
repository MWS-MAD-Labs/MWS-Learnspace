// Who writes a subject of the class monthly report of a class: the subject teachers of the class for it, or the homeroom teachers when it has none.
export enum ReportSubjectSource {
  SUBJECT_TEACHER = "SUBJECT_TEACHER",
  HOMEROOM = "HOMEROOM",
}

// The scale a subject is marked on: three levels, named one way or the other. A student is marked at a level from 1 to 3.
export { ClassReportStatus, ReportScale } from "../generated/prisma/client";

export enum ReportLevel {
  FIRST = 1,
  SECOND = 2,
  THIRD = 3,
}

export const REPORT_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export enum ClassReportErrorMessage {
  INVALID_MONTH = "The month must be written as YYYY-MM",
  INVALID_OBJECTIVE_ID = "Invalid objective id",
  OBJECTIVE_UNKNOWN = "An objective is not one of this subject",
  SECTION_NOT_FOUND = "The subject is not in this report",
  NOT_WRITER = "Only the teacher of this subject, or the homeroom teacher when it has none, writes it",
  NOT_DRAFT = "The report is no longer a draft",
  VERSION_CONFLICT = "The data changed, reload and try again",
  INVALID_SCALE = "The scale must be one of the scales",
  INVALID_GRADE_ID = "Invalid grade id",
  GRADE_NOT_FOUND = "Grade not found",
  SUBJECT_NOT_FOUND = "A subject was not found",
  SUBJECT_REPEATED = "A subject is listed twice",
  SUBJECTS_REQUIRED = "The subjects are required",
  INVALID_SUBJECT_ID = "Invalid subject id",
}
