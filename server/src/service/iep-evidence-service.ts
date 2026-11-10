import { AuthErrorMessage } from "../constants/auth";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IEP_PICKER_WEEKS, IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepAction, IepEvidenceStatus, IepGoalStatus, IepReadiness, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import {
  evidenceInclude,
  evidenceStateOf,
  toEntryResponse,
  toWeekItem,
  type EvidenceRow,
  type IepEvidenceResponse,
  type IepEvidenceWeeksResponse,
} from "../model/iep-evidence-model";
import { goalVersionInclude, toPerson } from "../model/iep-model";
import { Permission } from "../permissions";
import { addDays, formatIsoDate, mondayOf, parseIsoDate, todayIn } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import type {
  IepEvidenceDiscardQuery,
  IepEvidenceEntryRequest,
  IepEvidenceReopenRequest,
  IepEvidenceSaveRequest,
  IepEvidenceSubmitRequest,
  IepEvidenceWeekQuery,
  IepEvidenceWeeksQuery,
} from "../validation/iep-evidence-validation";
import { IepAccessService } from "./iep-access-service";
import { IepCoverageService } from "./iep-coverage-service";

type Tx = Prisma.TransactionClient;

const has = (principal: AuthPrincipal, permission: Permission) => principal.user.permissions.includes(permission);

const studentSelect = { id: true, nis: true, full_name: true } as const;

const planWithGoals = {
  goals: {
    where: { status: IepGoalStatus.ACTIVE },
    orderBy: { created_at: "asc" },
    include: { versions: { orderBy: { version: "desc" }, take: 1, include: goalVersionInclude } },
  },
} as const satisfies Prisma.IepPlanInclude;


// What a write needs of the plan: the active goals with their latest version and who owns it, one relation per level.
// A transaction has one connection, so it reads this and not planWithGoals, whose relations load side by side.
const planForWrite = {
  id: true,
  readiness: true,
  goals: {
    where: { status: IepGoalStatus.ACTIVE },
    orderBy: { created_at: "asc" },
    select: {
      id: true,
      lifecycle_version: true,
      versions: { orderBy: { version: "desc" }, take: 1, select: { id: true, effective_from: true, effective_to: true, owners: { select: { member_person_id: true } } } },
    },
  },
} as const satisfies Prisma.IepPlanSelect;

type LeanGoal = Prisma.IepGoalGetPayload<{ select: (typeof planForWrite)["goals"]["select"] }>;

// A manager writes every goal of the unit's students; a teacher only the goals they are responsible for.
const canWriteGoal = (goal: LeanGoal, principal: AuthPrincipal) =>
  has(principal, Permission.IEP_MANAGE) || (has(principal, Permission.IEP_WRITE) && goal.versions[0]!.owners.some((owner) => owner.member_person_id === principal.claims.sub));

// A goal counts in a week when its period overlaps the week, Monday to Sunday.
function inEffect(goal: LeanGoal, week: string): boolean {
  const version = goal.versions[0]!;
  const ends = version.effective_to ? formatIsoDate(version.effective_to) : null;
  return formatIsoDate(version.effective_from) <= addDays(week, 6) && (ends === null || ends >= week);
}

function assertWeekStarted(week: string) {
  if (week > mondayOf(todayIn(SCHOOL_TIME_ZONE))) throw new ResponseError(400, IepErrorMessage.WEEK_IN_FUTURE);
}

// A week with no school day has nothing to write.
async function assertSchoolWeek(week: string) {
  if ((await IepCoverageService.holidayNamesOfWeek(week)).length > 0) throw new ResponseError(400, IepErrorMessage.WEEK_NO_SCHOOL);
}

// Outside a transaction only: it reads several relations at once.
async function loadStudent(db: typeof prismaClient, studentId: string) {
  const student = await db.student.findUnique({ where: { id: studentId }, select: { ...studentSelect, iep_plan: { include: planWithGoals } } });
  if (!student) throw new ResponseError(404, IepErrorMessage.STUDENT_NOT_FOUND);
  return student;
}

// For inside a transaction: the student's plan as little as a write needs. A response reads loadStudent after it.
async function studentForWrite(tx: Tx, studentId: string) {
  const student = await tx.student.findUnique({ where: { id: studentId }, select: { id: true, iep_plan: { select: planForWrite } } });
  if (!student) throw new ResponseError(404, IepErrorMessage.STUDENT_NOT_FOUND);
  return student;
}

