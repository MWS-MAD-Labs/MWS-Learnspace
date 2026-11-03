import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { NOT_RECORDED, type AttendanceRecapResponse } from "../model/attendance-recap-model";
import { formatIsoDate, schoolDaysBetween } from "../utils/date";
import type { AttendanceRecapQuery } from "../validation/attendance-validation";
import { activeYearCovering } from "./attendance-year";
import { attendanceRate, emptyTotals } from "./attendance-totals";
import { ClassAccessService } from "./class-access-service";
import { ClassRosterService } from "./class-roster-service";
import { HolidayService } from "./holiday-service";

export class AttendanceRecapService {
  static async recap(classId: string, query: AttendanceRecapQuery, principal: AuthPrincipal): Promise<AttendanceRecapResponse> {
    await ClassAccessService.assertActiveClass(classId);
    const access = await ClassAccessService.attendanceAccess(classId, principal);
    if (!access.visible) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await activeYearCovering(query.from, query.to);

    const schoolDays = schoolDaysBetween(query.from, query.to, await HolidayService.rangesBetween(query.from, query.to));
    // Only the days a student was in the class are expected of them: one who joined later or left earlier
    // has no missing records for the days outside.
    const roster = await ClassRosterService.daysInClasses(prismaClient, [classId], schoolDays, query.from, query.to);
    const membership = roster.days.get(classId)!;
    const wanted = [...membership.keys()].filter((id) => access.visible!.all || access.visible!.ids.has(id));
    const students = await prismaClient.student.findMany({ where: { id: { in: wanted } }, orderBy: { full_name: "asc" } });
    const records = roster.records.filter((record) => record.class_id === classId);
    const statusOf = new Map(records.map((record) => [`${record.student_id}:${formatIsoDate(record.date)}`, record.status]));

    return {
      from: query.from,
      to: query.to,
      school_days: schoolDays,
      students: students.map((student) => {
        const inClass = membership.get(student.id)!;
        const days = schoolDays.map((day) => statusOf.get(`${student.id}:${day}`) ?? null);
        const totals = emptyTotals();
        let expected = 0;
        days.forEach((status, index) => {
          if (status) totals[status] += 1;
          else if (inClass.has(schoolDays[index]!)) totals[NOT_RECORDED] += 1;
          if (status || inClass.has(schoolDays[index]!)) expected += 1;
        });
        return {
          student: { id: student.id, nis: student.nis, full_name: student.full_name },
          days,
          totals,
          attendance_rate: attendanceRate(totals, expected),
        };
      }),
    };
  }
}
