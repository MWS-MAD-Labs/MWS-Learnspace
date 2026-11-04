import { z } from "zod";
import { AttendanceChangeKind, AttendanceErrorMessage, CorrectionErrorMessage, CorrectionScope, CorrectionView, SCHOOL_TIME_ZONE, STATUSES_NEEDING_NOTES } from "../constants/attendance";
import { LIMITS } from "../constants/limits";
import { AttendanceStatus } from "../generated/prisma/client";
import { isWeekday, isWithinCalendarMonths, todayIn } from "../utils/date";
import { isoDate } from "./date-validation";

// The active academic year is checked in the service, since it needs the database.
const schoolDate = () =>
  isoDate()
    .refine(isWeekday, { error: AttendanceErrorMessage.WEEKEND, abort: true })
    .refine((date) => date <= todayIn(SCHOOL_TIME_ZONE), AttendanceErrorMessage.FUTURE_DATE);

const recordSchema = z
  .object({
    student_id: z.uuid(AttendanceErrorMessage.INVALID_STUDENT_ID),
    status: z.enum(AttendanceStatus),
    minutes_late: z.number().int().min(LIMITS.MINUTES_LATE_MIN).max(LIMITS.MINUTES_LATE_MAX).nullable().optional(),
    notes: z
      .string()
      .trim()
      .max(LIMITS.ATTENDANCE_NOTES_MAX)
      .nullable()
      .optional()
      .transform((notes) => notes || null),
  })
  .strict()
  .refine(
    (record) => record.status === AttendanceStatus.LATE || record.minutes_late == null,
    AttendanceErrorMessage.MINUTES_LATE_ONLY_FOR_LATE,
  )
  .refine((record) => !STATUSES_NEEDING_NOTES.includes(record.status) || record.notes !== null, AttendanceErrorMessage.NOTES_REQUIRED);

// Query strings are text, so a whole number is read from digits only.
const wholeNumber = (message: string, min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);

export class AttendanceValidation {
  static readonly QUERY = z.object({ date: schoolDate() }).strict();

  static readonly HISTORY_QUERY = z
    .object({ date: schoolDate(), student_id: z.uuid(AttendanceErrorMessage.INVALID_STUDENT_ID) })
    .strict();

  // The active academic year is checked in the service.
  static readonly RECAP_QUERY = z
    .object({ from: isoDate(), to: isoDate().refine((date) => date <= todayIn(SCHOOL_TIME_ZONE), AttendanceErrorMessage.FUTURE_DATE) })
    .strict()
    .refine((range) => range.from <= range.to, AttendanceErrorMessage.RANGE_ORDER)
    .refine(
      (range) => isWithinCalendarMonths(range.from, range.to, LIMITS.RECAP_MONTHS_MAX),
      AttendanceErrorMessage.RANGE_TOO_LONG,
    );

  // The same period as a recap, for the whole school, optionally narrowed to one unit or one grade.
  static readonly OVERVIEW_QUERY = z
    .object({
      from: isoDate(),
      to: isoDate().refine((date) => date <= todayIn(SCHOOL_TIME_ZONE), AttendanceErrorMessage.FUTURE_DATE),
      unit_id: z.uuid(AttendanceErrorMessage.INVALID_UNIT_ID).optional(),
      grade_id: z.uuid(AttendanceErrorMessage.INVALID_GRADE_ID).optional(),
    })
    .strict()
    .refine((range) => range.from <= range.to, AttendanceErrorMessage.RANGE_ORDER)
    .refine(
      (range) => isWithinCalendarMonths(range.from, range.to, LIMITS.RECAP_MONTHS_MAX),
      AttendanceErrorMessage.RANGE_TOO_LONG,
    );

  // Days are school days in Jakarta, and no academic year is needed: the log spans years.
  static readonly AUDIT_QUERY = z
    .object({
      from: isoDate(),
      to: isoDate(),
      class_id: z.uuid(AttendanceErrorMessage.INVALID_CLASS_ID).optional(),
      search: z.string().trim().min(1).max(LIMITS.AUDIT_SEARCH_MAX).optional(),
      kind: z.enum(AttendanceChangeKind, { error: AttendanceErrorMessage.INVALID_KIND }).default(AttendanceChangeKind.ALL),
      page: wholeNumber(AttendanceErrorMessage.INVALID_PAGE, 1, 1_000_000).default(1),
      size: wholeNumber(AttendanceErrorMessage.INVALID_PAGE_SIZE, 1, LIMITS.AUDIT_PAGE_SIZE_MAX).default(LIMITS.AUDIT_PAGE_SIZE_DEFAULT),
    })
    .strict()
    .refine((range) => range.from <= range.to, AttendanceErrorMessage.RANGE_ORDER)
    .refine(
      (range) => isWithinCalendarMonths(range.from, range.to, LIMITS.AUDIT_MONTHS_MAX),
      AttendanceErrorMessage.RANGE_TOO_LONG,
    );

