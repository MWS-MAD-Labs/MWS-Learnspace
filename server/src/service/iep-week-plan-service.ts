import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepErrorMessage, IepWeekDecision } from "../constants/iep";
import { IepAction, IepEvidenceStatus, IepGoalStatus, IepReadiness, IepWeekPlanStatus, type Prisma } from "../generated/prisma/client";
import { ResponseError } from "../error/response-error";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepWeekBulkResponse, IepWeekPlanListResponse, IepWeekPlanResponse } from "../model/iep-week-plan-model";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { planUnits } from "../utils/iep-plan-period";
import { serializable } from "../utils/iep-transaction";
import type { IepWeekDecisionRequest } from "../validation/iep-validation";
import { IepAccessService } from "./iep-access-service";
import { IepCoverageService } from "./iep-coverage-service";
import { IepReportAutomationService } from "./iep-report-automation-service";

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prismaClient;
type PlanDates = { period_start: Date; period_end: Date; weeks: number };

export const weekUnitsOf = (plan: PlanDates) => planUnits(formatIsoDate(plan.period_start), formatIsoDate(plan.period_end), plan.weeks);

// The week a goal is written for when nobody names one: the week of the plan that holds today, the first before it starts, the last after it ends.
export function currentWeekOf(plan: PlanDates, today: string = todayIn(SCHOOL_TIME_ZONE)): string {
  const units = weekUnitsOf(plan);
  return (units.find((unit) => unit.start <= today && today <= unit.end) ?? (today < units[0]!.start ? units[0]! : units[units.length - 1]!)).start;
}

// The week asked for when it is one of the plan, else the current one.
export const weekIn = (plan: PlanDates, named: string | undefined) => (named !== undefined && weekUnitsOf(plan).some((unit) => unit.start === named) ? named : currentWeekOf(plan));

const OPEN: IepWeekPlanStatus[] = [IepWeekPlanStatus.DRAFT, IepWeekPlanStatus.REVISION_REQUESTED];

async function statusOf(db: Db, planId: string, week: string): Promise<IepWeekPlanStatus> {
  const row = await db.iepWeekPlan.findUnique({ where: { plan_id_week_starting: { plan_id: planId, week_starting: parseIsoDate(week) } }, select: { status: true } });
  return row?.status ?? IepWeekPlanStatus.DRAFT;
}

// Goals are written, changed and taken back only for a week whose plan is a draft or sent back for revision.
export async function assertWeekOpen(db: Db, planId: string, week: string) {
  if (!OPEN.includes(await statusOf(db, planId, week))) throw new ResponseError(409, IepErrorMessage.WEEK_PLAN_NOT_OPEN);
}

// Scores are written for a week whose plan the coordinator approved.
export async function assertWeekApproved(db: Db, planId: string, week: string) {
  if ((await statusOf(db, planId, week)) !== IepWeekPlanStatus.APPROVED) throw new ResponseError(409, IepErrorMessage.EVIDENCE_NEEDS_APPROVED_WEEK);
}

export const isOpenWeek = async (db: Db, planId: string, week: string) => OPEN.includes(await statusOf(db, planId, week));

export const isWeekApproved = async (db: Db, planId: string, week: string) => (await statusOf(db, planId, week)) === IepWeekPlanStatus.APPROVED;

// A goal belongs to the weeks from the one it was written in; a goal with no week was written for the first week of its plan.
export const goalIsIn = (goal: { introduced_week: Date | null }, plan: { period_start: Date }, week: string) => formatIsoDate(goal.introduced_week ?? plan.period_start) <= week;

// Keeps the readiness the rest of the system reads in step: ready once a week of the plan is approved.
async function mirrorReadiness(tx: Tx, planId: string) {
  const approved = (await tx.iepWeekPlan.count({ where: { plan_id: planId, status: IepWeekPlanStatus.APPROVED } })) > 0;
  await tx.iepPlan.updateMany({ where: { id: planId, readiness: approved ? IepReadiness.DRAFT : IepReadiness.READY }, data: { readiness: approved ? IepReadiness.READY : IepReadiness.DRAFT } });
}

// Every week of the plan approved at once, or put back to draft: what Mark Ready does for the coordinator.
export async function setAllWeeks(tx: Tx, planId: string, plan: PlanDates, status: IepWeekPlanStatus, principal: { user: { id: string } }) {
  for (const unit of weekUnitsOf(plan)) {
    const key = { plan_id_week_starting: { plan_id: planId, week_starting: parseIsoDate(unit.start) } };
    const decided = status === IepWeekPlanStatus.APPROVED ? { decided_by_id: principal.user.id, decided_at: new Date() } : { decided_by_id: null, decided_at: null };
    await tx.iepWeekPlan.upsert({ where: key, create: { plan_id: planId, week_starting: parseIsoDate(unit.start), status, ...decided }, update: { status, version: { increment: 1 }, ...decided } });
  }
}

