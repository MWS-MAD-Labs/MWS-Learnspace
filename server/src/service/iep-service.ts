import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepErrorMessage, IepQueue } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepAction, IepGoalReviewStatus, IepGoalStatus, IepReadiness, Prisma } from "../generated/prisma/client";
import { LIMITS } from "../constants/limits";
import { prismaClient } from "../lib/prisma";
import { goalNumberOf, goalNumbersOf } from "./iep-goal-number";
import { assertShortGoalOf, shortGoalNumbersOf } from "./iep-short-goal";
import type { AuthPrincipal } from "../model/auth-model";
import {
  outstandingOf,
  goalVersionInclude,
  planInclude,
  planStatusOf,
  toGoalResponse,
  toPerson,
  toPlanInfo,
  type IepPlanUnit,
  type IepDesignResponse,
  type IepGoalResponse,
  type IepPlanListResponse,
  type IepQueueCountsResponse,
  type IepStudentListResponse,
  type PlanRow,
  type VersionRow,
} from "../model/iep-model";
import { Permission } from "../permissions";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { evidenceStateOf } from "../model/iep-evidence-model";
import { IepWeekService } from "./iep-week-service";
import { planWeeksFrom } from "./iep-plan-weeks";
import { currentWeekOf, goalIsIn, weekIn, weekUnitsOf } from "./iep-week-goal-picked";
import { weekOfDay } from "../utils/iep-calendar";
import { joinPoints, splitPoints } from "../utils/iep-points";
import { serializable } from "../utils/iep-transaction";
import type {
  IepDeleteGoalQuery,
  IepGoalRequest,
  IepGoalVersionRequest,
  IepListQuery,
  IepReadinessRequest,
  IepReopenRequest,
} from "../validation/iep-validation";
import { IepAccessService } from "./iep-access-service";
import { IepProgramService } from "./iep-program-service";
import { IepCoverageService } from "./iep-coverage-service";
import { awaitingReportIds } from "./iep-report-review-service";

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
// What a goal holds beside its words: both are optional.
type Baseline = Partial<Pick<IepGoalRequest, "baseline_score" | "baseline_response">>;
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
    const waiting = await awaitingReportIds(principal);
    const queue = query.queue ?? IepQueue.ALL;
    const today = todayIn(SCHOOL_TIME_ZONE);
    const reach = await IepAccessService.reach(principal);
    const candidates = await prismaClient.student.findMany({
      where: { AND: [reach, ...(query.search ? [{ OR: [{ full_name: { contains: query.search, mode: "insensitive" as const } }, { nis: { contains: query.search, mode: "insensitive" as const } }] }] : []), ...(queue === IepQueue.REPORTS_TO_REVIEW ? [{ iep_reports: { some: { id: { in: waiting } } } }] : [])] },
      orderBy: [{ full_name: "asc" }, { id: "asc" }],
      select: { id: true, iep_plans: { select: { id: true, period_start: true, period_end: true, readiness: true, closed_at: true } } },
    });
    const ready = queue === IepQueue.READY_TO_MARK ? new Set(await IepService.readyToMarkPlanIds(principal)) : null;
    // In the list of plans to mark, a student shows the oldest plan that waits, whatever its week; elsewhere the plan of today.
    const waitingOf = (plans: typeof candidates[number]["iep_plans"]) => (ready ? plans.filter((plan) => ready.has(plan.id)) : []);
    const current = new Map(
      candidates.map((student) => {
        const waiting = waitingOf(student.iep_plans).sort((a, b) => a.period_start.getTime() - b.period_start.getTime());
        return [student.id, waiting[0] ?? currentPlanOf(student.iep_plans, today)] as const;
      }),
    );
    const waitingCount = new Map(candidates.map((student) => [student.id, waitingOf(student.iep_plans).length]));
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
    const calendar = await IepWeekService.calendar(prismaClient);
    const counts = await prismaClient.iepReport.groupBy({ by: ["student_id"], where: { student_id: { in: pageIds }, id: { in: waiting } }, _count: { _all: true } });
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
          plan: plan ? toPlanInfo(plan, calendar) : null,
          student: { id: student.id, nis: student.nis, full_name: student.full_name },
          class: student.class,
          plan_status: planStatusOf(plan),
          plan_version: plan?.version ?? 0,
          ready_to_mark: plan !== null && student.supports.length > 0 && IepService.markable(plan, openNotes.get(plan.id) ?? 0),
          ready_plan_count: waitingCount.get(id) ?? 0,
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
        closed_at: null,
        student: { AND: [await IepAccessService.reach(principal), { supports: { some: {} } }] },
        notes: { none: { resolved_at: null } },
        goals: { some: { status: IepGoalStatus.ACTIVE } },
        // A plan not ready yet, or one with a goal that waits for review.
        OR: [{ readiness: IepReadiness.DRAFT }, { goals: { some: { review_status: IepGoalReviewStatus.PENDING_REVIEW } } }],
      },
      select: { id: true, goals: { where: { status: IepGoalStatus.ACTIVE }, select: { status: true, versions: { orderBy: { version: "desc" }, take: 1, select: { owners: { select: { id: true } } } } } } },
    });
    return plans.filter((plan) => IepService.isReady(plan)).map((plan) => plan.id);
  }

  // How many students each list of the coordinator or the director holds.
  static async queueCounts(principal: AuthPrincipal): Promise<IepQueueCountsResponse> {
    const reach = await IepAccessService.reach(principal);
    const [all, reports, readyIds] = await Promise.all([
      prismaClient.student.count({ where: reach }),
      prismaClient.student.count({ where: { AND: [reach, { iep_reports: { some: { id: { in: await awaitingReportIds(principal) } } } }] } }),
      IepService.readyToMarkPlanIds(principal),
    ]);
    // Students, not plans: one with plans waiting in several weeks counts once.
    const readyStudents = readyIds.length === 0 ? 0 : await prismaClient.student.count({ where: { iep_plans: { some: { id: { in: readyIds } } } } });
    return { all, ready_to_mark: readyStudents, reports_to_review: reports, attention: readyStudents + reports > 0 };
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
      select: { ...planLite, _count: { select: { goals: true } }, reports: { select: { id: true, status: true, period_start: true } }, evidence: { select: { status: true, week_starting: true } } },
    });
    const calendar = await IepWeekService.calendar(prismaClient);
    return {
      items: rows.map((row) => {
        const units: IepPlanUnit[] = planWeeksFrom(row, calendar.weeks).map((unit) => ({
          week_starting: unit.start,
          week_number: weekOfDay(calendar.weeks, unit.start)?.week_number ?? 1,
          evidence_state: evidenceStateOf(row.evidence.find((item) => formatIsoDate(item.week_starting) === unit.start) ?? null),
          report: row.reports.filter((report) => formatIsoDate(report.period_start) === unit.start).map((report) => ({ id: report.id, status: report.status }))[0] ?? null,
        }));
        return { ...toPlanInfo(row, calendar), plan_status: planStatusOf(row), goal_count: row._count.goals, evidence_state: units[0]?.evidence_state ?? evidenceStateOf(null), report: units[0]?.report ?? null, units };
      }),
    };
  }

  // The design of the plan of today of a student, or the empty design of one who has none.
  static async get(studentId: string, principal: AuthPrincipal, week?: string): Promise<IepDesignResponse> {
    await IepAccessService.assertCanRead(studentId, principal);
    const plans = await prismaClient.iepPlan.findMany({ where: { student_id: studentId }, select: { id: true, period_start: true, period_end: true } });
    const plan = currentPlanOf(plans, todayIn(SCHOOL_TIME_ZONE));
    return IepService.design(prismaClient, studentId, plan?.id ?? null, principal, week);
  }

  static async getPlan(planId: string, principal: AuthPrincipal, week?: string): Promise<IepDesignResponse> {
    const plan = await IepService.plan(planId);
    await IepAccessService.assertCanRead(plan.student_id, principal);
    return IepService.design(prismaClient, plan.student_id, plan.id, principal, week);
  }

  // A plan the system prepared is a draft with no goal. The goals still active in the plan before it carry over once the SE
  // teacher has done the week before, and only into a plan nobody has touched: still a draft, open, and with no goal of its own.
  // Nothing is made of a student who has no SE teacher, or no goal active before. Returns whether goals were carried.
  static async fillFromPrevious(tx: Tx, planId: string, principal: Actor): Promise<boolean> {
    const plan = await tx.iepPlan.findUniqueOrThrow({ where: { id: planId }, select: { student_id: true, period_start: true, readiness: true, closed_at: true } });
    if (plan.readiness !== IepReadiness.DRAFT || plan.closed_at !== null) return false;
    if ((await tx.iepGoal.count({ where: { plan_id: planId } })) > 0) return false;
    // The last plan before it that had goals of its own, achieved or not: a goal achieved there is not carried again from an older plan.
    const before = await tx.iepPlan.findFirst({ where: { student_id: plan.student_id, period_start: { lt: plan.period_start }, goals: { some: {} } }, orderBy: { period_start: "desc" }, select: { id: true } });
    if (!before) return false;
    const copied = await IepService.goalsToCopy(tx, before.id);
    if (copied.length === 0) return false;
    const student = await tx.student.findUniqueOrThrow({ where: { id: plan.student_id }, select: studentSelect });
    if (student.supports.length === 0) return false;
    await tx.iepPlan.update({ where: { id: planId }, data: { copied_from_id: before.id, version: { increment: 1 } } });
    for (const { request, chainId } of copied) {
      // The copy is the same goal carried on: it points to the first goal of its chain.
      const created = await tx.iepGoal.create({ data: { plan_id: planId, origin_goal_id: chainId, introduced_week: plan.period_start } });
      await IepService.createVersion(tx, created.id, 1, request, student.supports, principal, plan.period_start);
      await log(tx, planId, created.id, IepAction.GOAL_ADDED, principal);
    }
    return true;
  }

  // The active goals of a plan with the words of their latest version, to start the next plan from.
  private static async goalsToCopy(tx: Tx, planId: string): Promise<{ request: IepGoalRequest; chainId: string }[]> {
    const goals = await tx.iepGoal.findMany({
      where: { plan_id: planId, status: IepGoalStatus.ACTIVE },
      orderBy: { created_at: "asc" },
      select: { id: true, origin_goal_id: true, versions: { orderBy: { version: "desc" }, take: 1, select: { goal_text: true, strategy_support: true, short_goal_id: true } } },
    });
    return goals.flatMap((goal) => {
      const version = goal.versions[0];
      return version
        ? [{ chainId: goal.origin_goal_id ?? goal.id, request: { goal_points: splitPoints(version.goal_text), strategy_points: splitPoints(version.strategy_support), short_goal_id: version.short_goal_id } }]
        : [];
    });
  }

  static addGoal(planId: string, request: IepGoalRequest, principal: AuthPrincipal): Promise<IepDesignResponse> {
    return IepService.addGoals(planId, [request], principal);
  }

  // Goals written together are all made or none: one that cannot be made leaves the plan as it was.
  static async addGoals(planId: string, requests: IepGoalRequest[], principal: AuthPrincipal): Promise<IepDesignResponse> {
    const plan = await IepService.plan(planId);
    await IepAccessService.assertCanWrite(plan.student_id, principal);
    await serializable(async (tx) => {
      const current = await IepService.planInTx(tx, planId);
      IepService.assertOpen(current);
      const student = await tx.student.findUniqueOrThrow({ where: { id: plan.student_id }, select: studentSelect });
      if (student.supports.length === 0) throw new ResponseError(400, IepErrorMessage.NO_SUPPORT_TEACHER);
      // Goals are written for a week of the plan, the current one unless one is named.
      const week = await IepService.weekOfWrite(current, requests[0]?.week_starting);
      await IepService.writeGoals(tx, planId, plan.student_id, requests, student.supports, principal, week);
    });
    return IepService.design(prismaClient, plan.student_id, planId, principal, requests[0]?.week_starting);
  }

  // The goals are made in the plan one after the other, and the plan moves on one version. The student has one SE teacher, and the goal is theirs
  // whoever writes it. Used for one student and for the plan written for many.
  static async writeGoals(tx: Tx, planId: string, studentId: string, requests: (Pick<IepGoalRequest, "goal_points" | "strategy_points" | "short_goal_id"> & Baseline)[], owners: Owner[], principal: Actor, week: string) {
    const ready = (await tx.iepPlan.findUniqueOrThrow({ where: { id: planId }, select: { readiness: true } })).readiness === IepReadiness.READY;
    for (const request of requests) {
      await assertShortGoalOf(tx, studentId, request.short_goal_id);
      // A goal written once the plan is ready waits for the coordinator; before that the coordinator approves them all when marking it ready.
      const goal = await tx.iepGoal.create({ data: { plan_id: planId, introduced_week: parseIsoDate(week), review_status: ready ? IepGoalReviewStatus.PENDING_REVIEW : IepGoalReviewStatus.DRAFT } });
      await IepService.createVersion(tx, goal.id, 1, request, owners, principal, parseIsoDate(week));
      await log(tx, planId, goal.id, IepAction.GOAL_ADDED, principal);
    }
    await tx.iepPlan.update({ where: { id: planId }, data: { version: { increment: 1 } } });
  }

  // The new words of a goal, for the edit of a group: a new version, as when one goal is revised.
  static async reviseWords(tx: Tx, goalId: string, version: number, request: Pick<IepGoalRequest, "goal_points" | "strategy_points" | "short_goal_id">, owners: Owner[], principal: Actor, week: string, planId: string) {
    await IepService.createVersion(tx, goalId, version + 1, request, owners, principal, parseIsoDate(week));
    await tx.iepGoal.update({ where: { id: goalId }, data: { lifecycle_version: { increment: 1 } } });
    await tx.iepPlan.update({ where: { id: planId }, data: { version: { increment: 1 } } });
    await log(tx, planId, goalId, IepAction.GOAL_REVISED, principal);
  }

  // A goal taken out of a plan for the edit of a group; one with weekly evidence stays.
  static async removeGoal(tx: Tx, goalId: string, planId: string, goalText: string, principal: Actor) {
    if ((await tx.iepEvidenceEntry.count({ where: { goal_id: goalId } })) > 0) throw new ResponseError(409, IepErrorMessage.GOAL_HAS_EVIDENCE);
    await tx.iepGoal.delete({ where: { id: goalId } });
    await tx.iepPlan.update({ where: { id: planId }, data: { version: { increment: 1 } } });
    await log(tx, planId, null, IepAction.GOAL_DELETED, principal, `Deleted: ${splitPoints(goalText)[0] ?? ""}`.slice(0, LIMITS.IEP_REASON_MAX));
  }

  static async reviseGoal(goalId: string, request: IepGoalVersionRequest, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const found = await IepService.planOfGoal(goalId);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    await serializable(async (tx) => {
      const goal = await tx.iepGoal.findUniqueOrThrow({ where: { id: goalId }, include: { versions: { select: { version: true }, orderBy: { version: "desc" }, take: 1 } } });
      const plan = await IepService.planInTx(tx, goal.plan_id);
      IepService.assertOpen(plan);
      // The new words are for a week of the plan, and a goal is revised only from the week it was written in.
      const week = await IepService.weekOfWrite(plan, request.week_starting);
      if (!goalIsIn(goal, plan, week)) throw new ResponseError(409, IepErrorMessage.GOAL_NOT_IN_WEEK);
      if (goal.lifecycle_version !== request.expected_lifecycle_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (goal.status !== IepGoalStatus.ACTIVE) throw new ResponseError(409, IepErrorMessage.GOAL_NOT_ACTIVE);
      const student = await tx.student.findUniqueOrThrow({ where: { id: found.student_id }, select: studentSelect });
      await assertShortGoalOf(tx, found.student_id, request.short_goal_id);
      await IepService.createVersion(tx, goalId, goal.versions[0]!.version + 1, request, student.supports, principal, parseIsoDate(week));
      // New words wait for the coordinator once the plan is ready, and always for a goal already approved, whose approved words stay in force meanwhile.
      const waits = plan.readiness === IepReadiness.READY || goal.review_status === IepGoalReviewStatus.APPROVED;
      await tx.iepGoal.update({ where: { id: goalId }, data: { lifecycle_version: { increment: 1 }, ...(waits ? { review_status: IepGoalReviewStatus.PENDING_REVIEW } : {}) } });
      await tx.iepPlan.update({ where: { id: goal.plan_id }, data: { version: { increment: 1 } } });
      await log(tx, goal.plan_id, goalId, IepAction.GOAL_REVISED, principal);
    });
    return IepService.design(prismaClient, found.student_id, found.plan_id, principal, request.week_starting);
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
      const goal = await tx.iepGoal.findUniqueOrThrow({ where: { id: goalId }, select: { plan_id: true, lifecycle_version: true, review_status: true } });
      if (goal.lifecycle_version !== query.expected_lifecycle_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      const plan = await IepService.planInTx(tx, goal.plan_id);
      if (plan.closed_at !== null) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
      // A goal the coordinator approved stands.
      if (goal.review_status === IepGoalReviewStatus.APPROVED) throw new ResponseError(403, IepErrorMessage.GOAL_DELETE_DENIED);
      if ((await tx.iepEvidenceEntry.count({ where: { goal_id: goalId } })) > 0) throw new ResponseError(409, IepErrorMessage.GOAL_HAS_EVIDENCE);
      const latest = await tx.iepGoalVersion.findFirstOrThrow({ where: { goal_id: goalId }, orderBy: { version: "desc" }, select: { goal_text: true } });
      await tx.iepGoal.delete({ where: { id: goalId } });
      await tx.iepPlan.update({ where: { id: goal.plan_id }, data: { version: { increment: 1 } } });
      await log(tx, goal.plan_id, null, IepAction.GOAL_DELETED, principal, `Deleted: ${splitPoints(latest.goal_text)[0] ?? ""}`.slice(0, LIMITS.IEP_REASON_MAX));
    });
    return IepService.design(prismaClient, found.student_id, found.plan_id, principal);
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
      if (request.readiness === IepReadiness.READY && !IepService.isReady(plan)) throw new ResponseError(400, IepErrorMessage.NOT_READY_YET);
      if (request.readiness === IepReadiness.READY && (await tx.iepPlanNote.count({ where: { plan_id: plan.id, resolved_at: null } })) > 0) throw new ResponseError(400, IepErrorMessage.PLAN_HAS_OPEN_NOTES);
      // Marking the plan ready approves the goals written so far.
      if (request.readiness === IepReadiness.READY) await tx.iepGoal.updateMany({ where: { plan_id: plan.id, review_status: { not: IepGoalReviewStatus.APPROVED } }, data: { review_status: IepGoalReviewStatus.APPROVED } });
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
  private static assertOpen(plan: { closed_at: Date | null }) {
    if (plan.closed_at !== null) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
  }

  // The week goals are written for: the one named, which must be a week of the plan, or the current one.
  static async weekOfWrite(plan: { period_start: Date; period_end: Date; weeks: number }, named: string | undefined): Promise<string> {
    if (named === undefined) return currentWeekOf(plan);
    if (!(await weekUnitsOf(plan)).some((unit) => unit.start === named)) throw new ResponseError(400, IepErrorMessage.EVIDENCE_WEEK_OUTSIDE_PLAN);
    return named;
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
    request: Pick<IepGoalRequest, "goal_points" | "strategy_points" | "short_goal_id"> & Baseline,
    owners: Owner[],
    principal: Actor,
    week: Date,
  ) {
    return tx.iepGoalVersion.create({
      data: {
        goal_id: goalId,
        version,
        week_starting: week,
        goal_text: joinPoints(request.goal_points),
        strategy_support: joinPoints(request.strategy_points),
        short_goal_id: request.short_goal_id,
        baseline_score: request.baseline_score ?? null,
        baseline_response: request.baseline_response ?? null,
        created_by_id: principal.user.id,
        owners: { create: owners.map((owner) => ({ member_person_id: owner.member_person_id, member_name: owner.member_name, member_email: owner.member_email })) },
      },
      include: goalVersionInclude,
    });
  }

  // The design of one plan of a student, or the empty design of a student with none.
  private static async design(db: typeof prismaClient, studentId: string, planId: string | null, principal: AuthPrincipal, named?: string): Promise<IepDesignResponse> {
    const [student, plan, notes] = await Promise.all([
      db.student.findUniqueOrThrow({ where: { id: studentId }, select: studentSelect }),
      planId ? db.iepPlan.findUnique({ where: { id: planId }, include: planInclude }) : Promise.resolve(null),
      planId
        ? db.iepPlanNote.findMany({ where: { plan_id: planId }, orderBy: { created_at: "asc" }, select: { id: true, goal_id: true, field: true, text: true, created_at: true, resolved_at: true, author: { select: { email: true } } } })
        : Promise.resolve([]),
    ]);
    const canManage = has(principal, Permission.IEP_MANAGE) && student.supports.length > 0 && (await IepAccessService.inReach(studentId, principal));
    const canWrite = await IepAccessService.canWrite(studentId, principal);
    const week = plan ? await weekIn(plan, named) : null;
    const open = plan !== null && plan.closed_at === null;
    return {
      plan: plan ? toPlanInfo(plan, await IepWeekService.calendar(db)) : null,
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
      goals: plan ? await IepService.goalsOf(db, { ...plan, goals: plan.goals.filter((goal) => goalIsIn(goal, plan, week!)) }, open && canWrite) : [],
      week: week ? { starting: week } : null,
      supports: student.supports.map(toPerson),
      // Writing the goals of a plan is for the SE teacher while it is a draft.
      can_write: canWrite && plan !== null && open,
      can_manage: canManage && (plan === null || plan.closed_at === null),
      notes: notes.map((note) => ({ id: note.id, goal_id: note.goal_id, field: note.field, text: note.text, author: note.author.email, created_at: note.created_at.toISOString(), resolved_at: note.resolved_at?.toISOString() ?? null })),
      open_note_count: notes.filter((note) => note.resolved_at === null).length,
      plan_iep_approved: await IepProgramService.approvedFor(studentId, week ?? todayIn(SCHOOL_TIME_ZONE)),
    };
  }

  // For each goal carried on from an earlier week, the versions of the goals of its chain before this plan, oldest first.
  private static async earlierVersions(db: typeof prismaClient, plan: PlanRow): Promise<Map<string, VersionRow[]>> {
    const chains = new Map(plan.goals.filter((goal) => goal.origin_goal_id !== null).map((goal) => [goal.id, goal.origin_goal_id!]));
    if (chains.size === 0) return new Map();
    const origins = [...new Set(chains.values())];
    const before = await db.iepGoal.findMany({
      where: { OR: [{ id: { in: origins } }, { origin_goal_id: { in: origins } }], plan: { period_start: { lt: plan.period_start } } },
      orderBy: [{ plan: { period_start: "asc" } }, { created_at: "asc" }],
      select: { id: true, origin_goal_id: true, versions: { orderBy: { version: "asc" }, include: goalVersionInclude } },
    });
    const found = new Map<string, VersionRow[]>();
    for (const [goalId, origin] of chains) found.set(goalId, before.filter((goal) => (goal.origin_goal_id ?? goal.id) === origin).flatMap((goal) => goal.versions));
    return found;
  }

  // The goals with whether each can be deleted: the caller may and no evidence was written against it. The same rules deleteGoal applies.
  private static async goalsOf(db: typeof prismaClient, plan: PlanRow, mayDelete: boolean): Promise<IepGoalResponse[]> {
    const withEvidence = mayDelete
      ? new Set((await db.iepEvidenceEntry.groupBy({ by: ["goal_id"], where: { goal_id: { in: plan.goals.map((goal) => goal.id) } } })).map((row) => row.goal_id))
      : new Set<string>();
    const earlier = await IepService.earlierVersions(db, plan);
    const numbers = await goalNumbersOf(db, plan.student_id);
    const shortGoals = await shortGoalNumbersOf(db, plan.student_id);
    return plan.goals.map((goal) => toGoalResponse(goal, goalNumberOf(numbers, goal), mayDelete && !withEvidence.has(goal.id), earlier.get(goal.id) ?? [], shortGoals));
  }
}
