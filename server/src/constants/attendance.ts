import { AttendanceStatus } from "../generated/prisma/client";

// The school's day boundary, so "today" does not follow the server clock.
export const SCHOOL_TIME_ZONE = "Asia/Jakarta";

// Jakarta has no daylight saving, so a school day starts at a fixed offset from UTC.
export const SCHOOL_UTC_OFFSET = "+07:00";

// Which entries of the audit log to list. A submit is the first entry of a record, a correction any later one.
export enum AttendanceChangeKind {
  ALL = "ALL",
  SUBMITTED = "SUBMITTED",
  CORRECTED = "CORRECTED",
}

// Version of a day that has no records yet.
export const EMPTY_ATTENDANCE_VERSION = "0";

export enum AttendanceErrorMessage {
  FUTURE_DATE = "Attendance can not be in the future",
  WEEKEND = "Attendance is only for Monday to Friday",
  OUTSIDE_YEAR = "Date is outside the active academic year",
  DUPLICATE_STUDENT = "Each student can appear only once",
  MINUTES_LATE_ONLY_FOR_LATE = "Minutes late is only for LATE",
  STUDENT_NOT_IN_CLASS = "Every student must be active in this class",
  VERSION_CONFLICT = "Attendance was changed by someone else. Reload and try again.",
  INVALID_STUDENT_ID = "Invalid student id",
  NOTES_REQUIRED = "Notes are required for Late, Sick and Excused",
  ALREADY_SUBMITTED = "Submitted attendance can only be corrected by an attendance manager",
  REASON_REQUIRED = "A reason is required to correct submitted attendance",
  RECORD_NOT_FOUND = "Attendance record not found",
  RANGE_ORDER = "The start date must not be after the end date",
  RANGE_TOO_LONG = "The range can be at most 3 months",
  INVALID_PAGE = "Page must be a positive whole number",
  INVALID_PAGE_SIZE = "Size must be a whole number from 1 to 100",
  INVALID_KIND = "Type must be ALL, SUBMITTED or CORRECTED",
  INVALID_CLASS_ID = "Invalid class id",
  INVALID_UNIT_ID = "Invalid unit id",
  INVALID_GRADE_ID = "Invalid grade id",
  HOLIDAY = "That day is a school holiday",
}

// These statuses need a note saying why.
export const STATUSES_NEEDING_NOTES: readonly AttendanceStatus[] = [
  AttendanceStatus.LATE,
  AttendanceStatus.SICK,
  AttendanceStatus.EXCUSED_ABSENCE,
];

// Present and late both count as attending in the recap rate.
export const ATTENDING_STATUSES: readonly AttendanceStatus[] = [AttendanceStatus.PRESENT, AttendanceStatus.LATE];