const log = (tx: Tx, planId: string, action: IepAction, principal: { user: { id: string } }) => tx.iepChange.create({ data: { plan_id: planId, action, changed_by_id: principal.user.id } });

const planSelect = { id: true, student_id: true, closed_at: true, period_start: true, period_end: true, weeks: true } as const;

// The plan of each week of a plan: written by the SE teacher, sent to the coordinator, approved, and then scored.
export class IepWeekPlanService {
  static async list(planId: string, principal: AuthPrincipal): Promise<IepWeekPlanListResponse> {
    const plan = await IepWeekPlanService.plan(planId);
    await IepAccessService.assertCanRead(plan.student_id, principal);
    const rows = await prismaClient.iepWeekPlan.findMany({ where: { plan_id: planId } });
    const goals = await prismaClient.iepGoal.findMany({ where: { plan_id: planId, status: IepGoalStatus.ACTIVE }, select: { introduced_week: true } });
    const weeks: IepWeekPlanResponse[] = weekUnitsOf(plan).map((unit) => {
      const row = rows.find((item) => formatIsoDate(item.week_starting) === unit.start);
      return {
        week_starting: unit.start,
        status: row?.status ?? IepWeekPlanStatus.DRAFT,
        version: row?.version ?? 0,
        goal_count: goals.filter((goal) => goalIsIn(goal, plan, unit.start)).length,
        submitted_at: row?.submitted_at?.toISOString() ?? null,
        decided_at: row?.decided_at?.toISOString() ?? null,
      };
    });
    return { plan_id: planId, weeks };
  }

  // The SE teacher sends the plan of a week to the coordinator. It needs an active goal someone is responsible for, no note of the coordinator left
  // open, and the scores of the week before (a goal for next week is decided after seeing how this one went).
  static async submit(planId: string, week: string, principal: AuthPrincipal): Promise<IepWeekPlanListResponse> {
    const plan = await IepWeekPlanService.plan(planId);
    await IepAccessService.assertCanWrite(plan.student_id, principal);
    const units = weekUnitsOf(plan);
    const index = units.findIndex((unit) => unit.start === week);
    if (index < 0) throw new ResponseError(400, IepErrorMessage.EVIDENCE_WEEK_OUTSIDE_PLAN);
    if (plan.closed_at !== null) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
    await serializable(async (tx) => {
      const status = await statusOf(tx, planId, week);
      if (!OPEN.includes(status)) throw new ResponseError(409, IepErrorMessage.WEEK_PLAN_NOT_SUBMITTABLE);
      const goals = await tx.iepGoal.findMany({ where: { plan_id: planId, status: IepGoalStatus.ACTIVE }, select: { introduced_week: true, versions: { orderBy: { version: "desc" }, take: 1, select: { owners: { select: { id: true } } } } } });
      if (!goals.some((goal) => goalIsIn(goal, plan, week) && (goal.versions[0]?.owners.length ?? 0) > 0)) throw new ResponseError(400, IepErrorMessage.WEEK_PLAN_NEEDS_GOAL);
      if ((await tx.iepPlanNote.count({ where: { plan_id: planId, resolved_at: null } })) > 0) throw new ResponseError(400, IepErrorMessage.WEEK_PLAN_OPEN_NOTES);
      const before = units[index - 1];
      if (before && (await IepCoverageService.holidayNamesOf(before)).length === 0) {
        const scored = await tx.iepWeeklyEvidence.count({ where: { plan_id: planId, week_starting: parseIsoDate(before.start), status: IepEvidenceStatus.SUBMITTED } });
        if (scored === 0) throw new ResponseError(409, IepErrorMessage.WEEK_PLAN_NEEDS_PREVIOUS_WEEK);
      }
      const key = { plan_id_week_starting: { plan_id: planId, week_starting: parseIsoDate(week) } };
      await tx.iepWeekPlan.upsert({
        where: key,
        create: { plan_id: planId, week_starting: parseIsoDate(week), status: IepWeekPlanStatus.IN_REVIEW, submitted_at: new Date() },
        update: { status: IepWeekPlanStatus.IN_REVIEW, submitted_at: new Date(), version: { increment: 1 } },
      });
      await log(tx, planId, IepAction.WEEK_SUBMITTED, principal);
    });
    return IepWeekPlanService.list(planId, principal);
  }

