import type { Prisma } from "../generated/prisma/client";
import { addDays, formatIsoDate, parseIsoDate } from "../utils/date";

type Tx = Prisma.TransactionClient;

// Keeps the days each student spent in each class. The student sync calls it with the class Central says a
// student is in now; a change is dated by the day the sync saw it, since Central does not say when it happened.
export class StudentPeriodService {
  // classId null means the student is in no class, or has left. today is the school's date.
  // start is when Central says the enrollment began; it dates a student's first period only. undefined means unknown.
  static async reconcile(tx: Tx, studentId: string, classId: string | null, today: string, start?: string | null) {
    const [open, total] = await Promise.all([
      tx.studentClassPeriod.findFirst({ where: { student_id: studentId, to_date: null } }),
      tx.studentClassPeriod.count({ where: { student_id: studentId } }),
    ]);

    if (open && open.class_id === classId) {
      // The only period is the first one, so Central's start date still belongs to it.
      const wanted = start === undefined ? undefined : start === null ? null : parseIsoDate(start);
      const same = wanted === undefined || (wanted === null ? open.from_date === null : open.from_date?.getTime() === wanted.getTime());
      if (total === 1 && !same) await tx.studentClassPeriod.update({ where: { id: open.id }, data: { from_date: wanted } });
      return;
    }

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
      // A student with no period yet starts when Central says, or since before Learnspace kept track.
      const from = remaining === 0 ? (start ? parseIsoDate(start) : null) : parseIsoDate(today);
      await tx.studentClassPeriod.create({ data: { student_id: studentId, class_id: classId, from_date: from } });
    }
  }
}
