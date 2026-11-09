import type { Prisma } from "../generated/prisma/client";
import { addDays, formatIsoDate, parseIsoDate } from "../utils/date";

type Tx = Prisma.TransactionClient;

// Keeps the days each student spent in each class. The student sync calls it with the class Central says a
// student is in now; a change is dated by the day the sync saw it, since Central does not say when it happened.
export class StudentPeriodService {
  // classId null means the student is in no class, or has left. today is the school's date.
  static async reconcile(tx: Tx, studentId: string, classId: string | null, today: string) {
    // One after the other: a transaction has one connection (docs/rules.md, Database).
    const open = await tx.studentClassPeriod.findFirst({ where: { student_id: studentId, to_date: null } });
    const total = await tx.studentClassPeriod.count({ where: { student_id: studentId } });

    if (open && open.class_id === classId) return;

    let remaining = total;
    if (open) {
      // The old class had the student up to yesterday. A period opened today and closed today never held a day.
      const lastDay = addDays(today, -1);
      if (open.from_date && formatIsoDate(open.from_date) > lastDay) {
        await tx.studentClassPeriod.delete({ where: { id: open.id } });
        remaining -= 1;
      } else {
        await tx.studentClassPeriod.update({ where: { id: open.id }, data: { to_date: parseIsoDate(lastDay) } });
      }
    }

    if (classId) {
      // A student with no period yet has been there since before Learnspace kept track; Central's start date,
      // when it sends one, is applied after (see applyStarts).
      const from = remaining === 0 ? null : parseIsoDate(today);
      await tx.studentClassPeriod.create({ data: { student_id: studentId, class_id: classId, from_date: from } });
    }
  }

  // Central's start date belongs to a student's first period, so it is applied to students who still have just
  // that one, open. A student missing from the map is one Central did not say anything about, and null means
  // it says there is no start date.
  static async applyStarts(db: Pick<Tx, "studentClassPeriod">, starts: Map<string, string | null>) {
    const entries = [...starts];
    if (entries.length === 0) return;
    const periods = await db.studentClassPeriod.findMany({
      where: { student_id: { in: entries.map(([studentId]) => studentId) } },
      select: { id: true, student_id: true, from_date: true, to_date: true },
    });
    const byStudent = new Map<string, typeof periods>();
    for (const period of periods) byStudent.set(period.student_id, [...(byStudent.get(period.student_id) ?? []), period]);

    for (const [studentId, start] of entries) {
      const own = byStudent.get(studentId) ?? [];
      const only = own.length === 1 && own[0]!.to_date === null ? own[0]! : null;
      if (!only) continue;
      const wanted = start === null ? null : parseIsoDate(start);
      const same = wanted === null ? only.from_date === null : only.from_date?.getTime() === wanted.getTime();
      if (!same) await db.studentClassPeriod.update({ where: { id: only.id }, data: { from_date: wanted } });
    }
  }
}
