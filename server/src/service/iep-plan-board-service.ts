import { IepPlanBoardSkip } from "../constants/iep";
import { IepGoalStatus, IepWeekPlanStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepPlanBoardApplied, IepPlanBoardResponse, IepPlanBoardRow } from "../model/iep-board-model";
import { planStatusOf } from "../model/iep-model";
import { formatIsoDate, parseIsoDate } from "../utils/date";
import { joinPoints } from "../utils/iep-points";
import { serializable } from "../utils/iep-transaction";
import type { IepBoardGoalsRequest, IepBoardQuery } from "../validation/iep-validation";
import { IepAccessService } from "./iep-access-service";
import { IepService } from "./iep-service";
import { goalIsIn, weekIn, weekUnitsOf, isOpenWeek } from "./iep-week-plan-service";

const monthDays = (month: string) => {
  const start = parseIsoDate(`${month}-01`);
  return { start, end: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)) };
};

// The plan of a month for every student a person reaches, and the goals written once for many of them. A plan is still one per student and
// month: this only fills them together. One query at a time.
export class IepPlanBoardService {
  static async get(query: IepBoardQuery, principal: AuthPrincipal): Promise<IepPlanBoardResponse> {
    const { start, end } = monthDays(query.month);
    const students = await prismaClient.student.findMany({ where: await IepAccessService.reach(principal), select: { id: true, full_name: true, supports: { select: { member_person_id: true } } }, orderBy: [{ full_name: "asc" }, { id: "asc" }] });
    const plans = await prismaClient.iepPlan.findMany({
      where: { student_id: { in: students.map((student) => student.id) }, period_start: { gte: start, lte: end } },
      orderBy: { period_start: "asc" },
      select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true, readiness: true, closed_at: true },
    });
    const active = await prismaClient.iepGoal.groupBy({ by: ["plan_id"], where: { plan_id: { in: plans.map((plan) => plan.id) }, status: IepGoalStatus.ACTIVE }, _count: { _all: true } });
    const activeOf = new Map(active.map((row) => [row.plan_id, row._count._all]));
    const weekRows = await prismaClient.iepWeekPlan.findMany({ where: { plan_id: { in: plans.map((plan) => plan.id) } }, select: { plan_id: true, week_starting: true, status: true, version: true } });
    const goalRows = await prismaClient.iepGoal.findMany({
      where: { plan_id: { in: plans.map((plan) => plan.id) }, status: IepGoalStatus.ACTIVE },
      orderBy: { created_at: "asc" },
      select: { id: true, plan_id: true, introduced_week: true, versions: { orderBy: { version: "desc" }, take: 1, select: { goal_text: true, strategy_support: true } } },
    });
    const noteRows = await prismaClient.iepPlanNote.findMany({ where: { plan_id: { in: plans.map((plan) => plan.id) }, resolved_at: null, week_starting: { not: null } }, orderBy: { created_at: "asc" }, select: { id: true, plan_id: true, goal_id: true, field: true, text: true, week_starting: true } });
    const rows: IepPlanBoardRow[] = [];
    for (const student of students) {
      const plan = plans.find((item) => item.student_id === student.id);
      if (!plan) continue;
      // What would be carried in: the active goals of the last plan before it that had goals of its own.
      const before = await prismaClient.iepPlan.findFirst({ where: { student_id: student.id, period_start: { lt: plan.period_start }, goals: { some: {} } }, orderBy: { period_start: "desc" }, select: { id: true } });
      const previous = before ? await prismaClient.iepGoal.count({ where: { plan_id: before.id, status: IepGoalStatus.ACTIVE } }) : 0;
      const week = weekIn(plan, query.week);
      const weekRow = weekRows.find((item) => item.plan_id === plan.id && formatIsoDate(item.week_starting) === week);
      rows.push({
        student: { id: student.id, full_name: student.full_name },
        plan_id: plan.id,
        plan_status: planStatusOf(plan),
        active_goal_count: activeOf.get(plan.id) ?? 0,
        // Goals are written by the SE teacher of the student, so a student of someone else is never fillable here.
        fillable: student.supports.some((support) => support.member_person_id === principal.claims.sub) && plan.closed_at === null && (await isOpenWeek(prismaClient, plan.id, week)),
        previous_goal_count: previous,
        week_status: weekRow?.status ?? IepWeekPlanStatus.DRAFT,
        week_version: weekRow?.version ?? 0,
        week_goals: goalRows.filter((goal) => goal.plan_id === plan.id && goalIsIn(goal, plan, week)).map((goal) => ({ id: goal.id, goal_text: goal.versions[0]?.goal_text ?? "", strategy_support: goal.versions[0]?.strategy_support ?? "" })),
        revision_notes: noteRows
          .filter((note) => note.plan_id === plan.id && formatIsoDate(note.week_starting!) === week)
          .map((note) => ({ id: note.id, goal_text: goalRows.find((goal) => goal.id === note.goal_id)?.versions[0]?.goal_text ?? null, field: note.field, text: note.text })),
      });
    }
    const first = plans[0];
    return { month: query.month, week: first ? weekIn(first, query.week) : null, weeks: first ? weekUnitsOf(first).map((unit) => unit.start) : [], items: rows };
  }

  // The goals of each group go to its students, those named and, for the group of everyone not named, all the others of the SE teacher. A student
  // whose plan is ready or closed, who is not the person's own, or who has no plan that month is skipped and said so. Goals go in after those the plan holds. All in one transaction.
  static async apply(request: IepBoardGoalsRequest, principal: AuthPrincipal): Promise<IepPlanBoardApplied> {
    const { start, end } = monthDays(request.month);
    const reach = await prismaClient.student.findMany({ where: await IepAccessService.reach(principal), select: { id: true, supports: { select: { member_person_id: true, member_name: true, member_email: true } } } });
    const reachable = new Map(reach.map((student) => [student.id, student]));
    const isOwn = (id: string) => reachable.get(id)?.supports.some((support) => support.member_person_id === principal.claims.sub) ?? false;
    const named = new Set(request.groups.flatMap((group) => group.student_ids));
    const rest = [...reachable.keys()].filter((id) => !named.has(id) && isOwn(id));
    const skipped: IepPlanBoardApplied["skipped"] = [];
    const targets: { student_id: string; goals: IepBoardGoalsRequest["groups"][number]["goals"] }[] = [];
    for (const group of request.groups) {
      for (const id of group.is_rest ? [...group.student_ids, ...rest] : group.student_ids) {
        if (!reachable.has(id) || !isOwn(id)) skipped.push({ student_id: id, reason: IepPlanBoardSkip.NOT_YOUR_STUDENT });
        else targets.push({ student_id: id, goals: group.goals });
      }
    }
    const applied: IepPlanBoardApplied["applied"] = [];
    await serializable(async (tx) => {
      for (const target of targets) {
        const plan = await tx.iepPlan.findFirst({ where: { student_id: target.student_id, period_start: { gte: start, lte: end } }, orderBy: { period_start: "asc" }, select: { id: true, period_start: true, period_end: true, weeks: true, closed_at: true } });
        if (!plan) {
          skipped.push({ student_id: target.student_id, reason: IepPlanBoardSkip.NO_PLAN });
          continue;
        }
        const week = weekIn(plan, request.week);
        if (plan.closed_at !== null || !(await isOpenWeek(tx, plan.id, week))) {
          skipped.push({ student_id: target.student_id, reason: IepPlanBoardSkip.PLAN_NOT_FILLABLE });
          continue;
        }
        // A goal the plan already holds, with the same words, is not written twice, so sending the same request again changes nothing.
        const held = await tx.iepGoalVersion.findMany({ where: { goal: { plan_id: plan.id } }, select: { goal_text: true, strategy_support: true } });
        const heldKeys = new Set(held.map((row) => `${row.goal_text}\n${row.strategy_support}`));
        const fresh = target.goals.filter((goal) => !heldKeys.has(`${joinPoints(goal.goal_points)}\n${joinPoints(goal.strategy_points)}`));
        if (fresh.length === 0) {
          skipped.push({ student_id: target.student_id, reason: IepPlanBoardSkip.GOALS_PRESENT });
          continue;
        }
        const owners = reachable.get(target.student_id)!.supports;
        await IepService.writeGoals(tx, plan.id, target.student_id, fresh.map((goal) => ({ ...goal, short_goal_id: null })), owners, principal, week);
        applied.push({ student_id: target.student_id, plan_id: plan.id, goal_count: fresh.length });
      }
    });
    return { applied, skipped };
  }
}

