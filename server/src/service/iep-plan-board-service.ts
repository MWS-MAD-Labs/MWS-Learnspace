import { IepBoardErrorMessage, IepPlanBoardSkip } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepGoalStatus, IepWeekPlanStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepPlanBoardApplied, IepPlanBoardGroup, IepPlanBoardResponse, IepPlanBoardRow } from "../model/iep-board-model";
import { planStatusOf } from "../model/iep-model";
import { formatIsoDate, parseIsoDate } from "../utils/date";
import { joinPoints } from "../utils/iep-points";
import { serializable } from "../utils/iep-transaction";
import type { IepBoardGoalsRequest, IepBoardGroupRequest, IepBoardQuery } from "../validation/iep-validation";
import { IepAccessService } from "./iep-access-service";
import { goalNumberOf, goalNumbersOf } from "./iep-goal-number";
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
      select: { id: true, plan_id: true, origin_goal_id: true, introduced_week: true, group_id: true, group: { select: { is_rest: true } }, versions: { orderBy: { version: "desc" }, take: 1, select: { goal_text: true, strategy_support: true } } },
    });
    const noteRows = await prismaClient.iepPlanNote.findMany({ where: { plan_id: { in: plans.map((plan) => plan.id) }, resolved_at: null, week_starting: { not: null } }, orderBy: { created_at: "asc" }, select: { id: true, plan_id: true, goal_id: true, field: true, text: true, week_starting: true } });
    const rows: IepPlanBoardRow[] = [];
    // The number of a goal is the same in every week and page: the one of the first goal of its chain.
    const numberOf = new Map<string, number>();
    const nextNumber = new Map<string, number>();
    for (const student of students) {
      const plan = plans.find((item) => item.student_id === student.id);
      if (!plan) continue;
      const numbers = await goalNumbersOf(prismaClient, student.id);
      for (const goal of goalRows) if (goal.plan_id === plan.id) numberOf.set(goal.id, goalNumberOf(numbers, goal));
      nextNumber.set(student.id, numbers.size + 1);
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
        next_goal_number: nextNumber.get(student.id) ?? 1,
        week_status: weekRow?.status ?? IepWeekPlanStatus.DRAFT,
        week_version: weekRow?.version ?? 0,
        week_goals: goalRows.filter((goal) => goal.plan_id === plan.id && goalIsIn(goal, plan, week)).map((goal) => ({ id: goal.id, goal_text: goal.versions[0]?.goal_text ?? "", strategy_support: goal.versions[0]?.strategy_support ?? "", introduced_week: formatIsoDate(goal.introduced_week ?? plan.period_start), number: numberOf.get(goal.id) ?? 1 })),
        revision_notes: noteRows
          .filter((note) => note.plan_id === plan.id && formatIsoDate(note.week_starting!) === week)
          .map((note) => ({ id: note.id, goal_text: goalRows.find((goal) => goal.id === note.goal_id)?.versions[0]?.goal_text ?? null, field: note.field, text: note.text })),
      });
    }
    const first = plans[0];
    const week = first ? weekIn(first, query.week) : null;
    const mine = new Set(rows.filter((row) => row.fillable || row.week_goals.length > 0).map((row) => row.plan_id));
    return {
      month: query.month,
      week,
      weeks: first ? weekUnitsOf(first).map((unit) => unit.start) : [],
      items: rows,
      groups: week ? IepPlanBoardService.groupsOf(rows, plans, goalRows, week, mine, numberOf) : [],
    };
  }

  // The goals of the week written together: students whose goals carry the same group form one group; goals written before groups were
  // kept form a group of the students whose goals read the same, with no id.
  private static groupsOf(
    rows: IepPlanBoardRow[],
    plans: { id: string; student_id: string; period_start: Date; period_end: Date; weeks: unknown }[],
    goalRows: { id: string; plan_id: string; introduced_week: Date | null; group_id: string | null; group: { is_rest: boolean } | null; versions: { goal_text: string; strategy_support: string }[] }[],
    week: string,
    mine: Set<string>,
    numberOf: ReadonlyMap<string, number>,
  ): IepPlanBoardGroup[] {
    const groups = new Map<string, IepPlanBoardGroup>();
    for (const row of rows) {
      if (!mine.has(row.plan_id)) continue;
      const plan = plans.find((item) => item.id === row.plan_id)!;
      const own = goalRows.filter((goal) => goal.plan_id === row.plan_id && goalIsIn(goal, plan as never, week) && (goal.introduced_week === null ? formatIsoDate(plan.period_start) : formatIsoDate(goal.introduced_week)) === week);
      const editable = row.week_status === IepWeekPlanStatus.DRAFT || row.week_status === IepWeekPlanStatus.REVISION_REQUESTED;
      // A student can follow goals of several groups in the week, so each goal goes to its own group.
      const byGroup = new Map<string, typeof own>();
      for (const goal of own) {
        const key = goal.group_id ?? `legacy:${goal.versions[0]?.goal_text}\n${goal.versions[0]?.strategy_support}`;
        byGroup.set(key, [...(byGroup.get(key) ?? []), goal]);
      }
      for (const [key, goals] of byGroup) {
        const found = groups.get(key);
        if (found) {
          found.students.push(row.student);
          found.editable = found.editable && editable;
          // One label for the goals of the group: the smallest number any of its students has for it.
          goals.forEach((goal, index) => {
            const shared = found.goals[index];
            if (shared) shared.number = Math.min(shared.number, numberOf.get(goal.id) ?? shared.number);
          });
        } else {
          groups.set(key, { id: goals[0]!.group_id, is_rest: goals[0]!.group?.is_rest ?? false, students: [row.student], goals: goals.map((goal) => ({ goal_text: goal.versions[0]?.goal_text ?? "", strategy_support: goal.versions[0]?.strategy_support ?? "", number: numberOf.get(goal.id) ?? 1 })), editable });
        }
      }
    }
    return [...groups.values()];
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
    const targets: { student_id: string; group: number; goals: IepBoardGoalsRequest["groups"][number]["goals"] }[] = [];
    for (const [index, group] of request.groups.entries()) {
      for (const id of group.is_rest ? [...group.student_ids, ...rest] : group.student_ids) {
        if (!reachable.has(id) || !isOwn(id)) skipped.push({ student_id: id, reason: IepPlanBoardSkip.NOT_YOUR_STUDENT });
        else targets.push({ student_id: id, group: index, goals: group.goals });
      }
    }
    const applied: IepPlanBoardApplied["applied"] = [];
    await serializable(async (tx) => {
      // One group is kept for each group of the request, made when its first student is written.
      const made = new Map<number, string>();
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
        if (!made.has(target.group)) made.set(target.group, (await tx.iepGoalGroup.create({ data: { week_starting: parseIsoDate(week), is_rest: request.groups[target.group]!.is_rest ?? false }, select: { id: true } })).id);
        await IepService.writeGoals(tx, plan.id, target.student_id, fresh.map((goal) => ({ ...goal, short_goal_id: null })), owners, principal, week, made.get(target.group)!);
        applied.push({ student_id: target.student_id, plan_id: plan.id, goal_count: fresh.length });
      }
    });
    return { applied, skipped };
  }

  // The goals of a group changed together, by position: each student keeps their goal and gets the new words as a new version, goals added go
  // to everyone, goals dropped leave everyone. A group can also take in students and let some go, the group of everyone too, so a student can keep only the goals of a named group. Nothing is
  // changed unless the plan of the week of every student it touches is still open. All in one transaction.
  static async editGroup(groupId: string, request: IepBoardGroupRequest, principal: AuthPrincipal): Promise<IepPlanBoardResponse> {
    const group = await prismaClient.iepGoalGroup.findUnique({ where: { id: groupId }, select: { week_starting: true, is_rest: true } });
    if (!group) throw new ResponseError(404, IepBoardErrorMessage.GROUP_NOT_FOUND);
    const week = formatIsoDate(group.week_starting);
    const reach = await prismaClient.student.findMany({ where: await IepAccessService.reach(principal), select: { id: true, full_name: true, supports: { select: { member_person_id: true, member_name: true, member_email: true } } } });
    const reachable = new Map(reach.map((student) => [student.id, student]));
    const isOwn = (id: string) => reachable.get(id)?.supports.some((support) => support.member_person_id === principal.claims.sub) ?? false;
    const held = await prismaClient.iepGoal.findMany({
      where: { group_id: groupId, status: IepGoalStatus.ACTIVE },
      orderBy: { created_at: "asc" },
      select: { id: true, plan_id: true, lifecycle_version: true, plan: { select: { student_id: true } }, versions: { orderBy: { version: "desc" }, take: 1, select: { version: true, goal_text: true, strategy_support: true } } },
    });
    const inGroup = [...new Set(held.map((goal) => goal.plan.student_id))];
    if (inGroup.length === 0) throw new ResponseError(404, IepBoardErrorMessage.GROUP_NOT_FOUND);
    const wanted = request.student_ids ?? inGroup;
    if ([...inGroup, ...wanted].some((id) => !reachable.has(id) || !isOwn(id))) throw new ResponseError(403, IepBoardErrorMessage.GROUP_NOT_YOURS);
    const added = wanted.filter((id) => !inGroup.includes(id));
    const removed = inGroup.filter((id) => !wanted.includes(id));
    const { start, end } = monthDays(request.month);
    await serializable(async (tx) => {
      const planOf = async (studentId: string) => {
        const plan = await tx.iepPlan.findFirst({ where: { student_id: studentId, period_start: { gte: start, lte: end } }, orderBy: { period_start: "asc" }, select: { id: true, closed_at: true } });
        if (!plan) throw new ResponseError(409, IepBoardErrorMessage.GROUP_NO_PLAN);
        if (plan.closed_at !== null || !(await isOpenWeek(tx, plan.id, week))) throw new ResponseError(409, `${IepBoardErrorMessage.GROUP_LOCKED}: ${reachable.get(studentId)!.full_name}`);
        return plan.id;
      };
      for (const studentId of [...inGroup, ...added]) {
        const planId = await planOf(studentId);
        const owners = reachable.get(studentId)!.supports;
        const own = held.filter((goal) => goal.plan.student_id === studentId);
        for (const [index, goal] of request.goals.entries()) {
          const existing = own[index];
          if (!existing) {
            await IepService.writeGoals(tx, planId, studentId, [{ ...goal, short_goal_id: null }], owners, principal, week, groupId);
            continue;
          }
          const latest = existing.versions[0]!;
          if (latest.goal_text === joinPoints(goal.goal_points) && latest.strategy_support === joinPoints(goal.strategy_points)) continue;
          await IepService.reviseWords(tx, existing.id, latest.version, { ...goal, short_goal_id: null }, owners, principal, week, planId);
        }
        for (const goal of own.slice(request.goals.length)) await IepService.removeGoal(tx, goal.id, planId, goal.versions[0]!.goal_text, principal);
      }
      for (const studentId of removed) {
        const planId = await planOf(studentId);
        for (const goal of held.filter((item) => item.plan.student_id === studentId)) await IepService.removeGoal(tx, goal.id, planId, goal.versions[0]!.goal_text, principal);
      }
    });
    return IepPlanBoardService.get({ month: request.month, week }, principal);
  }
}

