import { IepAction } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { formatIsoDate, mondayOf, parseIsoDate } from "../utils/date";
import { weekEndOf, type PlanUnit } from "../utils/iep-plan-period";
import { serializable } from "../utils/iep-transaction";
import { IepCoverageService } from "./iep-coverage-service";
import { IepService } from "./iep-service";
import { IepWeekService } from "./iep-week-service";

// The plans are prepared, not made: every student with an SE teacher has a draft plan for every school week of the semesters of the
// school year of Central, from the first day (see IepWeekService), so the SE teacher only writes the goals. The plans are empty; the
// goals still active carry over into the plan of the week once the week before was done (see IepService.fillFromPrevious).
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

  // The weeks of the semesters of the school year of Central, the ones that are over too, without those that have no school day.
  // With no week known, this week alone.
  static async schoolPeriods(today: string): Promise<PlanUnit[]> {
    const semesters = await IepWeekService.semesters(prismaClient, today);
    const rows = await prismaClient.iepWeek.findMany({ where: { semester_id: { in: semesters.map((semester) => semester.id) } }, orderBy: { start_date: "asc" }, select: { start_date: true, end_date: true } });
    // Semesters should not overlap; if two do, a day is in the first week that holds it.
    const periods: PlanUnit[] = [];
    for (const row of rows) {
      const period = { start: formatIsoDate(row.start_date), end: formatIsoDate(row.end_date) };
      if (!periods.some((other) => other.start <= period.end && period.start <= other.end)) periods.push(period);
    }
    if (periods.length === 0) periods.push({ start: mondayOf(today), end: weekEndOf(mondayOf(today)) });
    const off = new Set(await IepCoverageService.noSchoolWeeks(periods));
    return periods.filter((period) => !off.has(period.start));
  }

  // The weeks of a student that have no plan get an empty draft, logged for the system. One transaction for the student.
  static async prepare(studentId: string, periods: PlanUnit[]): Promise<number> {
    return serializable(async (tx) => {
      const plans = await tx.iepPlan.findMany({ where: { student_id: studentId, period_end: { gte: parseIsoDate(periods[0]!.start) } }, select: { period_start: true, period_end: true } });
      const missing = periods.filter((period) => {
        const start = parseIsoDate(period.start).getTime();
        const end = parseIsoDate(period.end).getTime();
        return !plans.some((plan) => plan.period_start.getTime() <= end && plan.period_end.getTime() >= start);
      });
      if (missing.length === 0) return 0;
      const made = await tx.iepPlan.createManyAndReturn({
        data: missing.map((period) => ({ student_id: studentId, period_start: parseIsoDate(period.start), weeks: 1, period_end: parseIsoDate(period.end) })),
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
