import { IepCoverageStatus, IepErrorMessage } from "../constants/iep";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { ResponseError } from "../error/response-error";
import { IepEvidenceStatus, IepGoalStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepProgressResponse } from "../model/iep-model";
import { formatIsoDate, todayIn } from "../utils/date";
import { splitPoints } from "../utils/iep-points";
import { IepAccessService } from "./iep-access-service";
import { IepCoverageService } from "./iep-coverage-service";
import { reviewStatusesOf } from "./iep-report-review-service";
import { goalNumberOf, goalNumbersOf } from "./iep-goal-number";

// Weeks a student owes or has written; the others are not asked for.
const COUNTED = [IepCoverageStatus.SUBMITTED, IepCoverageStatus.DRAFT, IepCoverageStatus.MISSING];

// What the overview of a plan shows: how each goal scored week by week, and a few counts.
export class IepProgressService {
  static async get(planId: string, principal: AuthPrincipal): Promise<IepProgressResponse> {
    const plan = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true } });
    if (!plan) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
    await IepAccessService.assertCanRead(plan.student_id, principal);
    const [goals, entries, awaiting] = await Promise.all([
      prismaClient.iepGoal.findMany({
        where: { plan_id: planId },
        orderBy: { created_at: "asc" },
        select: { id: true, origin_goal_id: true, status: true, versions: { orderBy: { version: "desc" }, take: 1, select: { goal_text: true } } },
      }),
      prismaClient.iepEvidenceEntry.findMany({
        where: { goal: { plan_id: planId }, evidence: { status: IepEvidenceStatus.SUBMITTED } },
        select: { goal_id: true, score: true, evidence: { select: { week_starting: true } } },
      }),
      prismaClient.iepReport.count({ where: { student_id: plan.student_id, status: { in: reviewStatusesOf(principal) } } }),
    ]);

    const numbers = await goalNumbersOf(prismaClient, plan.student_id);
    const byGoal = new Map<string, { week_starting: string; score: number }[]>();
    for (const entry of entries) {
      const points = byGoal.get(entry.goal_id) ?? [];
      points.push({ week_starting: formatIsoDate(entry.evidence.week_starting), score: entry.score });
      byGoal.set(entry.goal_id, points);
    }

    // The weeks of the plan up to this week: how many were written and how many are asked for.
    const today = todayIn(SCHOOL_TIME_ZONE);
    const counted = (await IepCoverageService.forPlan(plan)).weeks.filter((week) => week.week_starting <= today && COUNTED.includes(week.status));

    return {
      goals: goals.map((goal) => ({
        goal_id: goal.id,
        number: goalNumberOf(numbers, goal),
        goal_text: splitPoints(goal.versions[0]?.goal_text ?? "")[0] ?? "",
        status: goal.status,
        points: (byGoal.get(goal.id) ?? []).sort((a, b) => a.week_starting.localeCompare(b.week_starting)),
      })),
      summary: {
        active_goals: goals.filter((goal) => goal.status === IepGoalStatus.ACTIVE).length,
        achieved_goals: goals.filter((goal) => goal.status === IepGoalStatus.ACHIEVED).length,
        weeks_submitted: counted.filter((week) => week.status === IepCoverageStatus.SUBMITTED).length,
        weeks_expected: counted.length,
        reports_awaiting_review: awaiting,
      },
    };
  }
}
