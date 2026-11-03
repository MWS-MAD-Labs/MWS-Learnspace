import type { AttendanceStatus, Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { parseIsoDate } from "../utils/date";

type Db = Pick<typeof prismaClient, "student" | "studentClassPeriod" | "attendanceRecord">;

// A null bound is open: since before Learnspace kept track, or still there.
const startsBy = (date: Date): Prisma.StudentClassPeriodWhereInput => ({ OR: [{ from_date: null }, { from_date: { lte: date } }] });
const endsAfter = (date: Date): Prisma.StudentClassPeriodWhereInput => ({ OR: [{ to_date: null }, { to_date: { gte: date } }] });

// Who was in a class on a day. Central only knows the class a student is in now, so Learnspace keeps the days
// itself (see StudentPeriodService), and a student who has a record in the class that day is always counted.
export class ClassRosterService {
  // For the students of one class on one day.
  static whereOn(classId: string, isoDate: string): Prisma.StudentWhereInput {
    const date = parseIsoDate(isoDate);
    return {
      OR: [
        { class_periods: { some: { class_id: classId, AND: [startsBy(date), endsAfter(date)] } } },
        { attendance: { some: { class_id: classId, date } } },
      ],
    };
  }

  static studentsOn(db: Pick<Db, "student">, classId: string, isoDate: string, visibleIds?: Prisma.StringFilter) {
    return db.student.findMany({ where: { id: visibleIds, ...this.whereOn(classId, isoDate) }, orderBy: { full_name: "asc" } });
  }

  // For each class: for each student, the days of the range they were in the class, including every day they
  // have a record. The recap and the overview expect a record only on those days. The records come along.
  static async daysInClasses(
    db: Pick<Db, "studentClassPeriod" | "attendanceRecord">,
    classIds: string[],
    schoolDays: string[],
    from: string,
    to: string,
  ): Promise<{ days: Map<string, Map<string, Set<string>>>; records: { student_id: string; class_id: string; date: Date; status: AttendanceStatus }[] }> {
    const start = parseIsoDate(from);
    const end = parseIsoDate(to);
    const [periods, records] = await Promise.all([
      db.studentClassPeriod.findMany({
        where: { class_id: { in: classIds }, AND: [startsBy(end), endsAfter(start)] },
        select: { student_id: true, class_id: true, from_date: true, to_date: true },
      }),
      db.attendanceRecord.findMany({
        where: { class_id: { in: classIds }, date: { gte: start, lte: end } },
        select: { student_id: true, class_id: true, date: true, status: true },
      }),
    ]);

    const days = new Map<string, Map<string, Set<string>>>(classIds.map((id) => [id, new Map()]));
    const enter = (classId: string, studentId: string) => {
      const students = days.get(classId)!;
      const set = students.get(studentId) ?? new Set<string>();
      students.set(studentId, set);
      return set;
    };
    const mark = (classId: string, studentId: string, day: string) => enter(classId, studentId).add(day);
    for (const period of periods) {
      // A student is in the class for the range even when it holds no school day, such as a week of holiday.
      enter(period.class_id, period.student_id);
      const first = period.from_date?.toISOString().slice(0, 10) ?? "";
      const last = period.to_date?.toISOString().slice(0, 10) ?? "9999-12-31";
      for (const day of schoolDays) if (day >= first && day <= last) mark(period.class_id, period.student_id, day);
    }
    for (const record of records) mark(record.class_id, record.student_id, record.date.toISOString().slice(0, 10));
    return { days, records };
  }
}
