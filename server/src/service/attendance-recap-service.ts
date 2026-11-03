import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { NOT_RECORDED, type AttendanceRecapResponse } from "../model/attendance-recap-model";
import { formatIsoDate, parseIsoDate, schoolDaysBetween } from "../utils/date";
import type { AttendanceRecapQuery } from "../validation/attendance-validation";
import { activeYearCovering } from "./attendance-year";
import { attendanceRate, emptyTotals } from "./attendance-totals";
import { ClassAccessService } from "./class-access-service";
import { HolidayService } from "./holiday-service";

export class AttendanceRecapService {
  static async recap(classId: string, query: AttendanceRecapQuery, principal: AuthPrincipal): Promise<AttendanceRecapResponse> {
    await ClassAccessService.assertActiveClass(classId);
    const access = await ClassAccessService.attendanceAccess(classId, principal);
    if (!access.visible) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await activeYearCovering(query.from, query.to);

    const schoolDays = schoolDaysBetween(query.from, query.to, await HolidayService.rangesBetween(query.from, query.to));
    const visibleIds = access.visible.all ? undefined : { in: [...access.visible.ids] };
    const students = await prismaClient.student.findMany({
      where: { class_id: classId, is_active: true, id: visibleIds },
      orderBy: { full_name: "asc" },
    });
    const records = await prismaClient.attendanceRecord.findMany({
      where: {
        class_id: classId,
        student_id: { in: students.map((student) => student.id) },
        date: { gte: parseIsoDate(query.from), lte: parseIsoDate(query.to) },
      },
      select: { student_id: true, date: true, status: true },
    });
    const statusOf = new Map(records.map((record) => [`${record.student_id}:${formatIsoDate(record.date)}`, record.status]));

    return {
      from: query.from,
      to: query.to,
      school_days: schoolDays,
      students: students.map((student) => {
        const days = schoolDays.map((day) => statusOf.get(`${student.id}:${day}`) ?? null);
        const totals = emptyTotals();
        for (const status of days) totals[status ?? NOT_RECORDED] += 1;
        return {
          student: { id: student.id, nis: student.nis, full_name: student.full_name },
          days,
          totals,
          attendance_rate: attendanceRate(totals, schoolDays.length),
        };
      }),
    };
  }
}
