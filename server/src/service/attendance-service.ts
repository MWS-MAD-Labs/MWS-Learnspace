import { AttendanceErrorMessage } from "../constants/attendance";
import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import { AttendanceCorrectionStatus, Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import {
  attendanceVersion,
  toAcademicYearRange,
  toAttendanceChangeResponse,
  toAttendanceRecordResponse,
  type AttendanceChangeResponse,
  type AttendanceDayResponse,
  type AttendanceSaveResponse,
} from "../model/attendance-model";
import type { AuthPrincipal } from "../model/auth-model";
import { parseIsoDate } from "../utils/date";
import type { AttendanceHistoryQuery, AttendanceSaveRequest } from "../validation/attendance-validation";
import { activeYearCovering } from "./attendance-year";
import { ClassRosterService } from "./class-roster-service";
import { HolidayService } from "./holiday-service";
import { ClassAccessService, inScope, type AttendanceAccess } from "./class-access-service";

const SERIALIZATION_FAILURE = "P2034";

const isSerializationFailure = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === SERIALIZATION_FAILURE;

// Visible students of an active class, or 403/404.
async function visibleAccess(classId: string, principal: AuthPrincipal) {
  await ClassAccessService.assertActiveClass(classId);
  const access = await ClassAccessService.attendanceAccess(classId, principal);
  if (!access.visible) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
  return access as AttendanceAccess & { visible: NonNullable<AttendanceAccess["visible"]> };
}

export class AttendanceService {
  // Special education teachers only see the students they support.
  static async getDay(classId: string, isoDate: string, principal: AuthPrincipal): Promise<AttendanceDayResponse> {
    const access = await visibleAccess(classId, principal);
    const year = await activeYearCovering(isoDate);
    await HolidayService.assertSchoolDay(isoDate);
    const date = parseIsoDate(isoDate);

    const visibleIds = access.visible.all ? undefined : { in: [...access.visible.ids] };
    const [students, records] = await Promise.all([
      // Who was in the class that day, not who is in it now.
      ClassRosterService.studentsOn(prismaClient, classId, isoDate, visibleIds),
      // Every record of the day counts for the version, so saves by different teachers guard each other.
      prismaClient.attendanceRecord.findMany({
        where: { class_id: classId, date },
        include: { _count: { select: { changes: true } }, correction_requests: { where: { status: AttendanceCorrectionStatus.PENDING }, select: { id: true } } },
      }),
    ]);
    const byStudent = new Map(records.map((record) => [record.student_id, record]));
    const rows = students.map((student) => {
      const record = byStudent.get(student.id);
      // Submitted attendance is locked: can_edit then means the user may ask for a correction.
      const canEdit = record ? inScope(access.correctable, student.id) : inScope(access.editable, student.id);
      // A record waiting for a decision can not be corrected again until it is decided.
      const pending = record?.correction_requests[0]?.id ?? null;
      return toAttendanceRecordResponse(student, record, canEdit && pending === null, pending);
    });
    return {
      date: isoDate,
      version: attendanceVersion(records),
      can_edit: rows.some((row) => row.can_edit),
      academic_year: toAcademicYearRange(year),
      records: rows,
    };
  }

  // First submits create the record and its first history row. A submitted record never changes here:
  // that goes through a correction request. Runs serializable, so two saves of the same day never both win.
  static async save(classId: string, request: AttendanceSaveRequest, principal: AuthPrincipal): Promise<AttendanceSaveResponse> {
    await ClassAccessService.assertActiveClass(classId);
    const access = await ClassAccessService.attendanceAccess(classId, principal);
    const { editable } = access;
    if (!editable) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await activeYearCovering(request.date);
    const date = parseIsoDate(request.date);
    const userId = principal.user.id;

    try {
      const version = await prismaClient.$transaction(
        async (tx) => {
          // Inside the transaction, so a holiday added at the same moment makes one of the two fail.
          await HolidayService.assertSchoolDay(request.date, tx);
          const existing = await tx.attendanceRecord.findMany({ where: { class_id: classId, date } });
          if (attendanceVersion(existing) !== request.expected_version) {
            throw new ResponseError(409, AttendanceErrorMessage.VERSION_CONFLICT);
          }

          const studentIds = request.records.map((record) => record.student_id);
          const inClass = await tx.student.count({ where: { id: { in: studentIds }, ...ClassRosterService.whereOn(classId, request.date) } });
          if (inClass !== studentIds.length) throw new ResponseError(400, AttendanceErrorMessage.STUDENT_NOT_IN_CLASS);
          const submitted = new Set(existing.map((record) => record.student_id));
          if (studentIds.some((studentId) => submitted.has(studentId))) throw new ResponseError(403, AttendanceErrorMessage.ALREADY_SUBMITTED);
          if (!studentIds.every((studentId) => inScope(editable, studentId))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);

          for (const input of request.records) {
            const values = { status: input.status, minutes_late: input.minutes_late ?? null, notes: input.notes };
            await tx.attendanceRecord.create({
              data: {
                student_id: input.student_id,
                class_id: classId,
                date,
                recorded_by_id: userId,
                ...values,
                changes: { create: { changed_by_id: userId, ...values } },
              },
            });
          }

          const saved = await tx.attendanceRecord.findMany({ where: { class_id: classId, date }, select: { updated_at: true } });
          return attendanceVersion(saved);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return { date: request.date, version, saved_count: request.records.length };
    } catch (error) {
      if (isSerializationFailure(error)) throw new ResponseError(409, AttendanceErrorMessage.VERSION_CONFLICT);
      throw error;
    }
  }

  static async history(classId: string, query: AttendanceHistoryQuery, principal: AuthPrincipal): Promise<AttendanceChangeResponse[]> {
    const access = await visibleAccess(classId, principal);
    if (!inScope(access.visible, query.student_id)) throw new ResponseError(404, AttendanceErrorMessage.RECORD_NOT_FOUND);
    const record = await prismaClient.attendanceRecord.findUnique({
      where: { student_id_class_id_date: { student_id: query.student_id, class_id: classId, date: parseIsoDate(query.date) } },
      include: { changes: { include: { changed_by: { select: { email: true, full_name: true } }, approved_by: { select: { email: true, full_name: true } } }, orderBy: { created_at: "asc" } } },
    });
    if (!record) throw new ResponseError(404, AttendanceErrorMessage.RECORD_NOT_FOUND);
    return record.changes.map(toAttendanceChangeResponse);
  }
}
