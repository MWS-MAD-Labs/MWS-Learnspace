import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepErrorMessage, IepQueue } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepAction, IepGoalStatus, IepReadiness, Prisma } from "../generated/prisma/client";
import { LIMITS } from "../constants/limits";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import {
  goalVersionInclude,
  outstandingOf,
  planInclude,
  planStatusOf,
  toGoalResponse,
  toPerson,
  toPlanInfo,
  type IepDesignResponse,
  type IepGoalResponse,
  type IepPlanListResponse,
  type IepQueueCountsResponse,
  type IepStudentListResponse,
  type PlanRow,
} from "../model/iep-model";
import { Permission } from "../permissions";
import { addDays, formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { planPeriodOf } from "../utils/iep-plan-period";
import { joinPoints, splitPoints } from "../utils/iep-points";
import { serializable } from "../utils/iep-transaction";
import type {
  IepDeleteGoalQuery,
  IepDeletePlanQuery,
  IepGoalRequest,
  IepGoalVersionRequest,
  IepListQuery,
  IepPlanRequest,
  IepReadinessRequest,
  IepReopenRequest,
} from "../validation/iep-validation";
import { IepAccessService } from "./iep-access-service";
import { IepCoverageService } from "./iep-coverage-service";
import { reviewStatusesOf } from "./iep-report-review-service";

const has = (principal: AuthPrincipal, permission: Permission) => principal.user.permissions.includes(permission);

const studentSelect = {
  id: true,
  nis: true,
  full_name: true,
  special_need_types: true,
  learning_support_summary: true,
  classroom_accommodations: true,
  class: { select: { id: true, name: true } },
  supports: { select: { member_person_id: true, member_name: true, member_email: true }, orderBy: { member_name: "asc" } },
} as const satisfies Prisma.StudentSelect;

type Tx = Prisma.TransactionClient;
type Owner = { member_person_id: string; member_name: string; member_email: string };

// What the rules need to know of a plan, and nothing more.
const planLite = { id: true, student_id: true, version: true, readiness: true, closed_at: true, period_start: true, period_end: true, weeks: true, copied_from_id: true } as const;
type PlanLite = Prisma.IepPlanGetPayload<{ select: typeof planLite }>;

// Who a change is made by: a person signed in, or the teacher a job acts for.
export type Actor = { user: { id: string } };

const log = (tx: Tx, planId: string, goalId: string | null, action: IepAction, principal: Actor, reason: string | null = null) =>
  tx.iepChange.create({ data: { plan_id: planId, goal_id: goalId, action, reason, changed_by_id: principal.user.id } });

// The plan of a student that is the one to look at today: the one running, else the next one, else the last one.
export function currentPlanOf<T extends { period_start: Date; period_end: Date }>(plans: readonly T[], today: string): T | null {
  if (plans.length === 0) return null;
  const day = parseIsoDate(today).getTime();
  const sorted = [...plans].sort((a, b) => a.period_start.getTime() - b.period_start.getTime());
  return (
    sorted.find((plan) => plan.period_start.getTime() <= day && plan.period_end.getTime() >= day) ??
    sorted.find((plan) => plan.period_start.getTime() > day) ??
    sorted[sorted.length - 1]!
  );
}

// The IEP of each student a person may reach, and the plans of one student with their goals and their versions.
export class IepService {
  static async list(query: IepListQuery, principal: AuthPrincipal): Promise<IepStudentListResponse> {
    const waiting = reviewStatusesOf(principal);
    const queue = query.queue ?? IepQueue.ALL;
    const today = todayIn(SCHOOL_TIME_ZONE);
    const reach = await IepAccessService.reach(principal);
    const candidates = await prismaClient.student.findMany({
      where: { AND: [reach, ...(queue === IepQueue.REPORTS_TO_REVIEW ? [{ iep_reports: { some: { status: { in: waiting } } } }] : [])] },
      orderBy: [{ full_name: "asc" }, { id: "asc" }],
      select: { id: true, iep_plans: { select: { id: true, period_start: true, period_end: true, readiness: true, closed_at: true } } },
    });
    const ready = queue === IepQueue.READY_TO_MARK ? new Set(await IepService.readyToMarkPlanIds(principal)) : null;
    const current = new Map(candidates.map((student) => [student.id, currentPlanOf(student.iep_plans, today)]));
    const chosen = candidates.filter((student) => {
      const plan = current.get(student.id) ?? null;
      if (query.plan_status && planStatusOf(plan) !== query.plan_status) return false;
      return ready === null || (plan !== null && ready.has(plan.id));
    });
    const pageIds = chosen.slice((query.page - 1) * query.size, query.page * query.size).map((student) => student.id);
    const students = await prismaClient.student.findMany({ where: { id: { in: pageIds } }, select: studentSelect });
    const byId = new Map(students.map((student) => [student.id, student]));
    const planIds = pageIds.flatMap((id) => (current.get(id) ? [current.get(id)!.id] : []));
    const plans = await prismaClient.iepPlan.findMany({ where: { id: { in: planIds } }, include: planInclude });
    const planById = new Map(plans.map((plan) => [plan.id, plan]));
    const counts = await prismaClient.iepReport.groupBy({ by: ["student_id"], where: { student_id: { in: pageIds }, status: { in: waiting } }, _count: { _all: true } });
    const awaiting = new Map(counts.map((row) => [row.student_id, row._count._all]));
    const openNotes = new Map(
      (await prismaClient.iepPlanNote.groupBy({ by: ["plan_id"], where: { plan_id: { in: planIds }, resolved_at: null }, _count: { _all: true } })).map((row) => [row.plan_id, row._count._all]),
    );
    const overdue = await IepService.overdueWeeks(pageIds);
    return {
      items: pageIds.map((id) => {
        const student = byId.get(id)!;
        const plan = current.get(id) ? planById.get(current.get(id)!.id)! : null;
        const active = plan?.goals.filter((goal) => goal.status === IepGoalStatus.ACTIVE) ?? [];
        const owners = [...new Set(active.flatMap((goal) => goal.versions[0]!.owners.map((owner) => owner.member_name)))].sort();
        return {
          plan: plan ? toPlanInfo(plan) : null,
          student: { id: student.id, nis: student.nis, full_name: student.full_name },
          class: student.class,
          plan_status: planStatusOf(plan),
          plan_version: plan?.version ?? 0,
          ready_to_mark: plan !== null && student.supports.length > 0 && IepService.markable(plan, openNotes.get(plan.id) ?? 0),
          open_note_count: plan ? (openNotes.get(plan.id) ?? 0) : 0,
          active_goal_count: active.length,
          outstanding_actions: outstandingOf(plan, student.supports.length > 0),
          owners,
          need_types: student.special_need_types,
          support_teacher: student.supports[0]?.member_name ?? null,
          awaiting_review: awaiting.get(student.id) ?? 0,
          overdue_weeks: overdue.get(student.id) ?? 0,
          updated_at: plan?.updated_at.toISOString() ?? null,
        };
      }),
      paging: { page: query.page, size: query.size, total: chosen.length, total_pages: Math.max(1, Math.ceil(chosen.length / query.size)) },
    };
  }

  // A draft that has an active goal someone is responsible for and no note left open: the coordinator can mark it ready.
  private static markable(plan: PlanRow, openNotes: number): boolean {
    return plan.readiness === IepReadiness.DRAFT && plan.closed_at === null && openNotes === 0 && IepService.isReady(plan);
  }

  // The plans that are ready to be marked ready, among the students the coordinator reaches. Nobody else has such a list.
  private static async readyToMarkPlanIds(principal: AuthPrincipal): Promise<string[]> {
    if (!has(principal, Permission.IEP_MANAGE)) return [];
    const plans = await prismaClient.iepPlan.findMany({
      where: {
        readiness: IepReadiness.DRAFT,
        closed_at: null,
        student: { AND: [await IepAccessService.reach(principal), { supports: { some: {} } }] },
        notes: { none: { resolved_at: null } },
        goals: { some: { status: IepGoalStatus.ACTIVE } },
      },
      select: { id: true, goals: { where: { status: IepGoalStatus.ACTIVE }, select: { status: true, versions: { orderBy: { version: "desc" }, take: 1, select: { owners: { select: { id: true } } } } } } },
    });
    return plans.filter((plan) => IepService.isReady(plan)).map((plan) => plan.id);
  }

  // How many students each list of the coordinator or the director holds.
  static async queueCounts(principal: AuthPrincipal): Promise<IepQueueCountsResponse> {
    const reach = await IepAccessService.reach(principal);
    const today = todayIn(SCHOOL_TIME_ZONE);
    const [all, reports, readyIds, students] = await Promise.all([
      prismaClient.student.count({ where: reach }),
      prismaClient.student.count({ where: { AND: [reach, { iep_reports: { some: { status: { in: reviewStatusesOf(principal) } } } }] } }),
      IepService.readyToMarkPlanIds(principal),
      prismaClient.student.findMany({ where: reach, select: { iep_plans: { select: { id: true, period_start: true, period_end: true } } } }),
    ]);
    const ready = new Set(readyIds);
    const readyStudents = students.filter((student) => {
      const plan = currentPlanOf(student.iep_plans, today);
      return plan !== null && ready.has(plan.id);
    }).length;
    return { all, ready_to_mark: readyStudents, reports_to_review: reports };
  }

  // For each student, the weeks still empty among the days of every period whose deadline for the notes has passed and
  // whose portal has not closed yet.
  private static async overdueWeeks(studentIds: string[]): Promise<Map<string, number>> {
    const today = parseIsoDate(todayIn(SCHOOL_TIME_ZONE));
    const late = await prismaClient.guardianAccessPeriod.findMany({
      where: { fill_deadline: { lt: today }, closes_on: { gte: today }, covers_from: { not: null }, covers_to: { not: null } },
      select: { covers_from: true, covers_to: true },
    });
    const overdue = new Map<string, number>();
    if (late.length === 0) return overdue;
    for (const id of studentIds) {
      let weeks = 0;
      for (const period of late) weeks += await IepCoverageService.owedWeeksIn(id, formatIsoDate(period.covers_from!), formatIsoDate(period.covers_to!));
      overdue.set(id, weeks);
    }
    return overdue;
  }

  // The plans of a student, newest period first.
  static async plans(studentId: string, principal: AuthPrincipal): Promise<IepPlanListResponse> {
    await IepAccessService.assertCanRead(studentId, principal);
    const rows = await prismaClient.iepPlan.findMany({
      where: { student_id: studentId },
      orderBy: { period_start: "desc" },
      select: { ...planLite, _count: { select: { goals: true } }, report: { select: { id: true, status: true } } },
    });
    return { items: rows.map((row) => ({ ...toPlanInfo(row), plan_status: planStatusOf(row), goal_count: row._count.goals, report: row.report })) };
  }

  // The design of the plan of today of a student, or the empty design of one who has none.
  static async get(studentId: string, principal: AuthPrincipal): Promise<IepDesignResponse> {
    await IepAccessService.assertCanRead(studentId, principal);
    const plans = await prismaClient.iepPlan.findMany({ where: { student_id: studentId }, select: { id: true, period_start: true, period_end: true } });
    const plan = currentPlanOf(plans, todayIn(SCHOOL_TIME_ZONE));
    return IepService.design(prismaClient, studentId, plan?.id ?? null, principal);
  }

  static async getPlan(planId: string, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const plan = await IepService.plan(planId);
    await IepAccessService.assertCanRead(plan.student_id, principal);
    return IepService.design(prismaClient, plan.student_id, plan.id, principal);
  }

  // A plan for a period, empty or with the active goals of the plan before it. It starts as a draft.
  static async createPlan(studentId: string, request: IepPlanRequest, principal: AuthPrincipal): Promise<IepDesignResponse> {
    await IepAccessService.assertCanWrite(studentId, principal);
    const period = planPeriodOf(request.period_start, request.weeks);
    const planId = await serializable(async (tx) => {
      const student = await tx.student.findUniqueOrThrow({ where: { id: studentId }, select: studentSelect });
      if (student.supports.length === 0) throw new ResponseError(400, IepErrorMessage.NO_SUPPORT_TEACHER);
      const start = parseIsoDate(period.start);
      const end = parseIsoDate(period.end);
      if ((await tx.iepPlan.count({ where: { student_id: studentId, period_start: { lte: end }, period_end: { gte: start } } })) > 0) throw new ResponseError(409, IepErrorMessage.PLAN_OVERLAP);
      const before = request.copy_goals ? await tx.iepPlan.findFirst({ where: { student_id: studentId, period_end: { lt: start } }, orderBy: { period_start: "desc" }, select: { id: true } }) : null;
      if (request.copy_goals && !before) throw new ResponseError(409, IepErrorMessage.NO_PLAN_TO_COPY);
      const copied = before ? await IepService.goalsToCopy(tx, before.id) : [];
      if (request.copy_goals && copied.length === 0) throw new ResponseError(409, IepErrorMessage.NO_GOAL_TO_COPY);
      const plan = await tx.iepPlan.create({ data: { student_id: studentId, period_start: start, weeks: request.weeks, period_end: end, copied_from_id: before?.id ?? null } });
      await log(tx, plan.id, null, IepAction.PLAN_CREATED, principal);
      for (const goal of copied) {
        const created = await tx.iepGoal.create({ data: { plan_id: plan.id } });
        await IepService.createVersion(tx, created.id, 1, goal, student.supports, principal);
        await log(tx, plan.id, created.id, IepAction.GOAL_ADDED, principal);
      }
      return plan.id;
    });
    return IepService.design(prismaClient, studentId, planId, principal);
  }

  // The week after a plan gets a draft of its own once the week of the plan is submitted: the goals still active carry over, the
  // ones achieved do not, so a draft with no goal is the sign that new ones are due. Nothing is made when the week has a plan
  // already, or the student has no SE teacher.
  static async draftNextPlan(tx: Tx, planId: string, principal: Actor): Promise<boolean> {
    const plan = await tx.iepPlan.findUniqueOrThrow({ where: { id: planId }, select: { student_id: true, period_end: true } });
    return IepService.draftPlanFrom(tx, plan.student_id, planId, addDays(formatIsoDate(plan.period_end), 1), principal);
  }

  // A draft plan for the week starting on `weekStart` (a Monday), with the goals still active in the plan `sourceId`. A student
  // with no plan before gets an empty one: the SE teacher adds the first goals.
  static async draftPlanFrom(tx: Tx, studentId: string, sourceId: string | null, weekStart: string, principal: Actor): Promise<boolean> {
    const period = planPeriodOf(weekStart, 1);
    const start = parseIsoDate(period.start);
    const end = parseIsoDate(period.end);
    if ((await tx.iepPlan.count({ where: { student_id: studentId, period_start: { lte: end }, period_end: { gte: start } } })) > 0) return false;
    const copied = sourceId ? await IepService.goalsToCopy(tx, sourceId) : [];
    const student = await tx.student.findUniqueOrThrow({ where: { id: studentId }, select: studentSelect });
    if (student.supports.length === 0) return false;
    const next = await tx.iepPlan.create({ data: { student_id: studentId, period_start: start, weeks: 1, period_end: end, copied_from_id: copied.length > 0 ? sourceId : null } });
    await log(tx, next.id, null, IepAction.PLAN_CREATED, principal);
    for (const goal of copied) {
      const created = await tx.iepGoal.create({ data: { plan_id: next.id } });
      await IepService.createVersion(tx, created.id, 1, goal, student.supports, principal);
      await log(tx, next.id, created.id, IepAction.GOAL_ADDED, principal);
    }
    return true;
  }

  // The active goals of a plan with the words of their latest version, to start the next plan from.
  private static async goalsToCopy(tx: Tx, planId: string): Promise<IepGoalRequest[]> {
    const goals = await tx.iepGoal.findMany({
      where: { plan_id: planId, status: IepGoalStatus.ACTIVE },
      orderBy: { created_at: "asc" },
      select: { versions: { orderBy: { version: "desc" }, take: 1, select: { goal_text: true, strategy_support: true, success_criteria: true } } },
    });
    return goals.flatMap((goal) => {
      const version = goal.versions[0];
      return version ? [{ goal_points: splitPoints(version.goal_text), strategy_points: splitPoints(version.strategy_support), criteria_points: splitPoints(version.success_criteria) }] : [];
    });
  }

  static async addGoal(planId: string, request: IepGoalRequest, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const plan = await IepService.plan(planId);
    await IepAccessService.assertCanWrite(plan.student_id, principal);
    await serializable(async (tx) => {
      const current = await IepService.planInTx(tx, planId);
      IepService.assertOpen(current);
      const student = await tx.student.findUniqueOrThrow({ where: { id: plan.student_id }, select: studentSelect });
      if (student.supports.length === 0) throw new ResponseError(400, IepErrorMessage.NO_SUPPORT_TEACHER);
      const goal = await tx.iepGoal.create({ data: { plan_id: planId } });
      // The student has one SE teacher, and the goal is theirs whoever writes it.
      await IepService.createVersion(tx, goal.id, 1, request, student.supports, principal);
      await tx.iepPlan.update({ where: { id: planId }, data: { version: { increment: 1 } } });
      await log(tx, planId, goal.id, IepAction.GOAL_ADDED, principal);
    });
    return IepService.design(prismaClient, plan.student_id, planId, principal);
  }

  static async reviseGoal(goalId: string, request: IepGoalVersionRequest, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const found = await IepService.planOfGoal(goalId);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    await serializable(async (tx) => {
      const goal = await tx.iepGoal.findUniqueOrThrow({ where: { id: goalId }, include: { versions: { select: { version: true }, orderBy: { version: "desc" }, take: 1 } } });
      IepService.assertOpen(await IepService.planInTx(tx, goal.plan_id));
      if (goal.lifecycle_version !== request.expected_lifecycle_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (goal.status !== IepGoalStatus.ACTIVE) throw new ResponseError(409, IepErrorMessage.GOAL_NOT_ACTIVE);
      const student = await tx.student.findUniqueOrThrow({ where: { id: found.student_id }, select: studentSelect });
      await IepService.createVersion(tx, goalId, goal.versions[0]!.version + 1, request, student.supports, principal);
      await tx.iepGoal.update({ where: { id: goalId }, data: { lifecycle_version: { increment: 1 } } });
      await tx.iepPlan.update({ where: { id: goal.plan_id }, data: { version: { increment: 1 } } });
      await log(tx, goal.plan_id, goalId, IepAction.GOAL_REVISED, principal);
    });
    return IepService.design(prismaClient, found.student_id, found.plan_id, principal);
  }

  // Only a coordinator reopens a goal that was achieved, with a reason that stays in the log. A plan that is closed stays as it is.
  static async reopenGoal(goalId: string, request: IepReopenRequest, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const found = await IepService.planOfGoal(goalId);
    await IepAccessService.assertCanGuide(found.student_id, principal);
    await serializable(async (tx) => {
      const goal = await tx.iepGoal.findUniqueOrThrow({ where: { id: goalId } });
      const plan = await IepService.planInTx(tx, goal.plan_id);
      if (plan.closed_at !== null) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
      if (goal.lifecycle_version !== request.expected_lifecycle_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (goal.status !== IepGoalStatus.ACHIEVED) throw new ResponseError(409, IepErrorMessage.GOAL_NOT_ACHIEVED);
      await tx.iepGoal.update({ where: { id: goalId }, data: { status: IepGoalStatus.ACTIVE, achieved_at: null, lifecycle_version: { increment: 1 } } });
      await tx.iepPlan.update({ where: { id: goal.plan_id }, data: { version: { increment: 1 } } });
      await log(tx, goal.plan_id, goalId, IepAction.GOAL_REOPENED, principal, request.reason);
    });
    return IepService.design(prismaClient, found.student_id, found.plan_id, principal);
  }

  // Removes a goal that was added by mistake: by the SE teacher while the plan is a draft (the coordinator puts it back to
  // draft first), and only while no weekly evidence points to it. The plan keeps a note of it, since the goal's own history
  // goes with it.
  static async deleteGoal(goalId: string, query: IepDeleteGoalQuery, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const found = await IepService.planOfGoal(goalId);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    await serializable(async (tx) => {
      const goal = await tx.iepGoal.findUniqueOrThrow({ where: { id: goalId }, select: { plan_id: true, lifecycle_version: true } });
      if (goal.lifecycle_version !== query.expected_lifecycle_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      const plan = await IepService.planInTx(tx, goal.plan_id);
      if (plan.closed_at !== null) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
      if (plan.readiness === IepReadiness.READY) throw new ResponseError(403, IepErrorMessage.GOAL_DELETE_DENIED);
      if ((await tx.iepEvidenceEntry.count({ where: { goal_id: goalId } })) > 0) throw new ResponseError(409, IepErrorMessage.GOAL_HAS_EVIDENCE);
      const latest = await tx.iepGoalVersion.findFirstOrThrow({ where: { goal_id: goalId }, orderBy: { version: "desc" }, select: { goal_text: true } });
      await tx.iepGoal.delete({ where: { id: goalId } });
      await tx.iepPlan.update({ where: { id: goal.plan_id }, data: { version: { increment: 1 } } });
      await log(tx, goal.plan_id, null, IepAction.GOAL_DELETED, principal, `Deleted: ${splitPoints(latest.goal_text)[0] ?? ""}`.slice(0, LIMITS.IEP_REASON_MAX));
    });
    return IepService.design(prismaClient, found.student_id, found.plan_id, principal);
  }

  // Removes a whole plan made by mistake. The SE teacher may while it is a draft, and nobody once evidence or a report exists.
  // The log keeps a note with the student, since the plan's own log goes with it. The design that comes back is the one of today.
  static async deletePlan(planId: string, query: IepDeletePlanQuery, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const found = await IepService.plan(planId);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    await serializable(async (tx) => {
      const plan = await IepService.planInTx(tx, planId);
      if (plan.version !== query.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (plan.closed_at !== null) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
      if (plan.readiness === IepReadiness.READY) throw new ResponseError(403, IepErrorMessage.PLAN_DELETE_DENIED);
      if (await IepService.hasActivity(tx, planId)) throw new ResponseError(409, IepErrorMessage.PLAN_HAS_ACTIVITY);
      const goals = await tx.iepGoal.count({ where: { plan_id: planId } });
      await tx.iepChange.updateMany({ where: { plan_id: planId }, data: { student_id: found.student_id } });
      await tx.iepChange.create({
        data: { student_id: found.student_id, action: IepAction.PLAN_DELETED, reason: `Deleted a plan with ${goals} ${goals === 1 ? "goal" : "goals"}`, changed_by_id: principal.user.id },
      });
      await tx.iepPlan.delete({ where: { id: planId } });
    });
    return IepService.get(found.student_id, principal);
  }

  // Weekly evidence or a report of the plan: what it cannot be taken away from.
  private static async hasActivity(db: Tx | typeof prismaClient, planId: string): Promise<boolean> {
    if ((await db.iepWeeklyEvidence.count({ where: { plan_id: planId } })) > 0) return true;
    return (await db.iepReport.count({ where: { plan_id: planId } })) > 0;
  }

  static async setReadiness(planId: string, request: IepReadinessRequest, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const found = await IepService.plan(planId);
    await IepAccessService.assertCanGuide(found.student_id, principal);
    await serializable(async (tx) => {
      // Only what the rule needs, one relation per level: a transaction has one connection.
      const plan = await tx.iepPlan.findUnique({
        where: { id: planId },
        select: {
          id: true,
          version: true,
          readiness: true,
          closed_at: true,
          goals: { select: { status: true, versions: { orderBy: { version: "desc" }, take: 1, select: { owners: { select: { id: true } } } } } },
        },
      });
      if (!plan) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
      if (plan.closed_at !== null) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
      if (plan.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (plan.readiness === request.readiness) return;
      if (request.readiness === IepReadiness.READY && !IepService.isReady(plan)) throw new ResponseError(409, IepErrorMessage.NOT_READY_YET);
      if (request.readiness === IepReadiness.READY && (await tx.iepPlanNote.count({ where: { plan_id: plan.id, resolved_at: null } })) > 0) throw new ResponseError(409, IepErrorMessage.PLAN_HAS_OPEN_NOTES);
      await tx.iepPlan.update({ where: { id: plan.id }, data: { readiness: request.readiness, version: { increment: 1 } } });
      await log(tx, plan.id, null, IepAction.READINESS_CHANGED, principal);
    });
    return IepService.design(prismaClient, found.student_id, planId, principal);
  }

  // At least one active goal that someone is responsible for.
  private static isReady(plan: { goals: { status: IepGoalStatus; versions: { owners: unknown[] }[] }[] }) {
    return plan.goals.some((goal) => goal.status === IepGoalStatus.ACTIVE && goal.versions[0]!.owners.length > 0);
  }

  // A plan is written, and its goals changed, only while it is a draft: once it is ready its goals stand, and once it is closed
  // nothing of it does change.
  private static assertOpen(plan: { readiness: IepReadiness; closed_at: Date | null }) {
    if (plan.closed_at !== null) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
    if (plan.readiness === IepReadiness.READY) throw new ResponseError(409, IepErrorMessage.PLAN_NOT_DRAFT);
  }

  private static async plan(planId: string): Promise<PlanLite> {
    const plan = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: planLite });
    if (!plan) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
    return plan;
  }

  private static async planInTx(tx: Tx, planId: string): Promise<PlanLite> {
    const plan = await tx.iepPlan.findUnique({ where: { id: planId }, select: planLite });
    if (!plan) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
    return plan;
  }

  private static async planOfGoal(goalId: string): Promise<{ student_id: string; plan_id: string }> {
    const goal = await prismaClient.iepGoal.findUnique({ where: { id: goalId }, select: { plan_id: true, plan: { select: { student_id: true } } } });
    if (!goal) throw new ResponseError(404, IepErrorMessage.GOAL_NOT_FOUND);
    return { student_id: goal.plan.student_id, plan_id: goal.plan_id };
  }

  private static createVersion(
    tx: Tx,
    goalId: string,
    version: number,
    request: Pick<IepGoalRequest, "goal_points" | "strategy_points" | "criteria_points">,
    owners: Owner[],
    principal: Actor,
  ) {
    return tx.iepGoalVersion.create({
      data: {
        goal_id: goalId,
        version,
        goal_text: joinPoints(request.goal_points),
        strategy_support: joinPoints(request.strategy_points),
        success_criteria: joinPoints(request.criteria_points),
        created_by_id: principal.user.id,
        owners: { create: owners.map((owner) => ({ member_person_id: owner.member_person_id, member_name: owner.member_name, member_email: owner.member_email })) },
      },
      include: goalVersionInclude,
    });
  }

  // The design of one plan of a student, or the empty design of a student with none.
  private static async design(db: typeof prismaClient, studentId: string, planId: string | null, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const [student, plan, notes] = await Promise.all([
      db.student.findUniqueOrThrow({ where: { id: studentId }, select: studentSelect }),
      planId ? db.iepPlan.findUnique({ where: { id: planId }, include: planInclude }) : Promise.resolve(null),
      planId
        ? db.iepPlanNote.findMany({ where: { plan_id: planId }, orderBy: { created_at: "asc" }, select: { id: true, goal_id: true, text: true, created_at: true, resolved_at: true, author: { select: { email: true } } } })
        : Promise.resolve([]),
    ]);
    const canManage = has(principal, Permission.IEP_MANAGE) && student.supports.length > 0 && (await IepAccessService.inReach(studentId, principal));
    const canWrite = await IepAccessService.canWrite(studentId, principal);
    const open = plan !== null && plan.closed_at === null && plan.readiness === IepReadiness.DRAFT;
    const canDeletePlan = plan !== null && open && canWrite && !(await IepService.hasActivity(db, plan.id));
    return {
      plan: plan ? toPlanInfo(plan) : null,
      student: {
        id: student.id,
        nis: student.nis,
        full_name: student.full_name,
        special_need_types: student.special_need_types,
        learning_support_summary: student.learning_support_summary,
        classroom_accommodations: student.classroom_accommodations,
        class: student.class,
      },
      plan_status: planStatusOf(plan),
      version: plan?.version ?? 0,
      goals: plan ? await IepService.goalsOf(db, plan, open && canWrite) : [],
      supports: student.supports.map(toPerson),
      // Writing the goals of a plan is for the SE teacher while it is a draft; making a plan, any day.
      can_write: canWrite && plan !== null && open,
      can_create_plan: canWrite,
      can_manage: canManage && (plan === null || plan.closed_at === null),
      can_delete_plan: canDeletePlan,
      notes: notes.map((note) => ({ id: note.id, goal_id: note.goal_id, text: note.text, author: note.author.email, created_at: note.created_at.toISOString(), resolved_at: note.resolved_at?.toISOString() ?? null })),
      open_note_count: notes.filter((note) => note.resolved_at === null).length,
    };
  }

  // The goals with whether each can be deleted: the caller may and no evidence was written against it. The same rules deleteGoal applies.
  private static async goalsOf(db: typeof prismaClient, plan: PlanRow, mayDelete: boolean): Promise<IepGoalResponse[]> {
    const withEvidence = mayDelete
      ? new Set((await db.iepEvidenceEntry.groupBy({ by: ["goal_id"], where: { goal_id: { in: plan.goals.map((goal) => goal.id) } } })).map((row) => row.goal_id))
      : new Set<string>();
    return plan.goals.map((goal) => toGoalResponse(goal, mayDelete && !withEvidence.has(goal.id)));
  }
}
