import { IN_FORCE_ORDER } from "../utils/iep-goal-version";
import { AuthErrorMessage } from "../constants/auth";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepErrorMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepAction, IepEvidenceReview, IepEvidenceStatus, IepEvidenceVersionAction, IepGoalStatus, type Prisma } from "../generated/prisma/client";
import { mediaStorage } from "../lib/media-storage";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import {
  evidenceInclude,
  evidenceStateOf,
  toAttachmentResponse,
  toEntryResponse,
  toWeekItem,
  type EvidenceRow,
  type IepEvidenceResponse,
  type IepEvidenceVersionResponse,
  type IepEvidenceVersionSnapshot,
  type IepEvidenceWeeksResponse,
} from "../model/iep-evidence-model";
import { goalVersionInclude, toPerson } from "../model/iep-model";
import { Permission } from "../permissions";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import type {
  IepEvidenceDiscardQuery,
  IepEvidenceEntryRequest,
  IepEvidenceReopenRequest,
  IepEvidenceRestoreRequest,
  IepEvidenceSaveRequest,
  IepEvidenceSubmitRequest,
  IepEvidenceWeekQuery,
} from "../validation/iep-evidence-validation";
import { logger } from "../lib/logger";
import { IepAccessService } from "./iep-access-service";
import { IepProgramService } from "./iep-program-service";
import { IepReportAutomationService } from "./iep-report-automation-service";
import { IepCoverageService } from "./iep-coverage-service";
import { IepService } from "./iep-service";
import { IepWeekReviewerService } from "./iep-week-reviewer-service";
import { IepYearlyErrorMessage } from "../constants/iep-yearly";
import { planWeeksOf } from "./iep-plan-weeks";
import { goalIsIn, pickedGoalIds } from "./iep-week-goal-picked";
import { goalNumberOf, goalNumbersOf } from "./iep-goal-number";
import { shortGoalNumbersOf } from "./iep-short-goal";

type Tx = Prisma.TransactionClient;

const toVersionResponse = (row: { version_number: number; action: IepEvidenceVersionAction; snapshot: Prisma.JsonValue; created_at: Date; author: { email: string } }): IepEvidenceVersionResponse => {
  const snapshot = row.snapshot as unknown as IepEvidenceVersionSnapshot;
  return { version_number: row.version_number, action: row.action, author: row.author.email, created_at: row.created_at.toISOString(), entry_count: snapshot.entries.length, snapshot };
};

const has = (principal: AuthPrincipal, permission: Permission) => principal.user.permissions.includes(permission);

const studentSelect = { id: true, nis: true, full_name: true } as const;

const planWithGoals = {
  goals: {
    where: { status: IepGoalStatus.ACTIVE },
    orderBy: { created_at: "asc" },
    include: { versions: { orderBy: IN_FORCE_ORDER, take: 1, include: goalVersionInclude } },
  },
  student: { select: studentSelect },
} as const satisfies Prisma.IepPlanInclude;


// What a write needs of the plan: the active goals with their latest version and who owns it, one relation per level.
// A transaction has one connection, so it reads this and not planWithGoals, whose relations load side by side.
const planForWrite = {
  id: true,
  student_id: true,
  readiness: true,
  closed_at: true,
  period_start: true,
  weeks: true,
  goals: {
    where: { status: IepGoalStatus.ACTIVE },
    orderBy: { created_at: "asc" },
    select: {
      id: true,
      lifecycle_version: true,
      introduced_week: true,
      versions: { orderBy: IN_FORCE_ORDER, take: 1, select: { id: true, owners: { select: { member_person_id: true } } } },
    },
  },
} as const satisfies Prisma.IepPlanSelect;

type LeanGoal = Prisma.IepGoalGetPayload<{ select: (typeof planForWrite)["goals"]["select"] }>;

// Only the teacher responsible for a goal writes its evidence.
const canWriteGoal = (goal: LeanGoal, principal: AuthPrincipal) =>
  has(principal, Permission.IEP_WRITE) && goal.versions[0]!.owners.some((owner) => owner.member_person_id === principal.claims.sub);

