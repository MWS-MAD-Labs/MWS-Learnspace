import { IepEvidenceStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { parseIsoDate } from "../utils/date";
import { IepAccessService } from "./iep-access-service";
import { weekUnitsOf } from "./iep-week-goal-picked";

export type Target = { student_id: string; full_name: string; nick_name: string; plan_id: string; locked: boolean; last: boolean };

// The students the person writes for this week: their own, with a plan that holds the week.
export async function targetsOf(week: string, principal: AuthPrincipal): Promise<Target[]> {
  const students = await prismaClient.student.findMany({
    where: { AND: [await IepAccessService.reach(principal), { supports: { some: { member_person_id: principal.claims.sub } } }] },
    select: { id: true, full_name: true, nick_name: true },
    orderBy: [{ full_name: "asc" }, { id: "asc" }],
  });
  const plans = await prismaClient.iepPlan.findMany({
    where: { student_id: { in: students.map((s) => s.id) }, closed_at: null, period_start: { lte: parseIsoDate(week) }, period_end: { gte: parseIsoDate(week) } },
    select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true },
  });
  const evidence = await prismaClient.iepWeeklyEvidence.findMany({ where: { plan_id: { in: plans.map((p) => p.id) }, week_starting: parseIsoDate(week) }, select: { plan_id: true, status: true } });
  return Promise.all(plans.map(async (plan) => {
    const student = students.find((s) => s.id === plan.student_id)!;
    return {
      student_id: student.id,
      full_name: student.full_name,
      nick_name: student.nick_name?.trim() || student.full_name.split(" ")[0]!,
      plan_id: plan.id,
      locked: evidence.some((row) => row.plan_id === plan.id && row.status === IepEvidenceStatus.SUBMITTED),
      last: (await weekUnitsOf(plan)).find((unit) => unit.start === week)?.last ?? false,
    };
  }));
}
