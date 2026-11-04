import { AttendanceChangeKind, SCHOOL_UTC_OFFSET } from "../constants/attendance";
import type { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AttendanceAuditResponse } from "../model/attendance-audit-model";
import { toAttendanceChangeResponse } from "../model/attendance-model";
import type { AuthPrincipal } from "../model/auth-model";
import { addDays, formatIsoDate } from "../utils/date";
import type { AttendanceAuditQuery } from "../validation/attendance-validation";
import { UnitScopeService, type UnitScope } from "./unit-scope-service";

// The start of a school day, as a moment in time.
const startOfSchoolDay = (isoDate: string) => new Date(`${isoDate}T00:00:00${SCHOOL_UTC_OFFSET}`);

function whereOf(query: AttendanceAuditQuery, scope: UnitScope): Prisma.AttendanceChangeWhereInput {
  const kindSearch = query.search?.toUpperCase();
  const search: Prisma.AttendanceChangeWhereInput[] = query.search
    ? [
        { changed_by: { email: { contains: query.search, mode: "insensitive" } } },
        { changed_by: { full_name: { contains: query.search, mode: "insensitive" } } },
        { record: { class: { name: { contains: query.search, mode: "insensitive" } } } },
        { record: { student: { full_name: { contains: query.search, mode: "insensitive" } } } },
        { record: { student: { nis: { contains: query.search, mode: "insensitive" } } } },
        ...(AttendanceChangeKind.SUBMITTED.includes(kindSearch ?? "") ? [{ previous_status: null }] : []),
        ...(AttendanceChangeKind.CORRECTED.includes(kindSearch ?? "") ? [{ previous_status: { not: null } }] : []),
      ]
    : [];
  return {
    record: { class: { ...UnitScopeService.classWhere(scope), ...(query.class_id ? { id: query.class_id } : {}) } },
    // from is the first school day and to the last, so the end is the start of the day after.
    created_at: { gte: startOfSchoolDay(query.from), lt: startOfSchoolDay(addDays(query.to, 1)) },
    ...(query.kind === AttendanceChangeKind.SUBMITTED ? { previous_status: null } : {}),
    ...(query.kind === AttendanceChangeKind.CORRECTED ? { previous_status: { not: null } } : {}),
    ...(search.length > 0 ? { OR: search } : {}),
  };
}

// Every submit and correction across the classes in the unit scope of the user, newest first.
// The route checks the permission.
export class AttendanceAuditService {
  static async list(query: AttendanceAuditQuery, principal: AuthPrincipal): Promise<AttendanceAuditResponse> {
    const where = whereOf(query, await UnitScopeService.of(principal));
    const [total, changes] = await Promise.all([
      prismaClient.attendanceChange.count({ where }),
      prismaClient.attendanceChange.findMany({
        where,
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.size,
        take: query.size,
        include: {
          changed_by: { select: { email: true, full_name: true } },
          approved_by: { select: { email: true, full_name: true } },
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