// The goals of a week: those picked for it once the plan holds picked goals, else every goal written up to it.
function goalsOfWeek<P extends { period_start: Date; weeks: number; goals: LeanGoal[] }>(plan: P, week: string, picked: ReadonlySet<string> | null): LeanGoal[] {
  return plan.goals.filter((goal) => (picked ? picked.has(goal.id) : goalIsIn(goal, plan, week)));
}

// A week is one of the weeks of the plan: evidence is written for no other.
function unitsOf(plan: { period_start: Date; period_end: Date; weeks: number }) {
  return planWeeksOf(prismaClient, plan);
}

export async function assertPlanWeek(plan: { period_start: Date; period_end: Date; weeks: number }, week: string) {
  if (!(await unitsOf(plan)).some((unit) => unit.start === week)) throw new ResponseError(400, IepErrorMessage.EVIDENCE_WEEK_OUTSIDE_PLAN);
}

export function assertWeekStarted(week: string) {
  if (week > todayIn(SCHOOL_TIME_ZONE)) throw new ResponseError(400, IepErrorMessage.WEEK_IN_FUTURE);
}

// A week with no school day has nothing to write.
export async function assertSchoolWeek(plan: { period_start: Date; period_end: Date; weeks: number }, week: string) {
  const unit = (await unitsOf(plan)).find((entry) => entry.start === week)!;
  if ((await IepCoverageService.holidayNamesOf(unit)).length > 0) throw new ResponseError(400, IepErrorMessage.WEEK_NO_SCHOOL);
}

// Outside a transaction only: it reads several relations at once.
async function loadPlan(db: typeof prismaClient, planId: string) {
  const plan = await db.iepPlan.findUnique({ where: { id: planId }, include: planWithGoals });
  if (!plan) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
  return plan;
}

// For inside a transaction: the plan as little as a write needs. A response reads loadPlan after it.
export async function planForWriteIn(tx: Tx, planId: string) {
  const plan = await tx.iepPlan.findUnique({ where: { id: planId }, select: planForWrite });
  if (!plan) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
  return plan;
}

// For inside a transaction: the week with the goals of its entries, as little as a write needs.
export const evidenceForWrite = (tx: Tx, planId: string, week: string) =>
  tx.iepWeeklyEvidence.findUnique({
    where: { plan_id_week_starting: { plan_id: planId, week_starting: parseIsoDate(week) } },
    select: { id: true, version: true, status: true, review_status: true, entries: { select: { goal_id: true, achievement_confirmed: true } } },
  });


// Outside a transaction only, like loadPlan.
const findEvidence = (db: typeof prismaClient, planId: string, week: string) =>
  db.iepWeeklyEvidence.findUnique({ where: { plan_id_week_starting: { plan_id: planId, week_starting: parseIsoDate(week) } }, include: evidenceInclude });

// Checks every entry against the active goals and what the caller may write. Returns the goals by id.
function checkEntries(entries: IepEvidenceEntryRequest[], goals: LeanGoal[], principal: AuthPrincipal): Map<string, LeanGoal> {
  const byId = new Map(goals.map((goal) => [goal.id, goal]));
  for (const entry of entries) {
    const goal = byId.get(entry.goal_id);
    if (!goal) throw new ResponseError(400, IepErrorMessage.EVIDENCE_GOAL_UNKNOWN);
    if (!canWriteGoal(goal, principal)) throw new ResponseError(403, IepErrorMessage.EVIDENCE_GOAL_NOT_YOURS);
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
      author_id: principal.user.id,
    })),
  });
}

// The notes of the whole week, the same for every goal. A save of the week writes them as they are in the request.
const weekNotesOf = (request: { strengths: string; challenges: string; special_note: string | null; home_school_points: string[]; month_observation?: string; month_recommendations?: string[] }) => ({
  strengths: request.strengths,
  challenges: request.challenges,
  special_note: request.special_note,
  home_school_points: request.home_school_points,
  month_observation: request.month_observation,
  month_recommendations: request.month_recommendations,
});

