import { IepAction } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { formatIsoDate, mondayOf, parseIsoDate } from "../utils/date";
import { weekEndOf, type PlanUnit } from "../utils/iep-plan-period";
import { serializable } from "../utils/iep-transaction";
import { IepProgramGoalService } from "./iep-program-goal-service";
import { IepService } from "./iep-service";
import { IepWeekService } from "./iep-week-service";

// A stretch of days a plan is made for, with the weeks it holds (one when it is left out).
export type PlanPeriod = PlanUnit & { weeks?: number };

// The plans are prepared, not made: every student with an SE teacher has one draft plan for the school year of Central, so the SE teacher
// only writes the goals. The plan is empty; a plan from before the yearly plan keeps working (see IepService.fillFromPrevious).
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
      await IepProgramGoalService.fill(student.id, today);
    }
    return created;
  }

  // The school year of Central as one period for each academic year: from the first day of the first week of its first semester to the last
  // day of its last week, with how many weeks it holds. A week with no school still counts; the plan skips it when it is asked for. With no
  // week known, this week alone.
  static async schoolPeriods(today: string): Promise<PlanPeriod[]> {
    const semesters = await prismaClient.semester.findMany({
      where: { OR: [{ academic_year: { is_active: true } }, { end_date: { gte: parseIsoDate(today) } }] },
      select: { id: true, academic_year_id: true },
    });
    const rows = await prismaClient.iepWeek.findMany({ where: { semester_id: { in: semesters.map((semester) => semester.id) } }, orderBy: { start_date: "asc" }, select: { semester_id: true, start_date: true, end_date: true } });
    if (rows.length === 0) return [{ start: mondayOf(today), end: weekEndOf(mondayOf(today)), weeks: 1 }];
    const yearOf = new Map(semesters.map((semester) => [semester.id, semester.academic_year_id]));
    const years = new Map<string, PlanPeriod>();
    for (const row of rows) {
      const year = yearOf.get(row.semester_id)!;
      const held = years.get(year);
      const start = formatIsoDate(row.start_date);
      const end = formatIsoDate(row.end_date);
      years.set(year, held ? { start: held.start < start ? held.start : start, end: held.end > end ? held.end : end, weeks: (held.weeks ?? 1) + 1 } : { start, end, weeks: 1 });
    }
    // Years should not overlap; if two do, a day is in the first year that holds it.
    const chosen: PlanPeriod[] = [];
    for (const period of [...years.values()].sort((a, b) => a.start.localeCompare(b.start))) {
      if (!chosen.some((other) => other.start <= period.end && period.start <= other.end)) chosen.push(period);
    }
    return chosen;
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
