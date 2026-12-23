import { randomUUID } from "node:crypto";
import { IepAction, IepGoalReviewStatus, IepReadiness } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { currentWeekOf } from "../service/iep-week-goal-picked";
import { parseIsoDate } from "../utils/date";
import { joinPoints } from "../utils/iep-points";

// Goals as they were written by hand before the Plan IEP became the place for them. The app has no way to do this any more: only the sample
// data and the tests of the plans of old write them, straight into the database.
export type HandGoal = {
  goal_points: string[];
  strategy_points: string[];
  short_goal_id?: string | null;
  baseline_score?: number | null;
  baseline_response?: string | null;
  // The week of the plan the goal is written for; the current one when left out.
  week_starting?: string;
};

const wordsOf = (goal: HandGoal) => ({
  goal_text: joinPoints(goal.goal_points),
  strategy_support: joinPoints(goal.strategy_points),
  short_goal_id: goal.short_goal_id ?? null,
  baseline_score: goal.baseline_score ?? null,
  baseline_response: goal.baseline_response ?? null,
});

const ownersOf = (studentId: string) => prismaClient.studentSupport.findMany({ where: { student_id: studentId }, select: { member_person_id: true, member_name: true, member_email: true } });

// A goal of a plan that is ready waits for the coordinator; one of a draft is a draft.
export async function writeHandGoals(planId: string, goals: HandGoal[], authorId: string): Promise<string[]> {
  const plan = await prismaClient.iepPlan.findUniqueOrThrow({ where: { id: planId } });
  const owners = await ownersOf(plan.student_id);
  const review_status = plan.readiness === IepReadiness.READY ? IepGoalReviewStatus.PENDING_REVIEW : IepGoalReviewStatus.DRAFT;
  const now = Date.now();
  const ids: string[] = [];
  for (const [index, goal] of goals.entries()) {
    const week = parseIsoDate(goal.week_starting ?? (await currentWeekOf(plan)));
    const id = randomUUID();
    // The number of a goal follows the time it was made, so each is made a moment after the one before it.
    await prismaClient.iepGoal.create({
      data: {
        id,
        plan_id: planId,
        introduced_week: week,
        review_status,
        created_at: new Date(now + index),
        versions: { create: { version: 1, week_starting: week, created_by_id: authorId, ...wordsOf(goal), owners: { create: owners } } },
      },
    });
    await prismaClient.iepChange.create({ data: { plan_id: planId, goal_id: id, action: IepAction.GOAL_ADDED, changed_by_id: authorId } });
    ids.push(id);
  }
  await prismaClient.iepPlan.update({ where: { id: planId }, data: { version: { increment: 1 } } });
  return ids;
}

// New words for a goal, as a version of their own that waits for the coordinator; approved words stay in force meanwhile.
export async function reviseHandGoal(goalId: string, goal: HandGoal, authorId: string): Promise<string> {
  const found = await prismaClient.iepGoal.findUniqueOrThrow({ where: { id: goalId }, include: { plan: true, versions: { orderBy: { version: "desc" }, take: 1, select: { version: true } } } });
  const week = parseIsoDate(goal.week_starting ?? (await currentWeekOf(found.plan)));
  const waits = found.plan.readiness === IepReadiness.READY || found.review_status === IepGoalReviewStatus.APPROVED;
  await prismaClient.iepGoalVersion.create({
    data: { goal_id: goalId, version: found.versions[0]!.version + 1, week_starting: week, created_by_id: authorId, ...wordsOf(goal), owners: { create: await ownersOf(found.plan.student_id) } },
  });
  await prismaClient.iepGoal.update({ where: { id: goalId }, data: { lifecycle_version: { increment: 1 }, ...(waits ? { review_status: IepGoalReviewStatus.PENDING_REVIEW } : {}) } });
  await prismaClient.iepPlan.update({ where: { id: found.plan_id }, data: { version: { increment: 1 } } });
  return found.plan_id;
}

// The plan ready with its goals approved and their latest words in force, as the approval of the Plan IEP leaves them.
export async function makePlanReady(planId: string): Promise<void> {
  const goals = await prismaClient.iepGoal.findMany({ where: { plan_id: planId }, select: { id: true, versions: { orderBy: { version: "desc" }, take: 1, select: { id: true } } } });
  await prismaClient.iepGoal.updateMany({ where: { id: { in: goals.map((goal) => goal.id) } }, data: { review_status: IepGoalReviewStatus.APPROVED } });
  await prismaClient.iepGoalVersion.updateMany({ where: { id: { in: goals.map((goal) => goal.versions[0]!.id) } }, data: { approved_at: new Date() } });
  await prismaClient.iepPlan.update({ where: { id: planId }, data: { readiness: IepReadiness.READY, version: { increment: 1 } } });
}