  // The coordinator approves the plan of a week, or sends it back to be revised.
  static async decide(planId: string, week: string, request: IepWeekDecisionRequest, principal: AuthPrincipal): Promise<IepWeekPlanListResponse> {
    const plan = await IepWeekPlanService.plan(planId);
    await IepAccessService.assertCanGuide(plan.student_id, principal);
    await serializable(async (tx) => {
      const row = await tx.iepWeekPlan.findUnique({ where: { plan_id_week_starting: { plan_id: planId, week_starting: parseIsoDate(week) } } });
      if (!row || row.status !== IepWeekPlanStatus.IN_REVIEW) throw new ResponseError(409, IepErrorMessage.WEEK_PLAN_NOT_IN_REVIEW);
      if (row.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      const approve = request.decision === IepWeekDecision.APPROVE;
      if (!approve) {
        const goals = await tx.iepGoal.findMany({ where: { plan_id: planId, status: IepGoalStatus.ACTIVE }, select: { id: true, introduced_week: true } });
        const weekGoals = new Set(goals.filter((goal) => goalIsIn(goal, plan, week)).map((goal) => goal.id));
        if (request.items.some((item) => !weekGoals.has(item.goal_id))) throw new ResponseError(400, IepErrorMessage.REVISION_GOAL_UNKNOWN);
        for (const item of request.items) {
          await tx.iepPlanNote.create({ data: { plan_id: planId, goal_id: item.goal_id, text: item.text, field: item.field, week_starting: parseIsoDate(week), author_id: principal.user.id } });
        }
      }
      await tx.iepWeekPlan.update({
        where: { id: row.id },
        data: { status: approve ? IepWeekPlanStatus.APPROVED : IepWeekPlanStatus.REVISION_REQUESTED, decided_by_id: principal.user.id, decided_at: new Date(), version: { increment: 1 } },
      });
      await mirrorReadiness(tx, planId);
      await log(tx, planId, approve ? IepAction.WEEK_APPROVED : IepAction.WEEK_REVISION_REQUESTED, principal);
    });
    // The weekly report of a week already sent is approved with its plan.
    if (request.decision === IepWeekDecision.APPROVE) {
      try {
        if (await IepReportAutomationService.settleWeekly(planId, week)) await IepReportAutomationService.syncStudent(plan.student_id);
      } catch (error) {
        logger.error("Weekly report settle failed", { plan_id: planId, error: String(error) });
      }
    }
    return IepWeekPlanService.list(planId, principal);
  }

  // The plan of the week of every student of the SE teacher sent at once: each is sent as it would be alone, and those that cannot are named with why.
  static async submitAll(week: string, principal: AuthPrincipal): Promise<IepWeekBulkResponse> {
    const plans = await IepWeekPlanService.plansOf(week, { supports: { some: { member_person_id: principal.claims.sub } } }, principal);
    const result: IepWeekBulkResponse = { done: [], skipped: [] };
    for (const plan of plans) {
      const status = await statusOf(prismaClient, plan.id, week);
      if (!OPEN.includes(status)) continue;
      try {
        await IepWeekPlanService.submit(plan.id, week, principal);
        result.done.push(plan.student_id);
      } catch (error) {
        if (!(error instanceof ResponseError)) throw error;
        result.skipped.push({ student_id: plan.student_id, message: error.message });
      }
    }
    return result;
  }

  // The coordinator approves every plan of the week that waits for a decision.
  static async approveAll(week: string, principal: AuthPrincipal): Promise<IepWeekBulkResponse> {
    const plans = await IepWeekPlanService.plansOf(week, {}, principal);
    const result: IepWeekBulkResponse = { done: [], skipped: [] };
    for (const plan of plans) {
      const row = await prismaClient.iepWeekPlan.findUnique({ where: { plan_id_week_starting: { plan_id: plan.id, week_starting: parseIsoDate(week) } }, select: { status: true, version: true } });
      if (row?.status !== IepWeekPlanStatus.IN_REVIEW) continue;
      try {
        await IepWeekPlanService.decide(plan.id, week, { decision: IepWeekDecision.APPROVE, expected_version: row.version, items: [] }, principal);
        result.done.push(plan.student_id);
      } catch (error) {
        if (!(error instanceof ResponseError)) throw error;
        result.skipped.push({ student_id: plan.student_id, message: error.message });
      }
    }
    return result;
  }

  // The plans that hold the week, for the students a person reaches (and the extra rule given).
  private static plansOf(week: string, only: Prisma.StudentWhereInput, principal: AuthPrincipal) {
    return IepAccessService.reach(principal).then((reach) =>
      prismaClient.iepPlan.findMany({
        where: { closed_at: null, period_start: { lte: parseIsoDate(week) }, period_end: { gte: parseIsoDate(week) }, student: { AND: [reach, only] } },
        select: { id: true, student_id: true },
      }),
    );
  }

  static statusIn(db: Db, planId: string, week: string) {
    return statusOf(db, planId, week);
  }

  static isOpenWeek(db: Db, planId: string, week: string) {
    return isOpenWeek(db, planId, week);
  }

  static async mirror(tx: Tx, planId: string) {
    await mirrorReadiness(tx, planId);
  }

  private static async plan(planId: string) {
    const plan = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: planSelect });
    if (!plan) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
    return plan;
  }
}
