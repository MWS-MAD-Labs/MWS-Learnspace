import { z } from "zod";
import { AttendanceChangeKind, AttendanceCorrectionStatus, AttendanceStatus } from "#lib/constants/attendance.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-attendance.md.
export const attendanceRecordSchema = z.object({
  student: z.object({
    id: z.uuid(),
    nis: z.string().min(1).max(LIMITS.NIS_MAX).nullable(),
    full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX),
    nick_name: z.string().min(1).max(LIMITS.STUDENT_NICK_NAME_MAX),
  }),
  status: z.enum(AttendanceStatus).nullable(),
  minutes_late: z.number().int().min(LIMITS.MINUTES_LATE_MIN).max(LIMITS.MINUTES_LATE_MAX).nullable(),
  notes: z.string().max(LIMITS.ATTENDANCE_NOTES_MAX).nullable(),
  updated_at: z.string().nullable(),
  submitted: z.boolean(),
  submitted_at: z.string().nullable(),
  corrected: z.boolean(),
  can_edit: z.boolean(),
  pending_correction: z.uuid().nullable(),
});

export const attendanceDaySchema = z.object({
  date: z.string(),
  version: z.string().min(1).max(LIMITS.VERSION_MAX),
  can_edit: z.boolean(),
  academic_year: z.object({ start_date: z.string(), end_date: z.string().nullable() }),
  records: z.array(attendanceRecordSchema),
});

export const attendanceDayResponseSchema = z.object({ data: attendanceDaySchema });

export const attendanceSaveResponseSchema = z.object({
  data: z.object({ date: z.string(), version: z.string().min(1).max(LIMITS.VERSION_MAX), saved_count: z.number().int() }),
});

export const errorBodySchema = z.object({ errors: z.string() });

const valuesSchema = z.object({
  status: z.enum(AttendanceStatus),
  minutes_late: z.number().int().nullable(),
  notes: z.string().max(LIMITS.ATTENDANCE_NOTES_MAX).nullable(),
});

export const attendanceChangeSchema = z.object({
  changed_at: z.string(),
  changed_by: z.string().min(1).max(LIMITS.EMAIL_MAX),
  changed_by_name: z.string().min(1).max(LIMITS.MEMBER_NAME_MAX).nullable(),
  previous: valuesSchema.nullable(),
  current: valuesSchema,
  reason: z.string().max(LIMITS.CORRECTION_REASON_MAX).nullable(),
});

export const attendanceHistoryResponseSchema = z.object({ data: z.array(attendanceChangeSchema) });

const count = () => z.number().int().min(0);

const totalsSchema = z.object({
  [AttendanceStatus.PRESENT]: count(),
  [AttendanceStatus.LATE]: count(),
  [AttendanceStatus.SICK]: count(),
  [AttendanceStatus.EXCUSED_ABSENCE]: count(),
  [AttendanceStatus.UNEXCUSED_ABSENCE]: count(),
  NOT_RECORDED: count(),
});

export const attendanceRecapSchema = z.object({
  from: z.string(),
  to: z.string(),
  school_days: z.array(z.string()).max(LIMITS.RECAP_RESPONSE_DAYS_MAX),
  students: z
    .array(
      z.object({
        student: z.object({
          id: z.uuid(),
          nis: z.string().min(1).max(LIMITS.NIS_MAX).nullable(),
          full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX),
        }),
        days: z.array(z.enum(AttendanceStatus).nullable()),
        totals: totalsSchema,
        attendance_rate: z.number().min(0).max(100).nullable(),
      }),
    )
    .max(LIMITS.ATTENDANCE_RECORDS_MAX * 10),
});

export const attendanceRecapResponseSchema = z.object({ data: attendanceRecapSchema });

export const attendanceOverviewSchema = z.object({
  from: z.string(),
  to: z.string(),
  school_days: z.number().int().min(0).max(LIMITS.RECAP_RESPONSE_DAYS_MAX),
  classes: z
    .array(
      z.object({
        class: z.object({
          id: z.uuid(),
          name: z.string().min(1).max(LIMITS.CLASS_NAME_MAX),
          grade_name: z.string().min(1).max(LIMITS.GRADE_NAME_MAX),
        }),
        student_count: count().max(LIMITS.CLASS_STUDENTS_MAX),
        totals: totalsSchema,
        attendance_rate: z.number().min(0).max(100).nullable(),
      }),
    )
    .max(LIMITS.OVERVIEW_CLASSES_MAX),
  summary: z.object({
    student_count: count(),
    totals: totalsSchema,
    attendance_rate: z.number().min(0).max(100).nullable(),
  }),
  scope: z.object({
    classes: count().max(LIMITS.OVERVIEW_CLASSES_MAX),
    students: count(),
    homeroom_teachers: count().nullable(),
    se_teachers: count().nullable(),
  }),
  daily: z
    .array(z.object({ date: z.string(), totals: totalsSchema, attendance_rate: z.number().min(0).max(100).nullable() }))
    .max(LIMITS.RECAP_RESPONSE_DAYS_MAX),
});