// For inside a transaction: the week with the goals of its entries, as little as a write needs.
const evidenceForWrite = (tx: Tx, studentId: string, week: string) =>
  tx.iepWeeklyEvidence.findUnique({
    where: { student_id_week_starting: { student_id: studentId, week_starting: parseIsoDate(week) } },
    select: { id: true, version: true, status: true, entries: { select: { goal_id: true, achievement_confirmed: true } } },
  });

function assertReadyPlan(plan: { readiness: IepReadiness } | null) {
  if (plan === null || plan.readiness !== IepReadiness.READY) throw new ResponseError(409, IepErrorMessage.EVIDENCE_NEEDS_READY_PLAN);
}

// Outside a transaction only, like loadStudent.
const findEvidence = (db: typeof prismaClient, studentId: string, week: string) =>
  db.iepWeeklyEvidence.findUnique({ where: { student_id_week_starting: { student_id: studentId, week_starting: parseIsoDate(week) } }, include: evidenceInclude });

// Checks every entry against the active goals and what the caller may write. Returns the goals by id.
function checkEntries(entries: IepEvidenceEntryRequest[], goals: LeanGoal[], week: string, principal: AuthPrincipal): Map<string, LeanGoal> {
  const byId = new Map(goals.map((goal) => [goal.id, goal]));
  for (const entry of entries) {
    const goal = byId.get(entry.goal_id);
    if (!goal) throw new ResponseError(400, IepErrorMessage.EVIDENCE_GOAL_UNKNOWN);
    if (!canWriteGoal(goal, principal)) throw new ResponseError(403, IepErrorMessage.EVIDENCE_GOAL_NOT_YOURS);
    if (!inEffect(goal, week)) throw new ResponseError(400, IepErrorMessage.EVIDENCE_GOAL_OUT_OF_PERIOD);
    if (goal.lifecycle_version !== entry.expected_goal_lifecycle_version) throw new ResponseError(409, IepErrorMessage.EVIDENCE_GOAL_STALE);
  }
  return byId;
}

// Replaces the entries of the goals the caller may write. Entries of other teachers' goals stay as they are.
async function writeEntries(tx: Tx, evidenceId: string, entries: IepEvidenceEntryRequest[], goals: LeanGoal[], principal: AuthPrincipal) {
  const writable = goals.filter((goal) => canWriteGoal(goal, principal));
  await tx.iepEvidenceEntry.deleteMany({ where: { evidence_id: evidenceId, goal_id: { in: writable.map((goal) => goal.id) } } });
  const byId = new Map(goals.map((goal) => [goal.id, goal]));
  await tx.iepEvidenceEntry.createMany({
    data: entries.map((entry) => ({
      evidence_id: evidenceId,
      goal_id: entry.goal_id,
      goal_version_id: byId.get(entry.goal_id)!.versions[0]!.id,
      goal_lifecycle_version: entry.expected_goal_lifecycle_version,
      score: entry.score,
      achievement_confirmed: entry.achievement_confirmed,
      strategy_support: entry.strategy_support,
      response_outcome: entry.response_outcome,
      strengths: entry.strengths,
      support_needs: entry.support_needs,
      home_school_connection: entry.home_school_connection,
      activity: entry.activity,
      setting: entry.setting,
      frequency: entry.frequency,
      author_id: principal.user.id,
    })),
  });
}

const log = (tx: Tx, planId: string, evidenceId: string, goalId: string | null, action: IepAction, principal: AuthPrincipal, reason: string | null = null) =>
  tx.iepChange.create({ data: { plan_id: planId, evidence_id: evidenceId, goal_id: goalId, action, reason, changed_by_id: principal.user.id } });

async function respond(studentId: string, week: string, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
  const [student, evidence, holidayNames] = await Promise.all([loadStudent(prismaClient, studentId), findEvidence(prismaClient, studentId, week), IepCoverageService.holidayNamesOfWeek(week)]);
  return toResponse(student, week, evidence, principal, holidayNames);
}