// Keeps the week as it is now as the next version of it. It runs inside the transaction of the change, one query at a time.
export async function recordVersion(tx: Tx, evidenceId: string, action: IepEvidenceVersionAction, principal: AuthPrincipal) {
  const evidence = await tx.iepWeeklyEvidence.findUniqueOrThrow({ where: { id: evidenceId }, select: { strengths: true, challenges: true, special_note: true, home_school_points: true } });
  const entries = await tx.iepEvidenceEntry.findMany({
    where: { evidence_id: evidenceId },
    orderBy: { created_at: "asc" },
    select: { goal_id: true, goal_version_id: true, score: true, achievement_confirmed: true, strategy_support: true, response_outcome: true },
  });
  const versions = await tx.iepGoalVersion.findMany({ where: { id: { in: entries.map((entry) => entry.goal_version_id) } }, select: { id: true, goal_text: true } });
  const words = new Map(versions.map((version) => [version.id, version.goal_text]));
  const last = await tx.iepEvidenceVersion.findFirst({ where: { evidence_id: evidenceId }, orderBy: { version_number: "desc" }, select: { version_number: true } });
  const snapshot: IepEvidenceVersionSnapshot = {
    ...evidence,
    entries: entries.map((entry) => ({ goal_id: entry.goal_id, goal_text: words.get(entry.goal_version_id) ?? "", score: entry.score, achievement_confirmed: entry.achievement_confirmed, strategy_support: entry.strategy_support, response_outcome: entry.response_outcome })),
  };
  await tx.iepEvidenceVersion.create({ data: { evidence_id: evidenceId, version_number: (last?.version_number ?? 0) + 1, action, snapshot: snapshot as unknown as Prisma.InputJsonValue, author_id: principal.user.id } });
}

export const log = (tx: Tx, planId: string, evidenceId: string, goalId: string | null, action: IepAction, principal: AuthPrincipal, reason: string | null = null) =>
  tx.iepChange.create({ data: { plan_id: planId, evidence_id: evidenceId, goal_id: goalId, action, reason, changed_by_id: principal.user.id } });

export async function respond(planId: string, week: string, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
  const [plan, evidence] = await Promise.all([loadPlan(prismaClient, planId), findEvidence(prismaClient, planId, week)]);
  const holidayNames = await IepCoverageService.holidayNamesOf((await unitsOf(plan)).find((unit) => unit.start === week)!);
  const picked = await pickedGoalIds(prismaClient, planId, week);
  const last = (await unitsOf(plan)).find((unit) => unit.start === week)?.last ?? false;
  // Who decides matters only while the week waits for a decision.
  const waiting = evidence?.status === IepEvidenceStatus.SUBMITTED && evidence.review_status === IepEvidenceReview.IN_REVIEW;
  const reviewer = waiting ? (await IepWeekReviewerService.of([plan.student_id], principal)).get(plan.student_id) : undefined;
  return { ...toResponse(plan, week, evidence, principal, holidayNames, await goalNumbersOf(prismaClient, plan.student_id), await shortGoalNumbersOf(prismaClient, plan.student_id), picked, last), can_review: reviewer?.may ?? false, review_blocked: reviewer?.blocked ?? false };
}