const auditValuesSchema = z.object({
  status: z.enum(AttendanceStatus),
  minutes_late: z.number().int().min(LIMITS.MINUTES_LATE_MIN).max(LIMITS.MINUTES_LATE_MAX).nullable(),
  notes: z.string().max(LIMITS.ATTENDANCE_NOTES_MAX).nullable(),
});

export const attendanceAuditItemSchema = z.object({
  changed_at: z.string(),
  changed_by: z.string().min(1).max(LIMITS.EMAIL_MAX),
  changed_by_name: z.string().min(1).max(LIMITS.MEMBER_NAME_MAX).nullable(),
  kind: z.enum([AttendanceChangeKind.SUBMITTED, AttendanceChangeKind.CORRECTED]),
  class: z.object({ id: z.uuid(), name: z.string().min(1).max(LIMITS.CLASS_NAME_MAX) }),
  student: z.object({
    id: z.uuid(),
    nis: z.string().min(1).max(LIMITS.NIS_MAX).nullable(),
    full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX),
  }),
  attendance_date: z.string(),
  previous: auditValuesSchema.nullable(),
  current: auditValuesSchema,
  reason: z.string().max(LIMITS.CORRECTION_REASON_MAX).nullable(),
});

export const attendanceAuditSchema = z.object({
  items: z.array(attendanceAuditItemSchema).max(LIMITS.AUDIT_PAGE_SIZE_MAX),
  paging: z.object({
    page: z.number().int().min(1),
    size: z.number().int().min(1).max(LIMITS.AUDIT_PAGE_SIZE_MAX),
    total: count(),
    total_pages: z.number().int().min(1),
  }),
});

export const attendanceAuditResponseSchema = z.object({ data: attendanceAuditSchema });

export const attendanceOverviewResponseSchema = z.object({ data: attendanceOverviewSchema });

export const attendanceCorrectionSchema = z.object({
  id: z.uuid(),
  status: z.enum(AttendanceCorrectionStatus),
  created_at: z.string(),
  decided_at: z.string().nullable(),
  decision_note: z.string().max(LIMITS.DECISION_NOTE_MAX).nullable(),
  attendance_date: z.string(),
  class: z.object({ id: z.uuid(), name: z.string().min(1).max(LIMITS.CLASS_NAME_MAX) }),
  student: z.object({ id: z.uuid(), nis: z.string().min(1).max(LIMITS.NIS_MAX).nullable(), full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX) }),
  previous: valuesSchema,
  proposed: valuesSchema,
  reason: z.string().min(1).max(LIMITS.CORRECTION_REASON_MAX),
  requested_by: z.object({ email: z.email().max(LIMITS.EMAIL_MAX), full_name: z.string().min(1).max(LIMITS.MEMBER_NAME_MAX).nullable() }),
  decided_by: z.object({ email: z.email().max(LIMITS.EMAIL_MAX), full_name: z.string().min(1).max(LIMITS.MEMBER_NAME_MAX).nullable() }).nullable(),
  can_cancel: z.boolean(),
  can_decide: z.boolean(),
  seen: z.boolean(),
});

export const attendanceCorrectionListSchema = z.object({
  items: z.array(attendanceCorrectionSchema).max(LIMITS.AUDIT_PAGE_SIZE_MAX),
  paging: z.object({ page: z.number().int().min(1), size: z.number().int().min(1).max(LIMITS.AUDIT_PAGE_SIZE_MAX), total: count(), total_pages: z.number().int().min(1) }),
});

export const attendanceCorrectionCountsSchema = z.object({ to_review: count(), unseen_decided: count() });
export const attendanceCorrectionResponseSchema = z.object({ data: attendanceCorrectionSchema });
export const attendanceCorrectionListResponseSchema = z.object({ data: attendanceCorrectionListSchema });
export const attendanceCorrectionCountsResponseSchema = z.object({ data: attendanceCorrectionCountsSchema });

export type AttendanceAudit = z.infer<typeof attendanceAuditSchema>;
export type AttendanceAuditItem = z.infer<typeof attendanceAuditItemSchema>;
export type AttendanceOverview = z.infer<typeof attendanceOverviewSchema>;
export type AttendanceChange = z.infer<typeof attendanceChangeSchema>;
export type AttendanceRecap = z.infer<typeof attendanceRecapSchema>;
export type AttendanceDay = z.infer<typeof attendanceDaySchema>;
export type AttendanceRecord = z.infer<typeof attendanceRecordSchema>;
export type AttendanceCorrection = z.infer<typeof attendanceCorrectionSchema>;
export type AttendanceCorrectionList = z.infer<typeof attendanceCorrectionListSchema>;
export type AttendanceCorrectionCounts = z.infer<typeof attendanceCorrectionCountsSchema>;

export type AttendanceSaveRecord = {
  student_id: string;
  status: AttendanceStatus;
  minutes_late?: number;
  notes: string | null;
};

export type AttendanceSaveBody = { date: string; expected_version: string; records: AttendanceSaveRecord[]; reason?: string };
