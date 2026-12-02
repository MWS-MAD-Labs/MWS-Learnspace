export enum PcMentorErrorMessage {
  NOT_MENTOR = "You are not the mentor of this student's PC room",
  NOT_PASSION = "Only a Passion subject is written by the mentor",
  INVALID_STUDENT_ID = "Student id must be a valid UUID",
  INVALID_SEMESTER_ID = "Semester id must be a valid UUID",
  REPORT_NOT_OPENED = "The report of this student has not been opened yet",
}

// The path word of each kind of period report in the mentor API.
export enum PcMentorPeriod {
  MID_SEMESTER = "mid-semester",
  SEMESTER = "semester",
}
