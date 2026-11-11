import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepErrorMessage, IepPlanStatus, IepQueue } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import {
  IepAction,
  IepGoalStatus,
  IepReadiness,
  Prisma,
} from "../generated/prisma/client";
import { LIMITS } from "../constants/limits";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import {
  goalVersionInclude,
  outstandingOf,
  planInclude,
  type IepGoalResponse,
  type PlanRow,
  planStatusOf,
  toGoalResponse,
  toPerson,
  type IepDesignResponse,
  type IepQueueCountsResponse,
  type IepStudentListResponse,
} from "../model/iep-model";
import { Permission } from "../permissions";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { sameGoal } from "../utils/iep-goal";
import { joinPoints, splitPoints } from "../utils/iep-points";
import type {
  IepDeleteGoalQuery,
  IepDeletePlanQuery,
  IepGoalRequest,
  IepGoalVersionRequest,
  IepListQuery,
  IepReadinessRequest,
  IepReopenRequest,
} from "../validation/iep-validation";
import { serializable } from "../utils/iep-transaction";
import { IepAccessService } from "./iep-access-service";
import { IepCoverageService } from "./iep-coverage-service";
import { reviewStatusesOf } from "./iep-report-review-service";

const has = (principal: AuthPrincipal, permission: Permission) =>
  principal.user.permissions.includes(permission);

const studentSelect = {
  id: true,
  nis: true,
  full_name: true,
  special_need_types: true,
  learning_support_summary: true,
  classroom_accommodations: true,
  class: { select: { id: true, name: true } },
  supports: {
    select: { member_person_id: true, member_name: true, member_email: true },
    orderBy: { member_name: "asc" },
  },
} as const satisfies Prisma.StudentSelect;

type Tx = Prisma.TransactionClient;

const log = (
  tx: Tx,
  planId: string,
  goalId: string | null,
  action: IepAction,
  principal: AuthPrincipal,
  reason: string | null = null,
) =>
  tx.iepChange.create({
    data: {
      plan_id: planId,
      goal_id: goalId,
      action,
      reason,
      changed_by_id: principal.user.id,
    },
  });

