import { TeacherRole, type AttendanceStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { NOT_RECORDED, type AttendanceTotals } from "../model/attendance-recap-model";
import type { AttendanceOverviewResponse } from "../model/attendance-overview-model";
import { schoolDaysBetween } from "../utils/date";
import type { AttendanceOverviewQuery } from "../validation/attendance-validation";
import { yearCovering } from "./attendance-year";
import type { AuthPrincipal } from "../model/auth-model";
import { ClassRosterService } from "./class-roster-service";
import { HolidayService } from "./holiday-service";
import { attendanceRate, emptyTotals } from "./attendance-totals";
import { UnitScopeService } from "./unit-scope-service";
import { Permission } from "../permissions";

// A period across classes of the active year. With attendance.read it is every class of the unit scope of the user.
// Without it, a teacher gets their own classes: all students of a class they teach, only supported students otherwise.
export class AttendanceOverviewService {
  static async overview(query: AttendanceOverviewQuery, principal: AuthPrincipal): Promise<AttendanceOverviewResponse> {
    const year = await yearCovering(query.from, query.to);
    const schoolDays = schoolDaysBetween(query.from, query.to, await HolidayService.rangesBetween(query.from, query.to));
    const schoolDaySet = new Set(schoolDays);

    const personId = principal.claims.sub;
    const ownOnly = !principal.user.permissions.includes(Permission.ATTENDANCE_READ);
    const classes = await prismaClient.class.findMany({
      where: {
        academic_year_id: year.id,
        // The unit scope of the user first; the unit and grade asked for can only narrow it further.
        AND: [
          ownOnly
            ? { OR: [{ teaching_assignments: { some: { member_person_id: personId } } }, { students: { some: { is_active: true, supports: { some: { member_person_id: personId } } } } }] }
            : UnitScopeService.classWhere(await UnitScopeService.of(principal)),
          ...(query.unit_id ? [{ grade: { unit_id: query.unit_id } }] : []),
          ...(query.grade_id ? [{ grade_id: query.grade_id }] : []),
        ],
      },
      select: { id: true, name: true, grade: { select: { name: true } } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    const classIds = classes.map((klass) => klass.id);
    // A student counts in a class for the days they were in it, so one who moved is in both, each for its days.
    const roster = await ClassRosterService.daysInClasses(prismaClient, classIds, schoolDays, query.from, query.to);
    if (ownOnly) await AttendanceOverviewService.keepSupported(roster, classIds, personId);
    const recordsOf = new Map<string, AttendanceStatus[]>(classIds.map((id) => [id, []]));
    const dailyTotals = new Map(schoolDays.map((day) => [day, emptyTotals()]));
    const dailyExpected = new Map(schoolDays.map((day) => [day, 0]));
    for (const record of roster.records) {
      const date = record.date.toISOString().slice(0, 10);
      if (!schoolDaySet.has(date)) continue;
      recordsOf.get(record.class_id)?.push(record.status);
      dailyTotals.get(date)![record.status] += 1;
    }

    const summaryTotals = emptyTotals();
    let summaryStudents = 0;
    const rows = classes.map((klass) => {
      const students = roster.days.get(klass.id)!;
      let expected = 0;
      for (const inClass of students.values()) {
        for (const day of inClass) {
          if (!schoolDaySet.has(day)) continue;
          expected += 1;
          dailyExpected.set(day, dailyExpected.get(day)! + 1);
        }
      }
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
    const [homeroom, supports] = year.is_active ? await Promise.all([
      prismaClient.teachingAssignment.findMany({
        where: { class_id: { in: classIds }, role: { in: [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM] } },
        distinct: ["member_person_id"],
        select: { member_person_id: true },
      }),
      prismaClient.studentSupport.findMany({
        where: { student: { class_id: { in: classIds } } },
        distinct: ["member_person_id"],
        select: { member_person_id: true },
      }),
    ]) : [null, null];
    const uniqueStudents = new Set([...roster.days.values()].flatMap((students) => [...students.keys()]));
    const daily = schoolDays.map((date) => {
      const totals = dailyTotals.get(date)!;
      const expected = dailyExpected.get(date)!;
      const recorded = Object.values(totals).reduce((sum, count) => sum + count, 0);
      totals[NOT_RECORDED] = expected - recorded;
      return { date, totals, attendance_rate: attendanceRate(totals, expected) };
    });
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
      scope: {
        classes: classes.length,
        students: uniqueStudents.size,
        homeroom_teachers: homeroom?.length ?? null,
        se_teachers: supports?.length ?? null,
      },
      daily,
    };
  }

  // In a class the teacher does not teach, only the students they support stay.
  private static async keepSupported(roster: Awaited<ReturnType<typeof ClassRosterService.daysInClasses>>, classIds: string[], personId: string) {
    const [taught, supported] = await Promise.all([
      prismaClient.teachingAssignment.findMany({ where: { class_id: { in: classIds }, member_person_id: personId }, select: { class_id: true } }),
      prismaClient.student.findMany({ where: { class_id: { in: classIds }, supports: { some: { member_person_id: personId } } }, select: { id: true } }),
    ]);
    const taughtIds = new Set(taught.map((row) => row.class_id));
    const supportedIds = new Set(supported.map((student) => student.id));
    for (const classId of classIds) {
      if (taughtIds.has(classId)) continue;
      for (const studentId of [...roster.days.get(classId)!.keys()]) if (!supportedIds.has(studentId)) roster.days.get(classId)!.delete(studentId);
    }
    roster.records = roster.records.filter((record) => taughtIds.has(record.class_id) || supportedIds.has(record.student_id));
  }
}