function toResponse(student: Awaited<ReturnType<typeof loadStudent>>, week: string, evidence: EvidenceRow | null, principal: AuthPrincipal, holidayNames: string[]): IepEvidenceResponse {
  const goals = student.iep_plan?.goals ?? [];
  const state = evidenceStateOf(evidence);
  const writable = goals.some((goal) => canWriteGoal(goal, principal));
  return {
    student: { id: student.id, nis: student.nis, full_name: student.full_name },
    week_starting: week,
    state,
    version: evidence?.version ?? 0,
    submitted_at: evidence?.submitted_at?.toISOString() ?? null,
    goals: goals.map((goal) => ({
      id: goal.id,
      lifecycle_version: goal.lifecycle_version,
      goal_text: goal.versions[0]!.goal_text,
      strategy_support: goal.versions[0]!.strategy_support,
      success_criteria: goal.versions[0]!.success_criteria,
      owners: goal.versions[0]!.owners.map(toPerson),
      in_effect: inEffect(goal, week),
      can_write: canWriteGoal(goal, principal),
    })),
    entries: (evidence?.entries ?? []).map(toEntryResponse),
    no_school: holidayNames.length > 0,
    holiday_names: holidayNames,
    can_write: writable && state !== "SUBMITTED" && student.iep_plan?.readiness === IepReadiness.READY && holidayNames.length === 0,
    can_manage: has(principal, Permission.IEP_MANAGE),
  };
}

// Weekly evidence: how each goal went in a week. A draft is written by the teachers responsible, then submitted; a
// submitted week is locked until a manager reopens it. A confirmed achievement turns its goal into achieved.
export class IepEvidenceService {
  static async weeks(studentId: string, query: IepEvidenceWeeksQuery, principal: AuthPrincipal): Promise<IepEvidenceWeeksResponse> {
    await IepAccessService.assertCanRead(studentId, principal);
    const where = { student_id: studentId };
    const [rows, total] = await Promise.all([
      prismaClient.iepWeeklyEvidence.findMany({
        where,
        orderBy: { week_starting: "desc" },
        skip: (query.page - 1) * query.size,
        take: query.size,
        select: { week_starting: true, status: true, version: true, submitted_at: true, _count: { select: { entries: true } } },
      }),
      prismaClient.iepWeeklyEvidence.count({ where }),
    ]);
    const thisMonday = mondayOf(todayIn(SCHOOL_TIME_ZONE));
    const recent = Array.from({ length: IEP_PICKER_WEEKS }, (_, index) => addDays(thisMonday, -7 * index)).reverse();
    const noSchool = await IepCoverageService.noSchoolWeeks(recent);
    return { items: rows.map(toWeekItem), paging: { page: query.page, size: query.size, total, total_pages: Math.ceil(total / query.size) }, no_school_weeks: noSchool };
  }

  static async get(studentId: string, query: IepEvidenceWeekQuery, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
    await IepAccessService.assertCanRead(studentId, principal);
    return respond(studentId, query.week_starting, principal);
  }