function toResponse(plan: Awaited<ReturnType<typeof loadPlan>>, week: string, evidence: EvidenceRow | null, principal: AuthPrincipal, holidayNames: string[], numbers: ReadonlyMap<string, number>, shortNumbers: ReadonlyMap<string, string>, picked: ReadonlySet<string> | null, last: boolean): Omit<IepEvidenceResponse, "can_review" | "review_blocked"> {
  const goals = plan.goals.filter((goal) => (picked ? picked.has(goal.id) : goalIsIn(goal, plan, week)));
  const state = evidenceStateOf(evidence);
  const writable = goals.some((goal) => canWriteGoal(goal, principal));
  // A closed plan is written again only for a week the coordinator reopened.
  const open = plan.closed_at === null || state === "DRAFT";
  // A file is added or taken away while the week is a draft, by the teacher of the student.
  const canAttach = writable && open && state !== "SUBMITTED";
  return {
    plan_id: plan.id,
    student: { id: plan.student.id, nis: plan.student.nis, full_name: plan.student.full_name },
    week_starting: week,
    state,
    version: evidence?.version ?? 0,
    submitted_at: evidence?.submitted_at?.toISOString() ?? null,
    goals: goals.map((goal) => ({
      id: goal.id,
      number: goalNumberOf(numbers, goal),
      short_goal_number: shortNumbers.get(goal.versions[0]!.short_goal_id ?? "") ?? null,
      lifecycle_version: goal.lifecycle_version,
      goal_text: goal.versions[0]!.goal_text,
      strategy_support: goal.versions[0]!.strategy_support,
      owners: goal.versions[0]!.owners.map(toPerson),
      can_write: canWriteGoal(goal, principal),
    })),
    entries: (evidence?.entries ?? []).map(toEntryResponse),
    strengths: evidence?.strengths ?? "",
    challenges: evidence?.challenges ?? "",
    special_note: evidence?.special_note ?? null,
    home_school_points: evidence?.home_school_points ?? [],
    month_observation: evidence?.month_observation ?? "",
    month_recommendations: evidence?.month_recommendations ?? [],
    last_week_of_month: last,
    attachments: (evidence?.attachments ?? []).map((row) => toAttachmentResponse(row, canAttach)),
    no_school: holidayNames.length > 0,
    holiday_names: holidayNames,
    can_write: writable && open && state !== "SUBMITTED" && holidayNames.length === 0,
    can_manage: has(principal, Permission.IEP_MANAGE),
    review_status: evidence?.review_status ?? null,
    review_note: evidence?.review_note ?? null,
  };
}

// Weekly evidence: how each goal went in a week. A draft is written by the teachers responsible, then submitted; a
// submitted week is locked until a manager reopens it. A confirmed achievement turns its goal into achieved.
export class IepEvidenceService {
  // Every week of the plan with how it stands, and which of them have no school.
  static async weeks(planId: string, principal: AuthPrincipal): Promise<IepEvidenceWeeksResponse> {
    const plan = await IepEvidenceService.plan(planId);
    await IepAccessService.assertCanRead(plan.student_id, principal);
    const rows = await prismaClient.iepWeeklyEvidence.findMany({
      where: { plan_id: planId },
      select: { week_starting: true, status: true, version: true, submitted_at: true, _count: { select: { entries: true } } },
    });
    const byWeek = new Map(rows.map((row) => [formatIsoDate(row.week_starting), row]));
    const units = await unitsOf(plan);
    const items = units.map(({ start }) => {
      const row = byWeek.get(start);
      return row ? toWeekItem(row) : { week_starting: start, state: evidenceStateOf(null), version: 0, entry_count: 0, submitted_at: null };
    });
    return { items, no_school_weeks: await IepCoverageService.noSchoolWeeks(units) };
  }

  static async get(planId: string, query: IepEvidenceWeekQuery, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
    const plan = await IepEvidenceService.plan(planId);
    await IepAccessService.assertCanRead(plan.student_id, principal);
    await assertPlanWeek(plan, query.week_starting);
    return respond(planId, query.week_starting, principal);
  }

