import { IepErrorMessage } from "../constants/iep";
import { IepYearlyErrorMessage } from "../constants/iep-yearly";
import { ResponseError } from "../error/response-error";
import { IepAction, IepEvidenceStatus, IepGoalStatus, IepWeekGoalSource, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepWeekGoalItem, IepWeekGoalsResponse } from "../model/iep-week-goal-model";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { splitPoints } from "../utils/iep-points";
import { serializable } from "../utils/iep-transaction";
import type { IepWeekGoalsRequest } from "../validation/iep-yearly-validation";
import { IepAccessService } from "./iep-access-service";
import { assertPlanWeek, assertSchoolWeek, assertWeekStarted } from "./iep-evidence-service";
import { IN_FORCE_ORDER } from "../utils/iep-goal-version";
import { IepProgramService } from "./iep-program-service";
import { sameSemester, shortGoalIdsOn, shortGoalLinksOf } from "./iep-short-goal";
import { goalNumberOf, goalNumbersOf } from "./iep-goal-number";

type Db = Prisma.TransactionClient | typeof prismaClient;

// What a plan gives to know its weeks.
const planSelect = { id: true, student_id: true, closed_at: true, period_start: true, period_end: true, weeks: true } as const;

// A goal that follows a short term goal is offered in the semester whose Plan IEP holds it; one written without any is offered always.
const isOffered = (goal: { versions: { short_goal_id: string | null }[] }, offered: ReadonlySet<string> | null) => offered === null || goal.versions[0]!.short_goal_id === null || offered.has(goal.versions[0]!.short_goal_id);

// The goals the week before holds that are still active come to this week; when that week has not been sent, whether they are still active is not known yet.
// A new semester starts from its own Plan IEP (`offered`): only the goals it holds too come over, and it does not wait for the week before when none does.
export async function carriedOf(db: Db, planId: string, week: string, offered: ReadonlySet<string> | null): Promise<{ ids: string[]; previous_week_to_send: string | null }> {
  const previous = await db.iepWeekGoal.findFirst({ where: { plan_id: planId, week_starting: { lt: parseIsoDate(week) } }, orderBy: { week_starting: "desc" }, select: { week_starting: true } });
  if (!previous) return { ids: [], previous_week_to_send: null };
  const rows = await db.iepWeekGoal.findMany({
    where: { plan_id: planId, week_starting: previous.week_starting, goal: { status: IepGoalStatus.ACTIVE } },
    select: { goal_id: true, goal: { select: { versions: { orderBy: IN_FORCE_ORDER, take: 1, select: { short_goal_id: true } } } } },
  });
  const together = await sameSemester(db, previous.week_starting, parseIsoDate(week));
  const coming = together ? rows : rows.filter((row) => isOffered(row.goal, offered));
  if (!together && coming.length === 0) return { ids: [], previous_week_to_send: null };
  const sent = await db.iepWeeklyEvidence.findUnique({ where: { plan_id_week_starting: { plan_id: planId, week_starting: previous.week_starting } }, select: { status: true } });
  if (sent?.status !== IepEvidenceStatus.SUBMITTED) return { ids: [], previous_week_to_send: formatIsoDate(previous.week_starting) };
  return { ids: coming.map((row) => row.goal_id), previous_week_to_send: null };
}

// The goals of one student that a teacher picks from for each week of the plan: those picked or carried over come back, week after week, until they are achieved or the semester ends.
export class IepWeekGoalService {
  static async get(planId: string, week: string, principal: AuthPrincipal): Promise<IepWeekGoalsResponse> {
    const plan = await IepWeekGoalService.plan(planId);
    await IepAccessService.assertCanRead(plan.student_id, principal);
    await assertPlanWeek(plan, week);
    return IepWeekGoalService.build(plan, week, principal);
  }

