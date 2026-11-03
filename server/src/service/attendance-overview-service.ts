import { prismaClient } from "../lib/prisma";
import { NOT_RECORDED, type AttendanceTotals } from "../model/attendance-recap-model";
import type { AttendanceOverviewResponse } from "../model/attendance-overview-model";
import { parseIsoDate, schoolDaysBetween } from "../utils/date";
import type { AttendanceRecapQuery } from "../validation/attendance-validation";
import { activeYearCovering } from "./attendance-year";
import { HolidayService } from "./holiday-service";
import { attendanceRate, emptyTotals } from "./attendance-totals";

// A period across every class of the active year, for people allowed to see all attendance.
// Permission is checked by the route; there is no per-class access to resolve here.
export class AttendanceOverviewService {
  static async overview(query: AttendanceRecapQuery): Promise<AttendanceOverviewResponse> {
    await activeYearCovering(query.from, query.to);
    const schoolDays = schoolDaysBetween(query.from, query.to, await HolidayService.rangesBetween(query.from, query.to)).length;

    const classes = await prismaClient.class.findMany({
      where: { is_active: true, academic_year: { is_active: true } },
      select: { id: true, name: true, grade: { select: { name: true } } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    const classIds = classes.map((klass) => klass.id);
    const [studentCounts, records] = await Promise.all([
      prismaClient.student.groupBy({ by: ["class_id"], where: { class_id: { in: classIds }, is_active: true }, _count: { _all: true } }),
      prismaClient.attendanceRecord.findMany({
        where: {
          class_id: { in: classIds },
          date: { gte: parseIsoDate(query.from), lte: parseIsoDate(query.to) },
          student: { is_active: true },
        },
        select: { class_id: true, status: true, student: { select: { class_id: true } } },
      }),
    ]);
    const studentsOf = new Map(studentCounts.map((row) => [row.class_id, row._count._all]));
    // Same as the class page: a student who moved to another class is not counted in the old one.
    const current = records.filter((record) => record.class_id === record.student.class_id);

    const summaryTotals = emptyTotals();
    let summaryStudents = 0;
    const rows = classes.map((klass) => {
      const studentCount = studentsOf.get(klass.id) ?? 0;
      const totals: AttendanceTotals = emptyTotals();
      for (const record of current) if (record.class_id === klass.id) totals[record.status] += 1;
      const recorded = Object.values(totals).reduce((sum, count) => sum + count, 0);
      const expected = studentCount * schoolDays;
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
      school_days: schoolDays,
      classes: rows,
      summary: {
        student_count: summaryStudents,
        totals: summaryTotals,
        attendance_rate: attendanceRate(summaryTotals, summaryExpected),
      },
    };
  }
}
