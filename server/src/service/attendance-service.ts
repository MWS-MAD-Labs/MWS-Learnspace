import { AttendanceErrorMessage } from "../constants/attendance";
import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import { Prisma } from "../generated/prisma/client";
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

type SaveRecord = AttendanceSaveRequest["records"][number];

// Visible students of an active class, or 403/404.
async function visibleAccess(classId: string, principal: AuthPrincipal) {
  await ClassAccessService.assertActiveClass(classId);
  const access = await ClassAccessService.attendanceAccess(classId, principal);
  if (!access.visible) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
  return access as AttendanceAccess & { visible: NonNullable<AttendanceAccess["visible"]> };
}

const sameValues = (record: { status: string; minutes_late: number | null; notes: string | null }, input: SaveRecord) =>
  record.status === input.status && record.minutes_late === (input.minutes_late ?? null) && record.notes === input.notes;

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
      prismaClient.attendanceRecord.findMany({ where: { class_id: classId, date }, include: { _count: { select: { changes: true } } } }),
    ]);
    const byStudent = new Map(records.map((record) => [record.student_id, record]));
    const rows = students.map((student) => {
      const record = byStudent.get(student.id);
      // Submitted attendance is locked unless the user may correct it.
      const canEdit = inScope(access.editable, student.id) && (!record || access.canCorrect);
      return toAttendanceRecordResponse(student, record, canEdit);
    });
    return {
      date: isoDate,
      version: attendanceVersion(records),
      can_edit: rows.some((row) => row.can_edit),
      academic_year: toAcademicYearRange(year),
      records: rows,
    };
  }

  // First submits create the record; corrections need the manage permission and a reason.
  // Both write a history row. Runs serializable, so two saves of the same day never both win.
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
          if (!studentIds.every((studentId) => inScope(editable, studentId))) {
            throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
          }

          const byStudent = new Map(existing.map((record) => [record.student_id, record]));
          const corrections = request.records.filter((record) => byStudent.has(record.student_id));
          if (corrections.length > 0 && !access.canCorrect) throw new ResponseError(403, AttendanceErrorMessage.ALREADY_SUBMITTED);
          if (corrections.length > 0 && !request.reason) throw new ResponseError(400, AttendanceErrorMessage.REASON_REQUIRED);

          for (const input of request.records) {
            const values = { status: input.status, minutes_late: input.minutes_late ?? null, notes: input.notes };
            const current = byStudent.get(input.student_id);
            if (!current) {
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
            } else if (!sameValues(current, input)) {
              await tx.attendanceRecord.update({ where: { id: current.id }, data: { ...values, recorded_by_id: userId } });
              await tx.attendanceChange.create({
                data: {
                  record_id: current.id,
                  changed_by_id: userId,
                  previous_status: current.status,
                  previous_minutes_late: current.minutes_late,
                  previous_notes: current.notes,
                  ...values,
                  reason: request.reason,
                },
              });
            }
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
      include: { changes: { include: { changed_by: { select: { email: true, full_name: true } } }, orderBy: { created_at: "asc" } } },
    });
    if (!record) throw new ResponseError(404, AttendanceErrorMessage.RECORD_NOT_FOUND);
    return record.changes.map(toAttendanceChangeResponse);
  }
}
