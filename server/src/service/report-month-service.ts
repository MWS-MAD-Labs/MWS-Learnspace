import { ClassReportKind } from "../constants/class-report";
import { prismaClient } from "../lib/prisma";
import { formatIsoDate } from "../utils/date";

export type PeriodMonth = { kind: typeof ClassReportKind.MID_SEMESTER | typeof ClassReportKind.SEMESTER; semester: { id: string; name: string } };
type SemesterRow = { id: string; name: string; academic_year_id: string; half_end_date: Date | null; end_date: Date };

// Each month has one report: the Mid Semester report in the month the first half of a semester ends, the Semester report in the month it ends, and a
// monthly report in every other month.
export class ReportMonthService {
  static periodIn(semesters: readonly SemesterRow[], month: string): PeriodMonth | null {
    for (const semester of semesters) {
      if (semester.half_end_date && formatIsoDate(semester.half_end_date).slice(0, 7) === month) return { kind: ClassReportKind.MID_SEMESTER, semester: { id: semester.id, name: semester.name } };
      if (formatIsoDate(semester.end_date).slice(0, 7) === month) return { kind: ClassReportKind.SEMESTER, semester: { id: semester.id, name: semester.name } };
    }
    return null;
  }

  // The report that takes the place of the monthly one in this month, per school year.
  static async periodsOf(academicYearIds: readonly string[], month: string): Promise<Map<string, PeriodMonth>> {
    const semesters = await prismaClient.semester.findMany({ where: { academic_year_id: { in: [...academicYearIds] } }, select: { id: true, name: true, academic_year_id: true, half_end_date: true, end_date: true } });
    const periods = new Map<string, PeriodMonth>();
    for (const yearId of academicYearIds) {
      const period = ReportMonthService.periodIn(semesters.filter((row) => row.academic_year_id === yearId), month);
      if (period) periods.set(yearId, period);
    }
    return periods;
  }

  static async periodOfClass(classId: string, month: string): Promise<PeriodMonth | null> {
    const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { academic_year_id: true } });
    return (await ReportMonthService.periodsOf([klass.academic_year_id], month)).get(klass.academic_year_id) ?? null;
  }
}
