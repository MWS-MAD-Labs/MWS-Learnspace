import { IepAction } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { formatIsoDate, mondayOf, parseIsoDate } from "../utils/date";
import { mondaysBetween } from "../utils/iep-calendar";
import { weekEndOf } from "../utils/iep-plan-period";
import { serializable } from "../utils/iep-transaction";
import { IepCoverageService } from "./iep-coverage-service";
import { IepService } from "./iep-service";


// The plans are prepared, not made: every student with an SE teacher has a draft plan for every school week of every semester of the
// school year of Central, from its first day, so the SE teacher only writes the goals. The plans are empty; the goals still active carry
// over into the plan of the week once the week before was done (see IepService.fillFromPrevious).
export class IepPlanAutomationService {
  // Returns how many plans were prepared. Safe to run again: a week that has a plan is left as it is. It also runs when a
  // semester is new, which then gets its plans from its first week.
  static async run(today: string): Promise<number> {
    const thisMonday = mondayOf(today);
    const mondays = await IepPlanAutomationService.schoolMondays(thisMonday);
    if (mondays.length === 0) return 0;
    const students = await prismaClient.student.findMany({
      where: { is_active: true, special_needs: true, supports: { some: {} } },
      select: { id: true, supports: { select: { member_person_id: true } } },
    });
    let created = 0;
    for (const student of students) {
      created += await IepPlanAutomationService.prepare(student.id, mondays);
      await IepPlanAutomationService.carryInto(student.id, student.supports.map((support) => support.member_person_id), thisMonday);
    }
    return created;
  }

  // The Mondays of every week of every semester of the school year of Central, the ones that are over too, without the weeks that
  // have no school day. The semesters are those of the active year and any that has not ended. With no semester known, this week
  // alone.
  static async schoolMondays(thisMonday: string): Promise<string[]> {
    const semesters = await prismaClient.semester.findMany({
      where: { OR: [{ academic_year: { is_active: true } }, { end_date: { gte: parseIsoDate(thisMonday) } }] },
      select: { start_date: true, end_date: true },
    });
    const all = new Set<string>();
    for (const semester of semesters) for (const monday of mondaysBetween(formatIsoDate(semester.start_date), formatIsoDate(semester.end_date))) all.add(monday);
    if (semesters.length === 0) all.add(thisMonday);
    const sorted = [...all].sort();
    const off = new Set(await IepCoverageService.noSchoolWeeks(sorted));
    return sorted.filter((monday) => !off.has(monday));
  }

  // The weeks of a student that have no plan get an empty draft, logged for the system. One transaction for the student.
  static async prepare(studentId: string, mondays: string[]): Promise<number> {
    return serializable(async (tx) => {
      const plans = await tx.iepPlan.findMany({ where: { student_id: studentId, period_end: { gte: parseIsoDate(mondays[0]!) } }, select: { period_start: true, period_end: true } });
      const missing = mondays.filter((monday) => {
        const start = parseIsoDate(monday).getTime();
        const end = parseIsoDate(weekEndOf(monday)).getTime();
        return !plans.some((plan) => plan.period_start.getTime() <= end && plan.period_end.getTime() >= start);
      });
      if (missing.length === 0) return 0;
      const made = await tx.iepPlan.createManyAndReturn({
        data: missing.map((monday) => ({ student_id: studentId, period_start: parseIsoDate(monday), weeks: 1, period_end: parseIsoDate(weekEndOf(monday)) })),
        select: { id: true },
      });
      await tx.iepChange.createMany({ data: made.map((plan) => ({ plan_id: plan.id, action: IepAction.PLAN_CREATED, changed_by_id: null })) });
      return made.length;
    });
  }

  // The goals still active carry into the plan of this week when nobody has touched it. The goals belong to the teacher, and
  // a goal version is written by someone, so it needs a teacher who has a user.
  private static async carryInto(studentId: string, teacherIds: string[], thisMonday: string): Promise<void> {
    const teacher = await prismaClient.user.findFirst({ where: { central_person_id: { in: teacherIds } }, select: { id: true } });
    if (!teacher) return;
    const plan = await prismaClient.iepPlan.findFirst({ where: { student_id: studentId, period_start: parseIsoDate(thisMonday) }, select: { id: true } });
    if (!plan) return;
    await serializable((tx) => IepService.fillFromPrevious(tx, plan.id, { user: teacher }));
  }
}
