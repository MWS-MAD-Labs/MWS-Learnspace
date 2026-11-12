import { IepAction } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { mondayOf, parseIsoDate } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import { IepCoverageService } from "./iep-coverage-service";
import { IepService } from "./iep-service";

// Every week has a plan: on Monday a draft is made for each student with an SE teacher, with the goals still active in the
// last plan, so the SE teacher finds it waiting and the coordinator only has to mark it ready. A student with no plan yet, or
// whose goals were all achieved, gets a draft with no goal: the SE teacher adds the goals.
export class IepPlanAutomationService {
  // Returns how many drafts were made. Safe to run again: a week that has a plan is left as it is.
  static async run(today: string): Promise<number> {
    const monday = mondayOf(today);
    if ((await IepCoverageService.noSchoolWeeks([monday])).length > 0) return 0;
    const start = parseIsoDate(monday);
    const students = await prismaClient.student.findMany({
      where: { is_active: true, special_needs: true, supports: { some: {} } },
      select: { id: true, supports: { select: { member_person_id: true }, orderBy: { member_name: "asc" } } },
    });
    let created = 0;
    for (const student of students) {
      if (await IepPlanAutomationService.draftFor(student.id, student.supports.map((support) => support.member_person_id), monday, start)) created += 1;
    }
    return created;
  }

  // One student in one transaction. The teacher the plan belongs to is the one it is made for, so it needs a user.
  private static async draftFor(studentId: string, teacherIds: string[], monday: string, start: Date): Promise<boolean> {
    const teacher = await prismaClient.user.findFirst({ where: { central_person_id: { in: teacherIds } }, select: { id: true } });
    if (!teacher) return false;
    return serializable(async (tx) => {
      // A draft the teacher deleted this week was not wanted: it is not made again.
      const deleted = await tx.iepChange.count({ where: { student_id: studentId, action: IepAction.PLAN_DELETED, created_at: { gte: start } } });
      if (deleted > 0) return false;
      const last = await tx.iepPlan.findFirst({ where: { student_id: studentId, period_start: { lt: start } }, orderBy: { period_start: "desc" }, select: { id: true } });
      return IepService.draftPlanFrom(tx, studentId, last?.id ?? null, monday, { user: teacher });
    });
  }
}