  static async save(studentId: string, request: IepEvidenceSaveRequest, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
    await IepAccessService.assertCanWrite(studentId, principal);
    assertWeekStarted(request.week_starting);
    await assertSchoolWeek(request.week_starting);
    await serializable(async (tx) => {
      const student = await studentForWrite(tx, studentId);
      assertReadyPlan(student.iep_plan);
      const goals = student.iep_plan!.goals;
      if (!goals.some((goal) => canWriteGoal(goal, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
      checkEntries(request.entries, goals, request.week_starting, principal);
      const existing = await evidenceForWrite(tx, studentId, request.week_starting);
      if ((existing?.version ?? 0) !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (existing?.status === IepEvidenceStatus.SUBMITTED) throw new ResponseError(409, IepErrorMessage.EVIDENCE_LOCKED);
      const evidence = existing
        ? await tx.iepWeeklyEvidence.update({ where: { id: existing.id }, data: { version: { increment: 1 } } })
        : await tx.iepWeeklyEvidence.create({ data: { student_id: studentId, week_starting: parseIsoDate(request.week_starting), author_id: principal.user.id } });
      await writeEntries(tx, evidence.id, request.entries, goals, principal);
    });
    return respond(studentId, request.week_starting, principal);
  }

  static async submit(studentId: string, request: IepEvidenceSubmitRequest, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
    await IepAccessService.assertCanWrite(studentId, principal);
    assertWeekStarted(request.week_starting);
    await assertSchoolWeek(request.week_starting);
    const now = new Date();
    await serializable(async (tx) => {
      const student = await studentForWrite(tx, studentId);
      assertReadyPlan(student.iep_plan);
      const plan = student.iep_plan!;
      const goals = plan.goals;
      if (!goals.some((goal) => canWriteGoal(goal, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
      checkEntries(request.entries, goals, request.week_starting, principal);
      const existing = await evidenceForWrite(tx, studentId, request.week_starting);
      if (!existing) throw new ResponseError(404, IepErrorMessage.EVIDENCE_NOT_FOUND);
      if (existing.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (existing.status === IepEvidenceStatus.SUBMITTED) throw new ResponseError(409, IepErrorMessage.EVIDENCE_LOCKED);
      await writeEntries(tx, existing.id, request.entries, goals, principal);
      await tx.iepWeeklyEvidence.update({ where: { id: existing.id }, data: { status: IepEvidenceStatus.SUBMITTED, submitted_at: now, version: { increment: 1 } } });
      await log(tx, plan.id, existing.id, null, IepAction.EVIDENCE_SUBMITTED, principal);
      // Every confirmed achievement of the week counts, also the ones another teacher saved in the draft.
      const achieved = await tx.iepEvidenceEntry.findMany({ where: { evidence_id: existing.id, achievement_confirmed: true }, select: { goal_id: true, goal_lifecycle_version: true } });
      for (const entry of achieved) {
        const moved = await tx.iepGoal.updateMany({
          where: { id: entry.goal_id, status: IepGoalStatus.ACTIVE, lifecycle_version: entry.goal_lifecycle_version },
          data: { status: IepGoalStatus.ACHIEVED, lifecycle_version: { increment: 1 }, achieved_at: now },
        });
        if (moved.count === 0) throw new ResponseError(409, IepErrorMessage.EVIDENCE_GOAL_STALE);
        await log(tx, plan.id, existing.id, entry.goal_id, IepAction.GOAL_ACHIEVED, principal);
      }
      if (achieved.length > 0) await tx.iepPlan.update({ where: { id: plan.id }, data: { version: { increment: 1 } } });
    });
    return respond(studentId, request.week_starting, principal);
  }

  // Throws away a draft that was started by mistake. A submitted week is reopened instead, which keeps its trail.
  static async discard(studentId: string, query: IepEvidenceDiscardQuery, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
    await IepAccessService.assertCanWrite(studentId, principal);
    await serializable(async (tx) => {
      const student = await studentForWrite(tx, studentId);
      const plan = student.iep_plan;
      if (!plan || !plan.goals.some((goal) => canWriteGoal(goal, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
      const existing = await evidenceForWrite(tx, studentId, query.week_starting);
      if (!existing) throw new ResponseError(404, IepErrorMessage.EVIDENCE_NOT_FOUND);
      if (existing.version !== query.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (existing.status !== IepEvidenceStatus.DRAFT) throw new ResponseError(409, IepErrorMessage.EVIDENCE_NOT_DRAFT);
      await tx.iepWeeklyEvidence.delete({ where: { id: existing.id } });
      await tx.iepChange.create({ data: { plan_id: plan.id, action: IepAction.EVIDENCE_DISCARDED, reason: `Week of ${query.week_starting}`, changed_by_id: principal.user.id } });
    });
    return respond(studentId, query.week_starting, principal);
  }

  static async reopen(studentId: string, request: IepEvidenceReopenRequest, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
    await IepAccessService.assertCanWrite(studentId, principal);
    await serializable(async (tx) => {
      const student = await studentForWrite(tx, studentId);
      const existing = await evidenceForWrite(tx, studentId, request.week_starting);
      if (!existing) throw new ResponseError(404, IepErrorMessage.EVIDENCE_NOT_FOUND);
      if (existing.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (existing.status !== IepEvidenceStatus.SUBMITTED) throw new ResponseError(409, IepErrorMessage.EVIDENCE_NOT_SUBMITTED);
      const confirmed = existing.entries.filter((entry) => entry.achievement_confirmed).map((entry) => entry.goal_id);
      if (confirmed.length > 0 && (await tx.iepGoal.count({ where: { id: { in: confirmed }, status: IepGoalStatus.ACHIEVED } })) > 0) {
        throw new ResponseError(409, IepErrorMessage.EVIDENCE_REOPEN_ACHIEVED);
      }
      await tx.iepWeeklyEvidence.update({ where: { id: existing.id }, data: { status: IepEvidenceStatus.DRAFT, submitted_at: null, version: { increment: 1 } } });
      await log(tx, student.iep_plan!.id, existing.id, null, IepAction.EVIDENCE_REOPENED, principal, request.reason);
    });
    return respond(studentId, request.week_starting, principal);
  }
}