  // New picks are added to the week with the goals carried over; a goal in a week is not taken out of it.
  static async pick(planId: string, week: string, request: IepWeekGoalsRequest, principal: AuthPrincipal): Promise<IepWeekGoalsResponse> {
    const plan = await IepWeekGoalService.plan(planId);
    await IepAccessService.assertCanWrite(plan.student_id, principal);
    if (plan.closed_at !== null) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
    await assertPlanWeek(plan, week);
    assertWeekStarted(week);
    await assertSchoolWeek(plan, week);
    await IepProgramService.assertApprovedFor(plan.student_id, week);
    await serializable(async (tx) => {
      const evidence = await tx.iepWeeklyEvidence.findUnique({ where: { plan_id_week_starting: { plan_id: planId, week_starting: parseIsoDate(week) } }, select: { status: true } });
      if (evidence?.status === IepEvidenceStatus.SUBMITTED) throw new ResponseError(409, IepErrorMessage.EVIDENCE_LOCKED);
      const offered = await shortGoalIdsOn(tx, plan.student_id, week);
      const carried = await carriedOf(tx, planId, week, offered);
      if (carried.previous_week_to_send) throw new ResponseError(409, IepYearlyErrorMessage.PREVIOUS_WEEK_NOT_SUBMITTED);
      const goals = await tx.iepGoal.findMany({ where: { id: { in: request.goal_ids }, plan_id: planId }, select: { id: true, status: true, versions: { orderBy: IN_FORCE_ORDER, take: 1, select: { approved_at: true, short_goal_id: true } } } });
      if (goals.length !== request.goal_ids.length) throw new ResponseError(404, IepErrorMessage.GOAL_NOT_FOUND);
      if (goals.some((goal) => goal.versions[0]!.approved_at === null)) throw new ResponseError(409, IepYearlyErrorMessage.GOAL_NOT_APPROVED);
      if (goals.some((goal) => goal.status !== IepGoalStatus.ACTIVE)) throw new ResponseError(409, IepErrorMessage.GOAL_NOT_ACTIVE);
      if (goals.some((goal) => !isOffered(goal, offered))) throw new ResponseError(409, IepYearlyErrorMessage.GOAL_NOT_IN_PLAN_IEP);
      const date = parseIsoDate(week);
      await tx.iepWeekGoal.createMany({ data: carried.ids.map((goalId) => ({ plan_id: planId, week_starting: date, goal_id: goalId, source: IepWeekGoalSource.CARRIED })), skipDuplicates: true });
      const before = await tx.iepWeekGoal.count({ where: { plan_id: planId, week_starting: date } });
      await tx.iepWeekGoal.createMany({ data: request.goal_ids.map((goalId) => ({ plan_id: planId, week_starting: date, goal_id: goalId, source: IepWeekGoalSource.PICKED, picked_by_id: principal.user.id })), skipDuplicates: true });
      const added = (await tx.iepWeekGoal.count({ where: { plan_id: planId, week_starting: date } })) - before;
      if (added > 0) await tx.iepChange.create({ data: { plan_id: planId, action: IepAction.WEEK_GOALS_PICKED, reason: `Picked ${added} for ${week}`, changed_by_id: principal.user.id } });
    });
    return IepWeekGoalService.build(plan, week, principal);
  }

  private static async plan(planId: string) {
    const plan = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: planSelect });
    if (!plan) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
    return plan;
  }

  private static async build(plan: Awaited<ReturnType<typeof IepWeekGoalService.plan>>, week: string, principal: AuthPrincipal): Promise<IepWeekGoalsResponse> {
    const date = parseIsoDate(week);
    const [rows, evidence, goals, numbers, canWrite, noSchool, offered, links] = await Promise.all([
      prismaClient.iepWeekGoal.findMany({ where: { plan_id: plan.id, week_starting: date }, select: { goal_id: true, source: true } }),
      prismaClient.iepWeeklyEvidence.findUnique({ where: { plan_id_week_starting: { plan_id: plan.id, week_starting: date } }, select: { status: true } }),
      prismaClient.iepGoal.findMany({
        where: { plan_id: plan.id },
        select: { id: true, origin_goal_id: true, status: true, review_status: true, lifecycle_version: true, versions: { orderBy: IN_FORCE_ORDER, take: 1, select: { approved_at: true, goal_text: true, strategy_support: true, baseline_score: true, baseline_response: true, short_goal_id: true } } },
      }),
      goalNumbersOf(prismaClient, plan.student_id),
      IepAccessService.canWrite(plan.student_id, principal),
      assertSchoolWeek(plan, week).then(() => false, () => true),
      shortGoalIdsOn(prismaClient, plan.student_id, week),
      shortGoalLinksOf(prismaClient, plan.student_id),
    ]);
    // A week not started, or one that waits for the week before, shows what it holds; the goals that will come to it are known once the week before is sent.
    const started = week <= todayIn(SCHOOL_TIME_ZONE);
    const carried = started && rows.length === 0 ? await carriedOf(prismaClient, plan.id, week, offered) : { ids: [], previous_week_to_send: null };
    const source = new Map<string, IepWeekGoalSource>([...carried.ids.map((id) => [id, IepWeekGoalSource.CARRIED] as const), ...rows.map((row) => [row.goal_id, row.source] as const)]);
    const item = (goal: (typeof goals)[number], from: IepWeekGoalSource | null): IepWeekGoalItem => {
      const version = goal.versions[0]!;
      const link = version.short_goal_id ? links.get(version.short_goal_id) : undefined;
      return {
        id: goal.id,
        number: goalNumberOf(numbers, goal),
        source: from,
        status: goal.status,
        review_status: goal.review_status,
        lifecycle_version: goal.lifecycle_version,
        goal_points: splitPoints(version.goal_text),
        strategy_points: splitPoints(version.strategy_support),
        baseline_score: version.baseline_score,
        baseline_response: version.baseline_response,
        short_goal: link?.short_goal ?? null,
        long_goal: link?.long_goal ?? null,
      };
    };
    const open = goals.filter((goal) => !source.has(goal.id) && goal.status === IepGoalStatus.ACTIVE && isOffered(goal, offered));
    const byNumber = (a: IepWeekGoalItem, b: IepWeekGoalItem) => a.number - b.number;
    return {
      plan_id: plan.id,
      week_starting: week,
      state: evidence?.status ?? "NOT_STARTED",
      no_school: noSchool,
      can_write: canWrite && plan.closed_at === null && evidence?.status !== IepEvidenceStatus.SUBMITTED,
      goals: goals.filter((goal) => source.has(goal.id)).map((goal) => item(goal, source.get(goal.id)!)).sort(byNumber),
      available: open.filter((goal) => goal.versions[0]!.approved_at !== null).map((goal) => item(goal, null)).sort(byNumber),
      pending_review: open.filter((goal) => goal.versions[0]!.approved_at === null).length,
      previous_week_to_send: carried.previous_week_to_send,
    };
  }
}
