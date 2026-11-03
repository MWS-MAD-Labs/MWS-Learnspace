import type { AttendanceStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { NOT_RECORDED, type AttendanceTotals } from "../model/attendance-recap-model";
import type { AttendanceOverviewResponse } from "../model/attendance-overview-model";
import { schoolDaysBetween } from "../utils/date";
import type { AttendanceRecapQuery } from "../validation/attendance-validation";
import { activeYearCovering } from "./attendance-year";
import type { AuthPrincipal } from "../model/auth-model";
import { ClassRosterService } from "./class-roster-service";
import { HolidayService } from "./holiday-service";
import { attendanceRate, emptyTotals } from "./attendance-totals";
import { UnitScopeService } from "./unit-scope-service";

// A period across every class of the active year, for people allowed to see all attendance.
// The route checks the permission; classes are limited to the unit scope of the user.
export class AttendanceOverviewService {
  static async overview(query: AttendanceRecapQuery, principal: AuthPrincipal): Promise<AttendanceOverviewResponse> {
    await activeYearCovering(query.from, query.to);
    const schoolDays = schoolDaysBetween(query.from, query.to, await HolidayService.rangesBetween(query.from, query.to));
    const schoolDaySet = new Set(schoolDays);

    const classes = await prismaClient.class.findMany({
      where: { is_active: true, academic_year: { is_active: true }, ...UnitScopeService.classWhere(await UnitScopeService.of(principal)) },
      select: { id: true, name: true, grade: { select: { name: true } } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    const classIds = classes.map((klass) => klass.id);
    // A student counts in a class for the days they were in it, so one who moved is in both, each for its days.
    const roster = await ClassRosterService.daysInClasses(prismaClient, classIds, schoolDays, query.from, query.to);
    const recordsOf = new Map<string, AttendanceStatus[]>(classIds.map((id) => [id, []]));
    for (const record of roster.records) {
      if (schoolDaySet.has(record.date.toISOString().slice(0, 10))) recordsOf.get(record.class_id)?.push(record.status);
    }

    const summaryTotals = emptyTotals();
    let summaryStudents = 0;
    const rows = classes.map((klass) => {
      const students = roster.days.get(klass.id)!;
      let expected = 0;
      for (const inClass of students.values()) expected += [...inClass].filter((day) => schoolDaySet.has(day)).length;
      const studentCount = students.size;
      const totals: AttendanceTotals = emptyTotals();
      for (const status of recordsOf.get(klass.id)!) totals[status] += 1;
      const recorded = recordsOf.get(klass.id)!.length;
      totals[NOT_RECORDED] = expected - recorded;
      for (const key of Object.keys(totals) as (keyof AttendanceTotals)[]) summaryTotals[key] += totals[key];
      summaryStudents += studentCount;
      return {
        class: { id: klass.id, name: klass.name, grade_name: klass.grade.name },
        student_count: studentCount,
        totals,
        attendance_rate: attendanceRate(totals, expected),
      };
    });

    const summaryExpected = Object.values(summaryTotals).reduce((sum, count) => sum + count, 0);
    return {
      from: query.from,
      to: query.to,
      school_days: schoolDays.length,
      classes: rows,
      summary: {
        student_count: summaryStudents,
        totals: summaryTotals,
        attendance_rate: attendanceRate(summaryTotals, summaryExpected),
      },
    };
  }
}