  static async save(planId: string, request: IepEvidenceSaveRequest, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
    const found = await IepEvidenceService.plan(planId);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    await IepProgramService.assertApprovedFor(found.student_id, request.week_starting);
    await assertPlanWeek(found, request.week_starting);
    assertWeekStarted(request.week_starting);
    await assertSchoolWeek(found, request.week_starting);
    await serializable(async (tx) => {
      const plan = await planForWriteIn(tx, planId);
      const picked = await pickedGoalIds(tx, planId, request.week_starting);
      const goals = goalsOfWeek(plan, request.week_starting, picked);
      if (picked && goals.length === 0) throw new ResponseError(400, IepYearlyErrorMessage.WEEK_HAS_NO_GOALS);
      if (!goals.some((goal) => canWriteGoal(goal, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
      if (picked && request.entries.some((entry) => !picked.has(entry.goal_id) && plan.goals.some((goal) => goal.id === entry.goal_id))) throw new ResponseError(400, IepYearlyErrorMessage.GOAL_NOT_PICKED);
      checkEntries(request.entries, goals, principal);
      const existing = await evidenceForWrite(tx, planId, request.week_starting);
      if (plan.closed_at !== null && !existing) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
      if ((existing?.version ?? 0) !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (existing?.status === IepEvidenceStatus.SUBMITTED) throw new ResponseError(409, IepErrorMessage.EVIDENCE_LOCKED);
      const evidence = existing
        ? await tx.iepWeeklyEvidence.update({ where: { id: existing.id }, data: { ...weekNotesOf(request), version: { increment: 1 } } })
        : await tx.iepWeeklyEvidence.create({ data: { student_id: plan.student_id, plan_id: planId, week_starting: parseIsoDate(request.week_starting), author_id: principal.user.id, ...weekNotesOf(request) } });
      await writeEntries(tx, evidence.id, request.entries, goals, principal);
      await recordVersion(tx, evidence.id, IepEvidenceVersionAction.SAVED, principal);
    });
    return respond(planId, request.week_starting, principal);
  }

  static async submit(planId: string, request: IepEvidenceSubmitRequest, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
    const found = await IepEvidenceService.plan(planId);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    await IepProgramService.assertApprovedFor(found.student_id, request.week_starting);
    await assertPlanWeek(found, request.week_starting);
    assertWeekStarted(request.week_starting);
    await assertSchoolWeek(found, request.week_starting);
    const now = new Date();
    await serializable(async (tx) => {
      const plan = await planForWriteIn(tx, planId);
      const picked = await pickedGoalIds(tx, planId, request.week_starting);
      const goals = goalsOfWeek(plan, request.week_starting, picked);
      if (picked && goals.length === 0) throw new ResponseError(400, IepYearlyErrorMessage.WEEK_HAS_NO_GOALS);
      if (!goals.some((goal) => canWriteGoal(goal, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
      if (picked && request.entries.some((entry) => !picked.has(entry.goal_id) && plan.goals.some((goal) => goal.id === entry.goal_id))) throw new ResponseError(400, IepYearlyErrorMessage.GOAL_NOT_PICKED);
      checkEntries(request.entries, goals, principal);
      const existing = await evidenceForWrite(tx, planId, request.week_starting);
      if (!existing) throw new ResponseError(404, IepErrorMessage.EVIDENCE_NOT_FOUND);
      if (existing.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (existing.status === IepEvidenceStatus.SUBMITTED) throw new ResponseError(409, IepErrorMessage.EVIDENCE_LOCKED);
      if ((await tx.iepAttachment.count({ where: { evidence_id: existing.id } })) < LIMITS.IEP_ATTACHMENTS_MIN) throw new ResponseError(409, IepErrorMessage.EVIDENCE_PHOTO_REQUIRED);
      // The last week of the month also asks for the observation and the recommendations of the month.
      if ((await unitsOf(found)).find((unit) => unit.start === request.week_starting)?.last) {
        const month = await tx.iepWeeklyEvidence.findUniqueOrThrow({ where: { id: existing.id }, select: { month_observation: true, month_recommendations: true } });
        if ((month.month_observation ?? "") === "" || month.month_recommendations.length === 0) throw new ResponseError(409, IepErrorMessage.MONTH_NOTES_REQUIRED);
      }
      await writeEntries(tx, existing.id, request.entries, goals, principal);
      if (picked && (await tx.iepEvidenceEntry.count({ where: { evidence_id: existing.id, goal_id: { in: [...picked] } } })) < picked.size) throw new ResponseError(400, IepYearlyErrorMessage.GOAL_UNSCORED);
      await tx.iepWeeklyEvidence.update({ where: { id: existing.id }, data: { ...weekNotesOf(request), status: IepEvidenceStatus.SUBMITTED, submitted_at: now, review_status: IepEvidenceReview.IN_REVIEW, review_note: null, reviewed_by: null, reviewed_at: null, version: { increment: 1 } } });
      await recordVersion(tx, existing.id, IepEvidenceVersionAction.SUBMITTED, principal);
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
      // The goals still active carry into the plan that follows when the week that ends this plan was submitted, if nobody has touched it.
      if ((await unitsOf(found)).at(-1)?.start === request.week_starting) {
        const next = await tx.iepPlan.findFirst({ where: { student_id: plan.student_id, period_start: { gt: plan.period_start } }, orderBy: { period_start: "asc" }, select: { id: true } });
        if (next) await IepService.fillFromPrevious(tx, next.id, principal);
      }
    });
    await IepEvidenceService.reportOf(planId, request.week_starting, principal);
    return respond(planId, request.week_starting, principal);
  }

  // The versions of a week, the newest first.
  static async versions(planId: string, query: IepEvidenceWeekQuery, principal: AuthPrincipal): Promise<{ items: IepEvidenceVersionResponse[] }> {
    const plan = await IepEvidenceService.plan(planId);
    await IepAccessService.assertCanRead(plan.student_id, principal);
    await assertPlanWeek(plan, query.week_starting);
    const evidence = await prismaClient.iepWeeklyEvidence.findUnique({ where: { plan_id_week_starting: { plan_id: planId, week_starting: parseIsoDate(query.week_starting) } }, select: { id: true } });
    if (!evidence) return { items: [] };
    const rows = await prismaClient.iepEvidenceVersion.findMany({ where: { evidence_id: evidence.id }, orderBy: { version_number: "desc" }, take: LIMITS.IEP_EVIDENCE_VERSIONS_MAX, include: { author: { select: { email: true } } } });
    return { items: rows.map(toVersionResponse) };
  }

  static async version(planId: string, number: number, query: IepEvidenceWeekQuery, principal: AuthPrincipal): Promise<IepEvidenceVersionResponse> {
    const plan = await IepEvidenceService.plan(planId);
    await IepAccessService.assertCanRead(plan.student_id, principal);
    await assertPlanWeek(plan, query.week_starting);
    const row = await prismaClient.iepEvidenceVersion.findFirst({
      where: { version_number: number, evidence: { plan_id: planId, week_starting: parseIsoDate(query.week_starting) } },
      include: { author: { select: { email: true } } },
    });
    if (!row) throw new ResponseError(404, IepErrorMessage.EVIDENCE_VERSION_NOT_FOUND);
    return toVersionResponse(row);
  }

  // Writes an older version of a draft week again as the newest one: its notes, and the entry of each goal that is still among the active
  // goals of the plan and that the caller writes. Nothing of the history is lost.
  static async restore(planId: string, number: number, request: IepEvidenceRestoreRequest, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
    const found = await IepEvidenceService.plan(planId);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    await IepProgramService.assertApprovedFor(found.student_id, request.week_starting);
    await assertPlanWeek(found, request.week_starting);
    await serializable(async (tx) => {
      const plan = await planForWriteIn(tx, planId);
      const picked = await pickedGoalIds(tx, planId, request.week_starting);
      if (!plan.goals.some((goal) => canWriteGoal(goal, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
      const existing = await evidenceForWrite(tx, planId, request.week_starting);
      if (!existing) throw new ResponseError(404, IepErrorMessage.EVIDENCE_NOT_FOUND);
      if (existing.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (existing.status === IepEvidenceStatus.SUBMITTED) throw new ResponseError(409, IepErrorMessage.EVIDENCE_LOCKED);
      const row = await tx.iepEvidenceVersion.findUnique({ where: { evidence_id_version_number: { evidence_id: existing.id, version_number: number } } });
      if (!row) throw new ResponseError(404, IepErrorMessage.EVIDENCE_VERSION_NOT_FOUND);
      const snapshot = row.snapshot as unknown as IepEvidenceVersionSnapshot;
      const byId = new Map(goalsOfWeek(plan, request.week_starting, picked).map((goal) => [goal.id, goal]));
      const entries: IepEvidenceEntryRequest[] = snapshot.entries.flatMap((item) => {
        const goal = byId.get(item.goal_id);
        if (!goal || !canWriteGoal(goal, principal)) return [];
        return [{ goal_id: item.goal_id, expected_goal_lifecycle_version: goal.lifecycle_version, score: item.score, achievement_confirmed: item.achievement_confirmed, strategy_support: item.strategy_support, response_outcome: item.response_outcome }];
      });
      await tx.iepWeeklyEvidence.update({ where: { id: existing.id }, data: { ...weekNotesOf(snapshot), version: { increment: 1 } } });
      await writeEntries(tx, existing.id, entries, plan.goals, principal);
      await recordVersion(tx, existing.id, IepEvidenceVersionAction.RESTORED, principal);
    });
    return respond(planId, request.week_starting, principal);
  }

  // Throws away a draft that was started by mistake. A submitted week is reopened instead, which keeps its trail.
  static async discard(planId: string, query: IepEvidenceDiscardQuery, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
    const found = await IepEvidenceService.plan(planId);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    let files: string[] = [];
    await serializable(async (tx) => {
      const plan = await planForWriteIn(tx, planId);
      if (!plan.goals.some((goal) => canWriteGoal(goal, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
      const existing = await evidenceForWrite(tx, planId, query.week_starting);
      if (!existing) throw new ResponseError(404, IepErrorMessage.EVIDENCE_NOT_FOUND);
      if (existing.version !== query.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (existing.status !== IepEvidenceStatus.DRAFT) throw new ResponseError(409, IepErrorMessage.EVIDENCE_NOT_DRAFT);
      // The files of a week thrown away go with it.
      files = (await tx.iepAttachment.findMany({ where: { evidence_id: existing.id }, select: { storage_key: true } })).map((row) => row.storage_key);
      await tx.iepWeeklyEvidence.delete({ where: { id: existing.id } });
      await tx.iepChange.create({ data: { plan_id: plan.id, action: IepAction.EVIDENCE_DISCARDED, reason: `Week of ${query.week_starting}`, changed_by_id: principal.user.id } });
    });
    await Promise.all(files.map((key) => mediaStorage.delete(key)));
    return respond(planId, query.week_starting, principal);
  }

  static async reopen(planId: string, request: IepEvidenceReopenRequest, principal: AuthPrincipal): Promise<IepEvidenceResponse> {
    const found = await IepEvidenceService.plan(planId);
    await IepAccessService.assertCanGuide(found.student_id, principal);
    const reviewer = (await IepWeekReviewerService.of([found.student_id], principal)).get(found.student_id);
    await serializable(async (tx) => {
      const plan = await planForWriteIn(tx, planId);
      const existing = await evidenceForWrite(tx, planId, request.week_starting);
      if (!existing) throw new ResponseError(404, IepErrorMessage.EVIDENCE_NOT_FOUND);
      // A week in review goes back only by the hand of its reviewers.
      if (existing.review_status === IepEvidenceReview.IN_REVIEW && !reviewer?.may) throw new ResponseError(403, reviewer?.own ? IepErrorMessage.WEEK_OWN_STUDENT : IepErrorMessage.WEEK_NOT_REVIEWER);
      if (existing.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (existing.status !== IepEvidenceStatus.SUBMITTED) throw new ResponseError(409, IepErrorMessage.EVIDENCE_NOT_SUBMITTED);
      const confirmed = existing.entries.filter((entry) => entry.achievement_confirmed).map((entry) => entry.goal_id);
      if (confirmed.length > 0 && (await tx.iepGoal.count({ where: { id: { in: confirmed }, status: IepGoalStatus.ACHIEVED } })) > 0) {
        throw new ResponseError(409, IepErrorMessage.EVIDENCE_REOPEN_ACHIEVED);
      }
      await tx.iepWeeklyEvidence.update({ where: { id: existing.id }, data: { status: IepEvidenceStatus.DRAFT, submitted_at: null, version: { increment: 1 } } });
      await log(tx, plan.id, existing.id, null, IepAction.EVIDENCE_REOPENED, principal, request.reason);
    });
    return respond(planId, request.week_starting, principal);
  }

  // The weekly report follows the week as soon as it is submitted; it is approved when the coordinator approves the results of the week. The week stays submitted even if the report cannot be built now:
  // the next submit or the hourly job builds it.
  private static async reportOf(planId: string, week: string, principal: AuthPrincipal): Promise<void> {
    try {
      await IepReportAutomationService.syncWeekly(planId, principal.user.id, week);
      const plan = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: { student_id: true } });
      if (plan) await IepReportAutomationService.syncStudent(plan.student_id);
    } catch (error) {
      logger.error("Weekly report failed", { plan_id: planId, error: String(error) });
    }
  }

  private static async plan(planId: string) {
    const plan = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true } });
    if (!plan) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
    return plan;
  }
}
