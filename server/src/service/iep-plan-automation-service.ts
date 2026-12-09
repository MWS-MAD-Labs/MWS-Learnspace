import { IepAction } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { formatIsoDate, mondayOf, parseIsoDate } from "../utils/date";
import { weekEndOf, type PlanUnit } from "../utils/iep-plan-period";
import { serializable } from "../utils/iep-transaction";
import { IepCoverageService } from "./iep-coverage-service";
import { IepService } from "./iep-service";
import { IepWeekService } from "./iep-week-service";

// A stretch of days a plan is made for, with the weeks it holds (one when it is left out).
export type PlanPeriod = PlanUnit & { weeks?: number };

// The plans are prepared, not made: every student with an SE teacher has a draft plan for every month of the semesters of the school
// year of Central (the weeks of the month, from its first day, see IepWeekService), so the SE teacher only writes the goals. The plans are
// empty; the goals still active carry over into the plan of the month once the month before was done (see IepService.fillFromPrevious).
export class IepPlanAutomationService {
  // Returns how many plans were prepared. Safe to run again: a week that has a plan is left as it is. It makes the weeks of the
  // semesters first, so a semester that is new gets its plans from its first week.
  static async run(today: string): Promise<number> {
    await IepWeekService.ensure(prismaClient, today);
    const periods = await IepPlanAutomationService.schoolPeriods(today);
    if (periods.length === 0) return 0;
    const students = await prismaClient.student.findMany({
      where: { is_active: true, special_needs: true, supports: { some: {} } },
      select: { id: true, supports: { select: { member_person_id: true } } },
    });
    let created = 0;
    for (const student of students) {
      created += await IepPlanAutomationService.prepare(student.id, periods);
      await IepPlanAutomationService.carryInto(student.id, student.supports.map((support) => support.member_person_id), today);
    }
    return created;
  }

  // The months of the semesters of the school year of Central, the ones that are over too: each from the first day of its first week to the
  // last day of its last, with how many weeks it holds, without a month that has no school day at all. With no week known, this week alone.
  static async schoolPeriods(today: string): Promise<PlanPeriod[]> {
    const semesters = await IepWeekService.semesters(prismaClient, today);
    const rows = await prismaClient.iepWeek.findMany({ where: { semester_id: { in: semesters.map((semester) => semester.id) } }, orderBy: { start_date: "asc" }, select: { month: true, start_date: true, end_date: true } });
    // Semesters should not overlap; if two do, a day is in the first week that holds it.
    const weeks: (PlanUnit & { month: string })[] = [];
    for (const row of rows) {
      const week = { month: row.month, start: formatIsoDate(row.start_date), end: formatIsoDate(row.end_date) };
      if (!weeks.some((other) => other.start <= week.end && week.start <= other.end)) weeks.push(week);
    }
    if (weeks.length === 0) return [{ start: mondayOf(today), end: weekEndOf(mondayOf(today)), weeks: 1 }];
    const off = new Set(await IepCoverageService.noSchoolWeeks(weeks));
    const months = new Map<string, PlanPeriod & { school: boolean }>();
    for (const week of weeks) {
      const held = !off.has(week.start);
      const month = months.get(week.month);
      months.set(week.month, month ? { start: month.start, end: week.end, weeks: (month.weeks ?? 1) + 1, school: month.school || held } : { start: week.start, end: week.end, weeks: 1, school: held });
    }
    return [...months.values()].filter((month) => month.school).map(({ start, end, weeks: count }) => ({ start, end, weeks: count }));
  }

  // The weeks of a student that have no plan get an empty draft, logged for the system. One transaction for the student.
  static async prepare(studentId: string, periods: PlanPeriod[]): Promise<number> {
    return serializable(async (tx) => {
      const plans = await tx.iepPlan.findMany({ where: { student_id: studentId, period_end: { gte: parseIsoDate(periods[0]!.start) } }, select: { period_start: true, period_end: true } });
      const missing = periods.filter((period) => {
        const start = parseIsoDate(period.start).getTime();
        const end = parseIsoDate(period.end).getTime();
        return !plans.some((plan) => plan.period_start.getTime() <= end && plan.period_end.getTime() >= start);
      });
      if (missing.length === 0) return 0;
      // The academic year whose semester holds the first day of the plan; none when it falls outside every semester.
      const semesters = await tx.semester.findMany({ select: { academic_year_id: true, start_date: true, end_date: true } });
      const yearOf = (start: string) => semesters.find((row) => row.start_date <= parseIsoDate(start) && parseIsoDate(start) <= row.end_date)?.academic_year_id ?? null;
      const made = await tx.iepPlan.createManyAndReturn({
        data: missing.map((period) => ({ student_id: studentId, period_start: parseIsoDate(period.start), weeks: period.weeks ?? 1, period_end: parseIsoDate(period.end), academic_year_id: yearOf(period.start) })),
        select: { id: true },
      });
      await tx.iepChange.createMany({ data: made.map((plan) => ({ plan_id: plan.id, action: IepAction.PLAN_CREATED, changed_by_id: null })) });
      return made.length;
    });
  }

  // The goals still active carry into the plan of this week when nobody has touched it. The goals belong to the teacher, and
  // a goal version is written by someone, so it needs a teacher who has a user.
  private static async carryInto(studentId: string, teacherIds: string[], today: string): Promise<void> {
    const teacher = await prismaClient.user.findFirst({ where: { central_person_id: { in: teacherIds } }, select: { id: true } });
    if (!teacher) return;
    const plan = await prismaClient.iepPlan.findFirst({ where: { student_id: studentId, period_start: { lte: parseIsoDate(today) }, period_end: { gte: parseIsoDate(today) } }, select: { id: true } });
    if (!plan) return;
    await serializable((tx) => IepService.fillFromPrevious(tx, plan.id, { user: teacher }));
  }
}