// The IEP of each student a person may reach, and the IEP of one student with its goals and their versions.
export class IepService {
  static async list(
    query: IepListQuery,
    principal: AuthPrincipal,
  ): Promise<IepStudentListResponse> {
    const planWhere: Prisma.StudentWhereInput =
      query.plan_status === IepPlanStatus.NOT_STARTED
        ? { iep_plan: null }
        : query.plan_status
          ? {
              iep_plan: {
                readiness:
                  query.plan_status === IepPlanStatus.READY
                    ? IepReadiness.READY
                    : IepReadiness.DRAFT,
              },
            }
          : {};
    const waiting = reviewStatusesOf(principal);
    const queue = query.queue ?? IepQueue.ALL;
    const where: Prisma.StudentWhereInput = {
      AND: [
        await IepAccessService.reach(principal),
        planWhere,
        ...(queue === IepQueue.REPORTS_TO_REVIEW ? [{ iep_reports: { some: { status: { in: waiting } } } }] : []),
        ...(queue === IepQueue.READY_TO_MARK ? [{ id: { in: await IepService.readyToMarkIds(principal) } }] : []),
      ],
    };
    const [total, students] = await Promise.all([
      prismaClient.student.count({ where }),
      prismaClient.student.findMany({
        where,
        orderBy: [{ full_name: "asc" }, { id: "asc" }],
        skip: (query.page - 1) * query.size,
        take: query.size,
        select: { ...studentSelect, iep_plan: { include: planInclude } },
      }),
    ]);
    const counts = await prismaClient.iepReport.groupBy({
      by: ["student_id"],
      where: { student_id: { in: students.map((student) => student.id) }, status: { in: waiting } },
      _count: { _all: true },
    });
    const awaiting = new Map(counts.map((row) => [row.student_id, row._count._all]));
    const planIds = students.flatMap((student) => (student.iep_plan ? [student.iep_plan.id] : []));
    const openNotes = new Map(
      (await prismaClient.iepPlanNote.groupBy({ by: ["plan_id"], where: { plan_id: { in: planIds }, resolved_at: null }, _count: { _all: true } })).map((row) => [row.plan_id, row._count._all]),
    );
    const overdue = await IepService.overdueWeeks(students);
    return {
      items: students.map((student) => {
        const plan = student.iep_plan;
        const active =
          plan?.goals.filter((goal) => goal.status === IepGoalStatus.ACTIVE) ??
          [];
        const owners = [
          ...new Set(
            active.flatMap((goal) =>
              goal.versions[0]!.owners.map((owner) => owner.member_name),
            ),
          ),
        ].sort();
        return {
          student: {
            id: student.id,
            nis: student.nis,
            full_name: student.full_name,
          },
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
      paging: {
        page: query.page,
        size: query.size,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.size)),
      },
    };
  }

  // A draft that has an active goal someone is responsible for and no note left open: the coordinator can mark it ready.
  private static markable(plan: PlanRow, openNotes: number): boolean {
    return plan.readiness === IepReadiness.DRAFT && openNotes === 0 && IepService.isReady(plan);
  }

  // The students whose plan is ready to be marked ready, among those the coordinator reaches. Nobody else has such a list.
  private static async readyToMarkIds(principal: AuthPrincipal): Promise<string[]> {
    if (!has(principal, Permission.IEP_MANAGE)) return [];
    const plans = await prismaClient.iepPlan.findMany({
      where: {
        readiness: IepReadiness.DRAFT,
        student: { AND: [await IepAccessService.reach(principal), { supports: { some: {} } }] },
        notes: { none: { resolved_at: null } },
        goals: { some: { status: IepGoalStatus.ACTIVE } },
      },
      select: { student_id: true, goals: { where: { status: IepGoalStatus.ACTIVE }, select: { status: true, versions: { orderBy: { version: "desc" }, take: 1, select: { owners: { select: { id: true } } } } } } },
    });
    return plans.filter((plan) => IepService.isReady(plan)).map((plan) => plan.student_id);
  }

  // How many students each list of the coordinator or the director holds.
  static async queueCounts(principal: AuthPrincipal): Promise<IepQueueCountsResponse> {
    const reach = await IepAccessService.reach(principal);
    const [all, reports, ready] = await Promise.all([
      prismaClient.student.count({ where: reach }),
      prismaClient.student.count({ where: { AND: [reach, { iep_reports: { some: { status: { in: reviewStatusesOf(principal) } } } }] } }),
      IepService.readyToMarkIds(principal),
    ]);
    return { all, ready_to_mark: ready.length, reports_to_review: reports };
  }

  // For each ready student, the weeks still empty in the days of every period whose deadline for the notes has passed and
  // whose portal has not closed yet.
  private static async overdueWeeks(students: { id: string; iep_plan: { readiness: IepReadiness } | null }[]): Promise<Map<string, number>> {
    const today = parseIsoDate(todayIn(SCHOOL_TIME_ZONE));
    const late = await prismaClient.guardianAccessPeriod.findMany({
      where: { fill_deadline: { lt: today }, closes_on: { gte: today }, covers_from: { not: null }, covers_to: { not: null } },
      select: { covers_from: true, covers_to: true },
    });
    const overdue = new Map<string, number>();
    if (late.length === 0) return overdue;
    for (const student of students) {
      if (student.iep_plan?.readiness !== IepReadiness.READY) continue;
      let weeks = 0;
      for (const period of late) weeks += await IepCoverageService.owedWeeks(student.id, { start: formatIsoDate(period.covers_from!), end: formatIsoDate(period.covers_to!) });
      overdue.set(student.id, weeks);
    }
    return overdue;
  }

  static async get(
    studentId: string,
    principal: AuthPrincipal,
  ): Promise<IepDesignResponse> {
    await IepAccessService.assertCanRead(studentId, principal);
    return IepService.design(prismaClient, studentId, principal);
  }

  static async addGoal(
    studentId: string,
    request: IepGoalRequest,
    principal: AuthPrincipal,
  ): Promise<IepDesignResponse> {
    await IepAccessService.assertCanWrite(studentId, principal);
    await serializable(async (tx) => {
      const student = await tx.student.findUniqueOrThrow({
        where: { id: studentId },
        select: studentSelect,
      });
      if (student.supports.length === 0)
        throw new ResponseError(400, IepErrorMessage.NO_SUPPORT_TEACHER);
      // The student has one SE teacher, and the goal is theirs whoever writes it.
      const owners = student.supports;
      let plan = await tx.iepPlan.findUnique({
        where: { student_id: studentId },
      });
      if (plan) await IepService.assertNotDuplicate(tx, plan.id, null, request);
      if (!plan) {
        plan = await tx.iepPlan.create({ data: { student_id: studentId } });
        await log(tx, plan.id, null, IepAction.PLAN_CREATED, principal);
      } else {
        await tx.iepPlan.update({
          where: { id: plan.id },
          data: { version: { increment: 1 } },
        });
      }
      const goal = await tx.iepGoal.create({ data: { plan_id: plan.id } });
      await IepService.createVersion(
        tx,
        goal.id,
        1,
        request,
        owners,
        principal,
      );
      await log(tx, plan.id, goal.id, IepAction.GOAL_ADDED, principal);
    });
    return IepService.design(prismaClient, studentId, principal);
  }

  static async reviseGoal(
    goalId: string,
    request: IepGoalVersionRequest,
    principal: AuthPrincipal,
  ): Promise<IepDesignResponse> {
    const studentId = await IepService.studentOfGoal(goalId);
    await IepAccessService.assertCanWrite(studentId, principal);
    await serializable(async (tx) => {
      const goal = await tx.iepGoal.findUniqueOrThrow({
        where: { id: goalId },
        include: {
          versions: {
            select: { version: true },
            orderBy: { version: "desc" },
            take: 1,
          },
        },
      });
      if (goal.lifecycle_version !== request.expected_lifecycle_version)
        throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (goal.status !== IepGoalStatus.ACTIVE)
        throw new ResponseError(409, IepErrorMessage.GOAL_NOT_ACTIVE);
      const student = await tx.student.findUniqueOrThrow({
        where: { id: studentId },
        select: studentSelect,
      });
      const owners = student.supports;
      await IepService.assertNotDuplicate(tx, goal.plan_id, goalId, request);
      await IepService.createVersion(
        tx,
        goalId,
        goal.versions[0]!.version + 1,
        request,
        owners,
        principal,
      );
      await tx.iepGoal.update({
        where: { id: goalId },
        data: { lifecycle_version: { increment: 1 } },
      });
      await tx.iepPlan.update({
        where: { id: goal.plan_id },
        data: { version: { increment: 1 } },
      });
      await log(tx, goal.plan_id, goalId, IepAction.GOAL_REVISED, principal);
    });
    return IepService.design(prismaClient, studentId, principal);
  }

  // Only a manager reopens a goal that was achieved, with a reason that stays in the log.
  static async reopenGoal(
    goalId: string,
    request: IepReopenRequest,
    principal: AuthPrincipal,
  ): Promise<IepDesignResponse> {
    const studentId = await IepService.studentOfGoal(goalId);
    await IepAccessService.assertCanGuide(studentId, principal);
    await serializable(async (tx) => {
      const goal = await tx.iepGoal.findUniqueOrThrow({
        where: { id: goalId },
      });
      if (goal.lifecycle_version !== request.expected_lifecycle_version)
        throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (goal.status !== IepGoalStatus.ACHIEVED)
        throw new ResponseError(409, IepErrorMessage.GOAL_NOT_ACHIEVED);
      await tx.iepGoal.update({
        where: { id: goalId },
        data: {
          status: IepGoalStatus.ACTIVE,
          achieved_at: null,
          lifecycle_version: { increment: 1 },
        },
      });
      await tx.iepPlan.update({
        where: { id: goal.plan_id },
        data: { version: { increment: 1 } },
      });
      await log(
        tx,
        goal.plan_id,
        goalId,
        IepAction.GOAL_REOPENED,
        principal,
        request.reason,
      );
    });
    return IepService.design(prismaClient, studentId, principal);
  }

  // Removes a goal that was added by mistake: by the SE teacher while the plan is a draft (the coordinator puts it back to
  // draft first), only while no weekly evidence points to it, and never the last goal that keeps a ready IEP ready. The plan
  // keeps a note of it, since the goal's own history goes with it.
  static async deleteGoal(goalId: string, query: IepDeleteGoalQuery, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const studentId = await IepService.studentOfGoal(goalId);
    await IepAccessService.assertCanRead(studentId, principal);
    await IepAccessService.assertCanWrite(studentId, principal);
    await serializable(async (tx) => {
      const goal = await tx.iepGoal.findUniqueOrThrow({ where: { id: goalId }, select: { plan_id: true, status: true, lifecycle_version: true } });
      if (goal.lifecycle_version !== query.expected_lifecycle_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      const plan = await tx.iepPlan.findUniqueOrThrow({ where: { id: goal.plan_id }, select: { readiness: true } });
      if (plan.readiness === IepReadiness.READY) throw new ResponseError(403, IepErrorMessage.GOAL_DELETE_DENIED);
      if ((await tx.iepEvidenceEntry.count({ where: { goal_id: goalId } })) > 0) throw new ResponseError(409, IepErrorMessage.GOAL_HAS_EVIDENCE);
      const latest = await tx.iepGoalVersion.findFirstOrThrow({ where: { goal_id: goalId }, orderBy: { version: "desc" }, select: { goal_text: true } });
      await tx.iepGoal.delete({ where: { id: goalId } });
      await tx.iepPlan.update({ where: { id: goal.plan_id }, data: { version: { increment: 1 } } });
      await log(tx, goal.plan_id, null, IepAction.GOAL_DELETED, principal, `Deleted: ${splitPoints(latest.goal_text)[0] ?? ""}`.slice(0, LIMITS.IEP_REASON_MAX));
    });
    return IepService.design(prismaClient, studentId, principal);
  }

  // Removes a whole plan made by mistake. The SE teacher may while it is a draft, and nobody once evidence or a report exists. The log keeps a note with the student, since the plan's own log goes with it.
  static async deletePlan(studentId: string, query: IepDeletePlanQuery, principal: AuthPrincipal): Promise<IepDesignResponse> {
    await IepAccessService.assertCanWrite(studentId, principal);
    await serializable(async (tx) => {
      const plan = await tx.iepPlan.findUnique({ where: { student_id: studentId }, select: { id: true, version: true, readiness: true } });
      if (!plan) throw new ResponseError(404, IepErrorMessage.NO_PLAN);
      if (plan.version !== query.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (plan.readiness === IepReadiness.READY) throw new ResponseError(403, IepErrorMessage.PLAN_DELETE_DENIED);
      if (await IepService.hasActivity(tx, studentId)) throw new ResponseError(409, IepErrorMessage.PLAN_HAS_ACTIVITY);
      const goals = await tx.iepGoal.count({ where: { plan_id: plan.id } });
      await tx.iepChange.updateMany({ where: { plan_id: plan.id }, data: { student_id: studentId } });
      await tx.iepChange.create({
        data: { student_id: studentId, action: IepAction.PLAN_DELETED, reason: `Deleted a plan with ${goals} ${goals === 1 ? "goal" : "goals"}`, changed_by_id: principal.user.id },
      });
      await tx.iepPlan.delete({ where: { id: plan.id } });
    });
    return IepService.design(prismaClient, studentId, principal);
  }

  // Weekly evidence or a report of the student: what a plan cannot be taken away from.
  private static async hasActivity(db: Tx | typeof prismaClient, studentId: string): Promise<boolean> {
    if ((await db.iepWeeklyEvidence.count({ where: { student_id: studentId } })) > 0) return true;
    return (await db.iepReport.count({ where: { student_id: studentId } })) > 0;
  }

  static async setReadiness(
    studentId: string,
    request: IepReadinessRequest,
    principal: AuthPrincipal,
  ): Promise<IepDesignResponse> {
    await IepAccessService.assertCanGuide(studentId, principal);
    await serializable(async (tx) => {
      // Only what the rule needs, one relation per level: a transaction has one connection.
      const plan = await tx.iepPlan.findUnique({
        where: { student_id: studentId },
        select: {
          id: true,
          version: true,
          readiness: true,
          goals: { select: { status: true, versions: { orderBy: { version: "desc" }, take: 1, select: { owners: { select: { id: true } } } } } },
        },
      });
      if (!plan) throw new ResponseError(409, IepErrorMessage.NO_PLAN);
      if (plan.version !== request.expected_version)
        throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (plan.readiness === request.readiness) return;
      if (request.readiness === IepReadiness.READY && !IepService.isReady(plan))
        throw new ResponseError(409, IepErrorMessage.NOT_READY_YET);
      if (request.readiness === IepReadiness.READY && (await tx.iepPlanNote.count({ where: { plan_id: plan.id, resolved_at: null } })) > 0)
        throw new ResponseError(409, IepErrorMessage.PLAN_HAS_OPEN_NOTES);
      await tx.iepPlan.update({
        where: { id: plan.id },
        data: { readiness: request.readiness, version: { increment: 1 } },
      });
      await log(tx, plan.id, null, IepAction.READINESS_CHANGED, principal);
    });
    return IepService.design(prismaClient, studentId, principal);
  }

  // At least one active goal that someone is responsible for.
  private static isReady(plan: { goals: { status: IepGoalStatus; versions: { owners: unknown[] }[] }[] }) {
    return plan.goals.some(
      (goal) =>
        goal.status === IepGoalStatus.ACTIVE &&
        goal.versions[0]!.owners.length > 0,
    );
  }

  private static async studentOfGoal(goalId: string): Promise<string> {
    const goal = await prismaClient.iepGoal.findUnique({
      where: { id: goalId },
      select: { plan: { select: { student_id: true } } },
    });
    if (!goal) throw new ResponseError(404, IepErrorMessage.GOAL_NOT_FOUND);
    return goal.plan.student_id;
  }

  // A goal with the same words over days that overlap another active goal is refused: the one there is changed with New Version.
  private static async assertNotDuplicate(tx: Tx, planId: string, exceptGoalId: string | null, request: IepGoalRequest) {
    const others = await tx.iepGoal.findMany({
      where: { plan_id: planId, status: IepGoalStatus.ACTIVE, ...(exceptGoalId ? { id: { not: exceptGoalId } } : {}) },
      select: { versions: { orderBy: { version: "desc" }, take: 1, select: { goal_text: true, effective_from: true, effective_to: true } } },
    });
    const clash = others.some((other) => {
      const current = other.versions[0];
      // A goal from before every goal had an end runs on, so it overlaps every later day.
      return current !== undefined && sameGoal({ ...request, goal_points: request.goal_points }, { goal_points: splitPoints(current.goal_text), effective_from: formatIsoDate(current.effective_from), effective_to: current.effective_to ? formatIsoDate(current.effective_to) : "9999-12-31" });
    });
    if (clash) throw new ResponseError(400, IepErrorMessage.GOAL_DUPLICATE);
  }

  private static createVersion(
    tx: Tx,
    goalId: string,
    version: number,
    request: IepGoalRequest,
    owners: {
      member_person_id: string;
      member_name: string;
      member_email: string;
    }[],
    principal: AuthPrincipal,
  ) {
    return tx.iepGoalVersion.create({
      data: {
        goal_id: goalId,
        version,
        goal_text: joinPoints(request.goal_points),
        strategy_support: joinPoints(request.strategy_points),
        success_criteria: joinPoints(request.criteria_points),
        effective_from: parseIsoDate(request.effective_from),
        effective_to: parseIsoDate(request.effective_to),
        created_by_id: principal.user.id,
        owners: {
          create: owners.map((owner) => ({
            member_person_id: owner.member_person_id,
            member_name: owner.member_name,
            member_email: owner.member_email,
          })),
        },
      },
      include: goalVersionInclude,
    });
  }

  private static async design(
    db: typeof prismaClient,
    studentId: string,
    principal: AuthPrincipal,
  ): Promise<IepDesignResponse> {
    const [student, plan, notes] = await Promise.all([
      db.student.findUniqueOrThrow({
        where: { id: studentId },
        select: studentSelect,
      }),
      db.iepPlan.findUnique({
        where: { student_id: studentId },
        include: planInclude,
      }),
      db.iepPlanNote.findMany({ where: { plan: { student_id: studentId } }, orderBy: { created_at: "asc" }, select: { id: true, goal_id: true, text: true, created_at: true, resolved_at: true, author: { select: { email: true } } } }),
    ]);
    const canManage = has(principal, Permission.IEP_MANAGE) && student.supports.length > 0 && (await IepAccessService.inReach(studentId, principal));
    const canDeletePlan = plan !== null && (await IepService.mayDeletePlan(db, studentId, plan.readiness, principal));
    return {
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
      goals: plan ? await IepService.goalsOf(db, plan, await IepService.mayDeleteGoals(studentId, plan.readiness, principal)) : [],
      supports: student.supports.map(toPerson),
      can_write: await IepAccessService.canWrite(studentId, principal),
      can_manage: canManage,
      can_delete_plan: canDeletePlan,
      notes: notes.map((note) => ({ id: note.id, goal_id: note.goal_id, text: note.text, author: note.author.email, created_at: note.created_at.toISOString(), resolved_at: note.resolved_at?.toISOString() ?? null })),
      open_note_count: notes.filter((note) => note.resolved_at === null).length,
    };
  }

  // The rules deletePlan applies, for the button: who, in which state, and nothing written yet.
  private static async mayDeletePlan(db: typeof prismaClient, studentId: string, readiness: IepReadiness, principal: AuthPrincipal): Promise<boolean> {
    if (readiness === IepReadiness.READY || !(await IepAccessService.canWrite(studentId, principal))) return false;
    return !(await IepService.hasActivity(db, studentId));
  }

  // Who may delete a goal of this plan: the SE teacher while it is a draft. The same rule deleteGoal applies.
  private static async mayDeleteGoals(studentId: string, readiness: IepReadiness, principal: AuthPrincipal): Promise<boolean> {
    return readiness === IepReadiness.DRAFT && (await IepAccessService.canWrite(studentId, principal));
  }

  // The goals with whether each can be deleted: the caller may and no evidence was written against it. The same rules deleteGoal applies.
  private static async goalsOf(db: typeof prismaClient, plan: PlanRow, mayDelete: boolean): Promise<IepGoalResponse[]> {
    const withEvidence = mayDelete
      ? new Set((await db.iepEvidenceEntry.groupBy({ by: ["goal_id"], where: { goal_id: { in: plan.goals.map((goal) => goal.id) } } })).map((row) => row.goal_id))
      : new Set<string>();
    return plan.goals.map((goal) => toGoalResponse(goal, mayDelete && !withEvidence.has(goal.id)));
  }
}