  // Submitted attendance changes only through a request: the new values and why.
  static readonly CORRECTION_REQUEST = z
    .object({
      date: schoolDate(),
      student_id: z.uuid(AttendanceErrorMessage.INVALID_STUDENT_ID),
      status: z.enum(AttendanceStatus),
      minutes_late: z.number().int().min(LIMITS.MINUTES_LATE_MIN).max(LIMITS.MINUTES_LATE_MAX).nullable().optional(),
      notes: z
        .string()
        .trim()
        .max(LIMITS.ATTENDANCE_NOTES_MAX)
        .nullable()
        .optional()
        .transform((notes) => notes || null),
      reason: z.string().trim().min(1, AttendanceErrorMessage.REASON_REQUIRED).max(LIMITS.CORRECTION_REASON_MAX),
    })
    .strict()
    .refine(
      (body) => body.status === AttendanceStatus.LATE || body.minutes_late == null,
      AttendanceErrorMessage.MINUTES_LATE_ONLY_FOR_LATE,
    )
    .refine((body) => !STATUSES_NEEDING_NOTES.includes(body.status) || body.notes !== null, AttendanceErrorMessage.NOTES_REQUIRED);

  static readonly CORRECTION_LIST_QUERY = z
    .object({
      scope: z.enum(CorrectionScope, { error: CorrectionErrorMessage.INVALID_SCOPE }),
      view: z.enum(CorrectionView, { error: CorrectionErrorMessage.INVALID_VIEW }).default(CorrectionView.PENDING),
      page: wholeNumber(AttendanceErrorMessage.INVALID_PAGE, 1, 1_000_000).default(1),
      size: wholeNumber(AttendanceErrorMessage.INVALID_PAGE_SIZE, 1, LIMITS.AUDIT_PAGE_SIZE_MAX).default(LIMITS.AUDIT_PAGE_SIZE_DEFAULT),
    })
    .strict();

  static readonly CORRECTION_PARAMS = z.object({ id: z.uuid(CorrectionErrorMessage.INVALID_ID) }).strict();

  static readonly CORRECTION_APPROVE = z
    .object({ note: z.string().trim().max(LIMITS.DECISION_NOTE_MAX).optional().transform((note) => note || null) })
    .strict();

  static readonly CORRECTION_REJECT = z
    .object({ note: z.string().trim().min(1, CorrectionErrorMessage.NOTE_REQUIRED).max(LIMITS.DECISION_NOTE_MAX) })
    .strict();

  static readonly SAVE = z
    .object({
      date: schoolDate(),
      expected_version: z.string().min(1).max(LIMITS.VERSION_MAX),
      records: z.array(recordSchema).min(1).max(LIMITS.ATTENDANCE_RECORDS_MAX),
    })
    .strict()
    .refine(
      (body) => new Set(body.records.map((record) => record.student_id)).size === body.records.length,
      AttendanceErrorMessage.DUPLICATE_STUDENT,
    );
}

export type AttendanceQuery = z.infer<typeof AttendanceValidation.QUERY>;
export type AttendanceHistoryQuery = z.infer<typeof AttendanceValidation.HISTORY_QUERY>;
export type AttendanceOverviewQuery = z.infer<typeof AttendanceValidation.OVERVIEW_QUERY>;
export type AttendanceRecapQuery = z.infer<typeof AttendanceValidation.RECAP_QUERY>;
export type AttendanceAuditQuery = z.infer<typeof AttendanceValidation.AUDIT_QUERY>;
export type AttendanceSaveRequest = z.infer<typeof AttendanceValidation.SAVE>;
export type CorrectionRequestInput = z.infer<typeof AttendanceValidation.CORRECTION_REQUEST>;
export type CorrectionListQuery = z.infer<typeof AttendanceValidation.CORRECTION_LIST_QUERY>;
