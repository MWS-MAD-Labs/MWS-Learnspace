import { AttendanceChangeKind, SCHOOL_UTC_OFFSET } from "../constants/attendance";
import type { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AttendanceAuditResponse } from "../model/attendance-audit-model";
import { toAttendanceChangeResponse } from "../model/attendance-model";
import { addDays, formatIsoDate } from "../utils/date";
import type { AttendanceAuditQuery } from "../validation/attendance-validation";

// The start of a school day, as a moment in time.
const startOfSchoolDay = (isoDate: string) => new Date(`${isoDate}T00:00:00${SCHOOL_UTC_OFFSET}`);

function whereOf(query: AttendanceAuditQuery): Prisma.AttendanceChangeWhereInput {
  return {
    // from is the first school day and to the last, so the end is the start of the day after.
    created_at: { gte: startOfSchoolDay(query.from), lt: startOfSchoolDay(addDays(query.to, 1)) },
    ...(query.kind === AttendanceChangeKind.SUBMITTED ? { previous_status: null } : {}),
    ...(query.kind === AttendanceChangeKind.CORRECTED ? { previous_status: { not: null } } : {}),
    ...(query.changed_by ? { changed_by: { email: { contains: query.changed_by, mode: "insensitive" } } } : {}),
    ...(query.class_id ? { record: { class_id: query.class_id } } : {}),
  };
}

// Every submit and correction across classes, newest first. Only for attendance managers;
// the route checks the permission, so there is no per-class access to resolve here.
export class AttendanceAuditService {
  static async list(query: AttendanceAuditQuery): Promise<AttendanceAuditResponse> {
    const where = whereOf(query);
    const [total, changes] = await Promise.all([
      prismaClient.attendanceChange.count({ where }),
      prismaClient.attendanceChange.findMany({
        where,
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.size,
        take: query.size,
        include: {
          changed_by: { select: { email: true } },
          record: {
            select: {
              date: true,
              class: { select: { id: true, name: true } },
              student: { select: { id: true, nis: true, full_name: true } },
            },
          },
        },
      }),
    ]);

    return {
      items: changes.map((change) => ({
        ...toAttendanceChangeResponse(change),
        kind: change.previous_status === null ? AttendanceChangeKind.SUBMITTED : AttendanceChangeKind.CORRECTED,
        class: change.record.class,
        student: change.record.student,
        attendance_date: formatIsoDate(change.record.date),
      })),
      paging: { page: query.page, size: query.size, total, total_pages: Math.max(1, Math.ceil(total / query.size)) },
    };
  }
}
