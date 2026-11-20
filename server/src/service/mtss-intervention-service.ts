import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { AuthErrorMessage } from "../constants/auth";
import { MtssErrorMessage } from "../constants/mtss";
import { CHECK_IN_BACKDATE_DAYS, CUSTOM_SCHEDULE_BACKDATE_DAYS, CUSTOM_SCHEDULE_MAX_WEEKS, FREQUENCY_DAYS, MAX_STRATEGIES_PER_INTERVENTION, TIER_RULES } from "../constants/mtss-tier";
import { ResponseError } from "../error/response-error";
import {
  MtssAction,
  MtssDirection,
  MtssInterventionStatus,
  MtssNextStep,
  MtssOutcome,
  MtssProgressMode,
  MtssSafetyOutcome,
  Prisma,
  type MtssSignal,
  type MtssTier,
} from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { Permission } from "../permissions";
import type { MtssCheckInResponse, MtssInterventionChange, MtssInterventionOptions, MtssInterventionResponse, MtssPaging } from "../model/mtss-model";
import { pagingOf } from "../model/mtss-model";
import { addDays, daysBetween, formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import { openToAssignments, type AssignmentFacts, type FocusAreaRule } from "../utils/mtss-focus-area";
import { criterionMet, type DoneCheckIn } from "../utils/mtss-progress";
import { safetyOutcome } from "../utils/mtss-safety";
import type {
  MtssCheckInRequest,
  MtssCheckInUpdateRequest,
  MtssInterventionEndRequest,
  MtssInterventionOptionsQuery,
  MtssInterventionOwnerRequest,
  MtssInterventionPauseRequest,
  MtssInterventionQuery,
  MtssInterventionRequest,
  MtssInterventionResumeRequest,
  MtssInterventionUpdateRequest,
} from "../validation/mtss-validation";
import { ClassAccessService } from "./class-access-service";
import { MtssAccessService } from "./mtss-access-service";
import { MtssFocusAreaService } from "./mtss-focus-area-service";

const OPEN: MtssInterventionStatus[] = [MtssInterventionStatus.ACTIVE, MtssInterventionStatus.PAUSED];
const person = { select: { central_person_id: true, full_name: true, email: true } } as const;

const include = {
  student: {
    select: {
      id: true,
      nis: true,
      full_name: true,
      gender: true,
      grade: { select: { id: true, name: true } },
      supports: { select: { member_person_id: true, member_name: true }, orderBy: [{ member_name: "asc" }, { member_person_id: "asc" }] },
    },
  },
  focus_area: { select: { id: true, name: true, rules: true } },
  owner: person,
  strategies: { select: { strategy: { select: { id: true, name: true, overview: true, duration_minutes: true, group_friendly: true } } } },
  check_ins: { select: { date: true, performed: true, value: true, signal: true }, orderBy: { date: "asc" } },
  safety_screens: { orderBy: { completed_at: "desc" }, take: 1, select: { outcome: true, pathway_reference: true, completed_at: true } },
} satisfies Prisma.MtssInterventionInclude;
type Row = Prisma.MtssInterventionGetPayload<{ include: typeof include }>;

const ref = (user: { central_person_id: string; full_name: string | null; email: string }) => ({ person_id: user.central_person_id, name: user.full_name ?? user.email });
const isoOf = (date: Date) => formatIsoDate(date);
const num = (value: Prisma.Decimal | null) => (value === null ? null : Number(value));

// Who is asking, and what they teach and support, read once for a request.
type Viewer = {
  userId: string;
  isManager: boolean;
  canWrite: boolean;
  supported: Set<string>;
  assignments: Map<string, AssignmentFacts[]>;
};

async function viewerOf(principal: AuthPrincipal): Promise<Viewer> {
  const personId = principal.claims.sub;
  const [assignments, supports] = await Promise.all([
    prismaClient.teachingAssignment.findMany({ where: { member_person_id: personId }, select: { class_id: true, role: true, member_job_position: true, subject: { select: { name_key: true } } } }),
    prismaClient.studentSupport.findMany({ where: { member_person_id: personId }, select: { student_id: true } }),
  ]);
  const byClass = new Map<string, AssignmentFacts[]>();
  for (const row of assignments) {
    byClass.set(row.class_id, [...(byClass.get(row.class_id) ?? []), { role: row.role, subject_key: row.subject?.name_key ?? null, job_position: row.member_job_position }]);
  }
  return {
    userId: principal.user.id,
    isManager: MtssAccessService.isManager(principal),
    canWrite: MtssAccessService.canWriteCases(principal),
    supported: new Set(supports.map((row) => row.student_id)),
    assignments: byClass,
  };
}

const toRules = (rules: { subject_key: string | null; job_position_key: string | null; role: FocusAreaRule["role"] }[]): FocusAreaRule[] =>
  rules.map((rule) => ({ subject_key: rule.subject_key, job_position_key: rule.job_position_key, role: rule.role }));

// A manager, a special education teacher who supports the student, or a teacher whose assignment in the class fits a rule of the area.
const mayWorkOn = (viewer: Viewer, studentId: string, classId: string, rules: FocusAreaRule[]) =>
  viewer.canWrite && (viewer.isManager || viewer.supported.has(studentId) || openToAssignments(rules, viewer.assignments.get(classId) ?? []));

const today = () => todayIn(SCHOOL_TIME_ZONE);

function toResponse(row: Row, viewer: Viewer, classes: Map<string, string>, history?: MtssInterventionChange[]): MtssInterventionResponse {
  const done: DoneCheckIn[] = row.check_ins.filter((entry) => entry.performed).map((entry) => ({ date: isoOf(entry.date), value: num(entry.value), signal: entry.signal }));
  const last = done.at(-1);
  const target = num(row.target_value);
  const lastAny = row.check_ins.at(-1);
  const owner = row.owner_id === viewer.userId;
  const mayManage = row.status !== MtssInterventionStatus.COMPLETED && viewer.canWrite && (owner || viewer.isManager);
  const screen = row.safety_screens[0];
  const quantitative = row.mode === MtssProgressMode.QUANTITATIVE;
  return {
    id: row.id,
    student: {
      id: row.student.id,
      nis: row.student.nis,
      full_name: row.student.full_name,
      gender: row.student.gender,
      grade: row.student.grade,
      se_teachers: row.student.supports.map((support) => ({ person_id: support.member_person_id, name: support.member_name })),
    },
    class: classes.has(row.class_id) ? { id: row.class_id, name: classes.get(row.class_id)! } : null,
    focus_area: { id: row.focus_area.id, name: row.focus_area.name },
    tier: row.tier,
    status: row.status,
    owner: ref(row.owner),
    goal: { template_id: row.goal_template_id, title: row.goal_title, mode: row.mode, unit: row.unit, direction: row.direction },
    baseline: { value: num(row.baseline_value), signal: row.baseline_signal },
    target_value: target,
    criterion: row.criterion,
    frequency: row.frequency,
    duration_weeks: row.duration_weeks,
    started_on: isoOf(row.started_on),
    review_on: isoOf(row.review_on),
    strategies: row.strategies.map((link) => link.strategy).sort((a, b) => a.name.localeCompare(b.name)),
    safety: screen ? { outcome: screen.outcome, pathway_reference: screen.pathway_reference, completed_at: screen.completed_at.toISOString() } : null,
    pause_reason: row.pause_reason,
    outcome: row.outcome,
    next_step: row.next_step,
    completed_at: row.completed_at?.toISOString() ?? null,
    progress: {
      baseline: quantitative ? num(row.baseline_value) : row.baseline_signal,
      latest: last ? (quantitative ? last.value : last.signal) : null,
      target,
      unit: row.unit,
      direction: row.direction,
    },
    check_ins_done: done.length,
    criterion_met: criterionMet(row.criterion, row.direction, target, done),
    next_check_in_due: row.status === MtssInterventionStatus.ACTIVE ? addDays(scheduleFrom(row, lastAny ? isoOf(lastAny.date) : null), FREQUENCY_DAYS[row.frequency]) : null,
    resumed_on: row.resumed_on ? isoOf(row.resumed_on) : null,
    can_check_in: row.status === MtssInterventionStatus.ACTIVE && (owner ? viewer.canWrite : mayWorkOn(viewer, row.student_id, row.class_id, toRules(row.focus_area.rules))),
    can_edit: mayManage,
    can_end: mayManage,
    version: row.version,
    ...(history ? { history } : {}),
  };
}

// The day the next check-in counts from: the last check-in, the start, or the day it was resumed, whichever is latest. A pause is
// not a late check-in, so the days of a pause do not make the next one overdue.
const scheduleFrom = (row: { started_on: Date; resumed_on: Date | null }, lastCheckIn: string | null) =>
  [isoOf(row.started_on), row.resumed_on ? isoOf(row.resumed_on) : null, lastCheckIn].filter((day): day is string => day !== null).sort().at(-1)!;

async function classNames(ids: string[]) {
  const rows = await prismaClient.class.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  return new Map(rows.map((row) => [row.id, row.name]));
}

// The student has to be one the person may list in the class of the intervention.
async function assertCanRead(row: { class_id: string; student_id: string }, principal: AuthPrincipal) {
  const scope = await ClassAccessService.rosterScope(row.class_id, principal);
  if ((await prismaClient.student.count({ where: { AND: [scope, { id: row.student_id }] } })) === 0) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
}

async function load(id: string) {
  const row = await prismaClient.mtssIntervention.findUnique({ where: { id }, include });
  if (!row) throw new ResponseError(404, MtssErrorMessage.INTERVENTION_NOT_FOUND);
  return row;
}

// What was done to an intervention, newest first, from the changes that were written as it happened.
async function historyOf(interventionId: string): Promise<MtssInterventionChange[]> {
  const rows = await prismaClient.mtssChange.findMany({ where: { intervention_id: interventionId }, include: { changed_by: person }, orderBy: { created_at: "desc" } });
  return rows.map((row) => ({ action: row.action, at: row.created_at.toISOString(), by: ref(row.changed_by), reason: row.reason }));
}

const log = (tx: Prisma.TransactionClient, interventionId: string, action: MtssAction, userId: string, reason?: string) =>
  tx.mtssChange.create({ data: { intervention_id: interventionId, action, changed_by_id: userId, reason: reason ?? null } });

type Measure = { baseline_value: number | null; target_value: number | null; baseline_signal: MtssSignal | null };

// The baseline and the target of a goal: numbers for a number goal, a level for an observation goal; required by the tier or left
// out, never half of them.
function assertMeasure(tier: MtssTier, mode: MtssProgressMode, direction: MtssDirection | null, measure: Measure) {
  const needed = TIER_RULES[tier].needsMeasure;
  if (mode === MtssProgressMode.QUANTITATIVE) {
    if (measure.baseline_signal !== null) throw new ResponseError(400, MtssErrorMessage.MEASURE_NOT_FOR_MODE);
    const { baseline_value: baseline, target_value: target } = measure;
    if ((baseline === null) !== (target === null)) throw new ResponseError(400, MtssErrorMessage.MEASURE_HALF);
    if (baseline === null || target === null) {
      if (needed) throw new ResponseError(400, MtssErrorMessage.MEASURE_REQUIRED);
      return;
    }
    const better = direction === MtssDirection.LOWER_IS_BETTER ? target < baseline : target > baseline;
    if (!better) throw new ResponseError(400, MtssErrorMessage.TARGET_WRONG_SIDE);
    return;
  }
  if (measure.baseline_value !== null || measure.target_value !== null) throw new ResponseError(400, MtssErrorMessage.MEASURE_NOT_FOR_MODE);
  if (needed && measure.baseline_signal === null) throw new ResponseError(400, MtssErrorMessage.MEASURE_REQUIRED);
}

// Each strategy has to be in use and fit the tier and the focus area (or be one of a universal area).
async function assertStrategies(db: Prisma.TransactionClient | typeof prismaClient, ids: string[], tier: MtssTier, focusAreaId: string) {
  const rule = TIER_RULES[tier];
  if (ids.length < rule.minStrategies || ids.length > MAX_STRATEGIES_PER_INTERVENTION) throw new ResponseError(400, MtssErrorMessage.STRATEGY_COUNT);
  if (ids.length === 0) return;
  const rows = await db.mtssStrategy.findMany({ where: { id: { in: ids } }, select: { is_active: true, tiers: true, focus_areas: { select: { focus_area: { select: { id: true, is_universal: true } } } } } });
  const fits = (row: (typeof rows)[number]) => row.is_active && row.tiers.includes(tier) && row.focus_areas.some((link) => link.focus_area.id === focusAreaId || link.focus_area.is_universal);
  if (rows.length !== ids.length || !rows.every(fits)) throw new ResponseError(400, MtssErrorMessage.STRATEGY_NOT_FITTING);
}

// What a check-in says has to fit the mode of the goal: done with a value or a level and a focus, or not done with a reason.
function assertCheckInFits(mode: MtssProgressMode, fields: Pick<MtssCheckInRequest, "performed" | "skip_reason" | "value" | "signal" | "weekly_focus">) {
  if (!fields.performed) {
    if (fields.skip_reason === null) throw new ResponseError(400, MtssErrorMessage.CHECK_IN_SKIP_REASON);
    if (fields.value !== null || fields.signal !== null) throw new ResponseError(400, MtssErrorMessage.CHECK_IN_MEASURE);
    if (fields.weekly_focus !== null) throw new ResponseError(400, MtssErrorMessage.CHECK_IN_FOCUS);
    return;
  }
  if (fields.skip_reason !== null) throw new ResponseError(400, MtssErrorMessage.CHECK_IN_SKIP_REASON);
  if (fields.weekly_focus === null) throw new ResponseError(400, MtssErrorMessage.CHECK_IN_FOCUS);
  const quantitative = mode === MtssProgressMode.QUANTITATIVE;
  const fits = quantitative ? fields.value !== null && fields.signal === null : fields.signal !== null && fields.value === null;
  if (!fits) throw new ResponseError(400, MtssErrorMessage.CHECK_IN_MEASURE);
}

// The next owner has to be able to work on the intervention: a manager, a teacher who supports the student, or one whose
// assignment in the class opens the focus area. Otherwise the owner could not even see it.
async function assertOwnerCanWorkOn(row: Row, personId: string) {
  const [user, assignments, supported] = await Promise.all([
    prismaClient.user.findUnique({ where: { central_person_id: personId }, select: { permissions: true } }),
    prismaClient.teachingAssignment.findMany({ where: { class_id: row.class_id, member_person_id: personId }, select: { role: true, member_job_position: true, subject: { select: { name_key: true } } } }),
    prismaClient.studentSupport.count({ where: { student_id: row.student_id, member_person_id: personId } }),
  ]);
  const manager = user?.permissions.includes(Permission.MTSS_MANAGE) ?? false;
  const facts: AssignmentFacts[] = assignments.map((entry) => ({ role: entry.role, subject_key: entry.subject?.name_key ?? null, job_position: entry.member_job_position }));
  if (!manager && supported === 0 && !openToAssignments(toRules(row.focus_area.rules), facts)) throw new ResponseError(400, MtssErrorMessage.OWNER_CANNOT_WORK_ON);
}

// An intervention for one student and one focus area. Teachers make them for the areas their assignments open, one at a time.
export class MtssInterventionService {
  // The focus areas the person may make an intervention for in a class, and the areas each student already has one for.
  static async options(query: MtssInterventionOptionsQuery, principal: AuthPrincipal): Promise<MtssInterventionOptions> {
    const areas = await MtssFocusAreaService.allowedFor({ class_id: query.class_id }, principal);
    const scope = await ClassAccessService.rosterScope(query.class_id, principal);
    const open = await prismaClient.mtssIntervention.findMany({ where: { student: { AND: [scope] }, status: { in: OPEN } }, select: { student_id: true, focus_area_id: true } });
    const students = await prismaClient.student.findMany({ where: { AND: [scope, { is_active: true }] }, select: { id: true }, orderBy: { full_name: "asc" } });
    return {
      areas,
      students: students.map((student) => ({ student_id: student.id, active_area_ids: open.filter((row) => row.student_id === student.id).map((row) => row.focus_area_id) })),
    };
  }

  static async list(query: MtssInterventionQuery, principal: AuthPrincipal): Promise<{ items: MtssInterventionResponse[]; paging: MtssPaging }> {
    const scope = query.class_id ? await ClassAccessService.rosterScope(query.class_id, principal) : await MtssAccessService.reach(principal, false);
    const where: Prisma.MtssInterventionWhereInput = {
      student: { AND: [scope] },
      ...(query.class_id ? { class_id: query.class_id } : {}),
      ...(query.student_id ? { student_id: query.student_id } : {}),
      ...(query.focus_area_id ? { focus_area_id: query.focus_area_id } : {}),
      ...(query.tier ? { tier: query.tier } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const [total, rows, viewer] = await Promise.all([
      prismaClient.mtssIntervention.count({ where }),
      prismaClient.mtssIntervention.findMany({ where, include, orderBy: [{ student: { full_name: "asc" } }, { created_at: "desc" }], skip: (query.page - 1) * query.size, take: query.size }),
      viewerOf(principal),
    ]);
    const names = await classNames([...new Set(rows.map((row) => row.class_id))]);
    return { items: rows.map((row) => toResponse(row, viewer, names)), paging: pagingOf(query.page, query.size, total) };
  }

  static async get(id: string, principal: AuthPrincipal): Promise<MtssInterventionResponse> {
    const row = await load(id);
    await assertCanRead(row, principal);
    return toResponse(row, await viewerOf(principal), await classNames([row.class_id]), await historyOf(id));
  }

  static async create(request: MtssInterventionRequest, principal: AuthPrincipal): Promise<MtssInterventionResponse> {
    const viewer = await viewerOf(principal);
    if (!viewer.canWrite) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const student = await prismaClient.student.findFirst({ where: { id: request.student_id, is_active: true }, select: { id: true, class_id: true } });
    if (!student?.class_id) throw new ResponseError(404, MtssErrorMessage.STUDENT_NOT_FOUND);
    await assertCanRead({ class_id: student.class_id, student_id: student.id }, principal);

    const area = await prismaClient.mtssFocusArea.findUnique({ where: { id: request.focus_area_id }, include: { rules: true } });
    if (!area) throw new ResponseError(404, MtssErrorMessage.FOCUS_AREA_NOT_FOUND);
    if (!area.is_active) throw new ResponseError(409, MtssErrorMessage.FOCUS_AREA_RETIRED);
    if (!mayWorkOn(viewer, student.id, student.class_id, toRules(area.rules))) throw new ResponseError(403, MtssErrorMessage.AREA_NOT_ALLOWED);

    const goal = await prismaClient.mtssGoalTemplate.findUnique({ where: { id: request.goal_template_id } });
    if (!goal) throw new ResponseError(404, MtssErrorMessage.GOAL_TEMPLATE_NOT_FOUND);
    if (goal.focus_area_id !== area.id) throw new ResponseError(400, MtssErrorMessage.GOAL_NOT_FOR_AREA);
    if (!goal.is_active) throw new ResponseError(409, MtssErrorMessage.GOAL_RETIRED);
    if (!goal.tiers.includes(request.tier)) throw new ResponseError(400, MtssErrorMessage.GOAL_NOT_FOR_TIER);
    if (!goal.criteria.includes(request.criterion)) throw new ResponseError(400, MtssErrorMessage.CRITERION_NOT_FOR_GOAL);

    const rule = TIER_RULES[request.tier];
    if (request.custom_schedule) {
      if (request.duration_weeks > CUSTOM_SCHEDULE_MAX_WEEKS) throw new ResponseError(400, MtssErrorMessage.CUSTOM_DURATION_TOO_LONG);
    } else {
      if (request.started_on !== null) throw new ResponseError(400, MtssErrorMessage.START_DATE_NEEDS_CUSTOM);
      if (!rule.durations.includes(request.duration_weeks)) throw new ResponseError(400, MtssErrorMessage.DURATION_NOT_FOR_TIER);
    }
    const startedOn = request.started_on ?? today();
    if (startedOn > today() || startedOn < addDays(today(), -CUSTOM_SCHEDULE_BACKDATE_DAYS)) throw new ResponseError(400, MtssErrorMessage.START_DATE_OUT_OF_RANGE);
    if (!rule.frequencies.includes(request.frequency)) throw new ResponseError(400, MtssErrorMessage.FREQUENCY_NOT_FOR_TIER);
    assertMeasure(request.tier, goal.mode, goal.direction, request);
    await assertStrategies(prismaClient, request.strategy_ids, request.tier, area.id);

    let screen: { facts: Omit<NonNullable<MtssInterventionRequest["safety"]>, "pathway_reference">; outcome: MtssSafetyOutcome; pathway_reference: string | null } | null = null;
    if (rule.needsSafetyScreen) {
      if (request.safety === null) throw new ResponseError(400, MtssErrorMessage.SAFETY_REQUIRED);
      const { pathway_reference, ...facts } = request.safety;
      const outcome = safetyOutcome(facts);
      if (outcome === MtssSafetyOutcome.STOP_AND_ESCALATE) throw new ResponseError(422, MtssErrorMessage.SAFETY_STOP);
      if (pathway_reference !== null && outcome !== MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY) throw new ResponseError(400, MtssErrorMessage.PATHWAY_REFERENCE_NOT_ALLOWED);
      screen = { facts, outcome, pathway_reference };
    } else if (request.safety !== null) {
      throw new ResponseError(400, MtssErrorMessage.SAFETY_NOT_FOR_TIER_1);
    }

    const classId = student.class_id;
    try {
      const id = await serializable(async (tx) => {
        if ((await tx.mtssIntervention.count({ where: { student_id: student.id, focus_area_id: area.id, status: { in: OPEN } } })) > 0) {
          throw new ResponseError(409, MtssErrorMessage.INTERVENTION_OPEN_FOR_AREA);
        }
        const row = await tx.mtssIntervention.create({
          data: {
            student_id: student.id,
            class_id: classId,
            focus_area_id: area.id,
            tier: request.tier,
            goal_template_id: goal.id,
            goal_title: goal.title,
            mode: goal.mode,
            unit: goal.unit,
            direction: goal.direction,
            baseline_value: request.baseline_value,
            target_value: request.target_value,
            baseline_signal: request.baseline_signal,
            criterion: request.criterion,
            frequency: request.frequency,
            duration_weeks: request.duration_weeks,
            started_on: parseIsoDate(startedOn),
            review_on: parseIsoDate(addDays(startedOn, request.duration_weeks * 7)),
            owner_id: principal.user.id,
            opened_by_id: principal.user.id,
            strategies: { create: request.strategy_ids.map((strategy_id) => ({ strategy_id })) },
          },
          select: { id: true },
        });
        if (screen) {
          await tx.mtssSafetyScreen.create({ data: { intervention_id: row.id, completed_by_id: principal.user.id, ...screen.facts, outcome: screen.outcome, pathway_reference: screen.pathway_reference } });
        }
        await log(tx, row.id, MtssAction.INTERVENTION_STARTED, principal.user.id);
        return row.id;
      });
      return await MtssInterventionService.get(id, principal);
    } catch (error) {
      // Two people starting the same area at once: the index of the database holds the second one back.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ResponseError(409, MtssErrorMessage.INTERVENTION_OPEN_FOR_AREA);
      throw error;
    }
  }

  // The owner and a manager change the plan. A goal, its tier and its mode stay as they started: a new tier is a new intervention.
  static async update(id: string, request: MtssInterventionUpdateRequest, principal: AuthPrincipal): Promise<MtssInterventionResponse> {
    const current = await load(id);
    await assertCanRead(current, principal);
    const viewer = await viewerOf(principal);
    if (!viewer.canWrite || (current.owner_id !== viewer.userId && !viewer.isManager)) throw new ResponseError(403, MtssErrorMessage.NOT_OWNER);
    if (current.status === MtssInterventionStatus.COMPLETED) throw new ResponseError(409, MtssErrorMessage.INTERVENTION_ENDED);
    const goal = await prismaClient.mtssGoalTemplate.findUniqueOrThrow({ where: { id: current.goal_template_id }, select: { criteria: true } });
    if (!goal.criteria.includes(request.criterion)) throw new ResponseError(400, MtssErrorMessage.CRITERION_NOT_FOR_GOAL);
    if (!TIER_RULES[current.tier].frequencies.includes(request.frequency)) throw new ResponseError(400, MtssErrorMessage.FREQUENCY_NOT_FOR_TIER);
    assertMeasure(current.tier, current.mode, current.direction, { baseline_value: num(current.baseline_value), baseline_signal: current.baseline_signal, target_value: request.target_value });
    await assertStrategies(prismaClient, request.strategy_ids, current.tier, current.focus_area_id);

    await serializable(async (tx) => {
      const fresh = await tx.mtssIntervention.findUnique({ where: { id }, select: { version: true, status: true } });
      if (!fresh) throw new ResponseError(404, MtssErrorMessage.INTERVENTION_NOT_FOUND);
      if (fresh.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      if (fresh.status === MtssInterventionStatus.COMPLETED) throw new ResponseError(409, MtssErrorMessage.INTERVENTION_ENDED);
      await tx.mtssInterventionStrategy.deleteMany({ where: { intervention_id: id } });
      await tx.mtssInterventionStrategy.createMany({ data: request.strategy_ids.map((strategy_id) => ({ intervention_id: id, strategy_id })) });
      await tx.mtssIntervention.update({ where: { id }, data: { target_value: request.target_value, criterion: request.criterion, frequency: request.frequency, version: { increment: 1 } } });
      await log(tx, id, MtssAction.INTERVENTION_EDITED, principal.user.id);
    });
    return MtssInterventionService.get(id, principal);
  }

  private static async change(
    id: string,
    expectedVersion: number,
    principal: AuthPrincipal,
    work: (tx: Prisma.TransactionClient, current: { status: MtssInterventionStatus; owner_id: string; tier: MtssTier }) => Promise<void>,
  ) {
    const row = await load(id);
    await assertCanRead(row, principal);
    const viewer = await viewerOf(principal);
    if (!viewer.canWrite || (row.owner_id !== viewer.userId && !viewer.isManager)) throw new ResponseError(403, MtssErrorMessage.NOT_OWNER);
    await serializable(async (tx) => {
      const current = await tx.mtssIntervention.findUnique({ where: { id }, select: { version: true, status: true, owner_id: true, tier: true } });
      if (!current) throw new ResponseError(404, MtssErrorMessage.INTERVENTION_NOT_FOUND);
      if (current.version !== expectedVersion) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      await work(tx, current);
    });
    return MtssInterventionService.get(id, principal);
  }

  static pause(id: string, request: MtssInterventionPauseRequest, principal: AuthPrincipal) {
    return MtssInterventionService.change(id, request.expected_version, principal, async (tx, current) => {
      if (current.status !== MtssInterventionStatus.ACTIVE) throw new ResponseError(409, MtssErrorMessage.INTERVENTION_NOT_ACTIVE);
      await tx.mtssIntervention.update({ where: { id }, data: { status: MtssInterventionStatus.PAUSED, pause_reason: request.reason, paused_at: new Date(), version: { increment: 1 } } });
      await log(tx, id, MtssAction.INTERVENTION_PAUSED, principal.user.id, request.reason);
    });
  }

  static resume(id: string, request: MtssInterventionResumeRequest, principal: AuthPrincipal) {
    return MtssInterventionService.change(id, request.expected_version, principal, async (tx, current) => {
      if (current.status !== MtssInterventionStatus.PAUSED) throw new ResponseError(409, MtssErrorMessage.INTERVENTION_NOT_PAUSED);
      // The days of the pause are given back to the plan: the review moves by them, and the next check-in counts from today.
      const paused = await tx.mtssIntervention.findUniqueOrThrow({ where: { id }, select: { paused_at: true, review_on: true } });
      const day = today();
      const days = paused.paused_at ? Math.max(daysBetween(todayIn(SCHOOL_TIME_ZONE, paused.paused_at), day), 0) : 0;
      await tx.mtssIntervention.update({
        where: { id },
        data: { status: MtssInterventionStatus.ACTIVE, pause_reason: null, paused_at: null, resumed_on: parseIsoDate(day), review_on: parseIsoDate(addDays(isoOf(paused.review_on), days)), version: { increment: 1 } },
      });
      await log(tx, id, MtssAction.INTERVENTION_RESUMED, principal.user.id);
    });
  }

  // An intervention ends with a result and what comes next. Goal Met needs the check-ins the tier asks for.
  static end(id: string, request: MtssInterventionEndRequest, principal: AuthPrincipal) {
    return MtssInterventionService.change(id, request.expected_version, principal, async (tx, current) => {
      if (current.status === MtssInterventionStatus.COMPLETED) throw new ResponseError(409, MtssErrorMessage.INTERVENTION_ENDED);
      if (request.outcome === MtssOutcome.GOAL_MET) {
        const done = await tx.mtssCheckIn.count({ where: { intervention_id: id, performed: true } });
        if (done < TIER_RULES[current.tier].minCheckInsForGoalMet) throw new ResponseError(409, MtssErrorMessage.NOT_ENOUGH_CHECK_INS);
      }
      await tx.mtssIntervention.update({
        where: { id },
        data: { status: MtssInterventionStatus.COMPLETED, outcome: request.outcome, next_step: request.next_step as MtssNextStep, completed_at: new Date(), pause_reason: null, paused_at: null, version: { increment: 1 } },
      });
      await log(tx, id, MtssAction.INTERVENTION_ENDED, principal.user.id, request.outcome);
    });
  }

  // A manager hands an intervention to another teacher who may write MTSS interventions.
  static async setOwner(id: string, request: MtssInterventionOwnerRequest, principal: AuthPrincipal) {
    if (!MtssAccessService.isManager(principal)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const owner = await MtssAccessService.leadCandidate(request.owner_person_id);
    if (!owner) throw new ResponseError(400, MtssErrorMessage.OWNER_NOT_FOUND);
    await assertOwnerCanWorkOn(await load(id), request.owner_person_id);
    const newOwner = await prismaClient.user.findUniqueOrThrow({ where: { id: owner }, select: { central_person_id: true, full_name: true, email: true } });
    const newOwnerName = ref(newOwner).name;
    return MtssInterventionService.change(id, request.expected_version, principal, async (tx, current) => {
      if (current.status === MtssInterventionStatus.COMPLETED) throw new ResponseError(409, MtssErrorMessage.INTERVENTION_ENDED);
      await tx.mtssIntervention.update({ where: { id }, data: { owner_id: owner, version: { increment: 1 } } });
      await log(tx, id, MtssAction.INTERVENTION_OWNER_CHANGED, principal.user.id, newOwnerName);
    });
  }

  static async checkIns(id: string, principal: AuthPrincipal): Promise<MtssCheckInResponse[]> {
    const row = await load(id);
    await assertCanRead(row, principal);
    const viewer = await viewerOf(principal);
    const rows = await prismaClient.mtssCheckIn.findMany({ where: { intervention_id: id }, include: { author: person }, orderBy: { date: "desc" } });
    return rows.map((entry) => toCheckIn(entry, row.status, viewer));
  }

  static async addCheckIn(id: string, request: MtssCheckInRequest, principal: AuthPrincipal): Promise<MtssCheckInResponse> {
    const row = await load(id);
    await assertCanRead(row, principal);
    const viewer = await viewerOf(principal);
    const owner = row.owner_id === viewer.userId;
    if (!(owner ? viewer.canWrite : mayWorkOn(viewer, row.student_id, row.class_id, toRules(row.focus_area.rules)))) throw new ResponseError(403, MtssErrorMessage.NOT_ALLOWED_TO_CHECK_IN);
    if (row.status !== MtssInterventionStatus.ACTIVE) throw new ResponseError(409, MtssErrorMessage.INTERVENTION_NOT_ACTIVE);
    const day = today();
    if (request.date > day || request.date < isoOf(row.started_on) || request.date < addDays(day, -CHECK_IN_BACKDATE_DAYS)) throw new ResponseError(400, MtssErrorMessage.CHECK_IN_DATE_OUT_OF_RANGE);
    assertCheckInFits(row.mode, request);
    try {
      const created = await serializable(async (tx) => {
        const fresh = await tx.mtssIntervention.findUnique({ where: { id }, select: { status: true } });
        if (fresh?.status !== MtssInterventionStatus.ACTIVE) throw new ResponseError(409, MtssErrorMessage.INTERVENTION_NOT_ACTIVE);
        const entry = await tx.mtssCheckIn.create({
          data: { intervention_id: id, date: parseIsoDate(request.date), performed: request.performed, skip_reason: request.skip_reason, value: request.value, signal: request.signal, note: request.note, weekly_focus: request.weekly_focus, author_id: principal.user.id },
          include: { author: person },
        });
        await log(tx, id, MtssAction.CHECK_IN_RECORDED, principal.user.id);
        return entry;
      });
      return toCheckIn(created, row.status, viewer);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ResponseError(409, MtssErrorMessage.CHECK_IN_EXISTS);
      throw error;
    }
  }

  // The author changes a check-in while the intervention runs and the check-in is no older than a week.
  static async updateCheckIn(checkInId: string, request: MtssCheckInUpdateRequest, principal: AuthPrincipal): Promise<MtssCheckInResponse> {
    const entry = await prismaClient.mtssCheckIn.findUnique({ where: { id: checkInId }, include: { author: person, intervention: { select: { id: true, class_id: true, student_id: true, status: true, mode: true } } } });
    if (!entry) throw new ResponseError(404, MtssErrorMessage.CHECK_IN_NOT_FOUND);
    await assertCanRead(entry.intervention, principal);
    const viewer = await viewerOf(principal);
    if (!viewer.canWrite || entry.author_id !== viewer.userId) throw new ResponseError(403, MtssErrorMessage.NOT_OWNER);
    if (!editable(entry.date, entry.intervention.status, entry.author_id, viewer)) throw new ResponseError(409, MtssErrorMessage.CHECK_IN_EDIT_CLOSED);
    assertCheckInFits(entry.intervention.mode, request);
    await serializable(async (tx) => {
      const fresh = await tx.mtssCheckIn.findUnique({ where: { id: checkInId }, select: { version: true } });
      if (!fresh) throw new ResponseError(404, MtssErrorMessage.CHECK_IN_NOT_FOUND);
      if (fresh.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      await tx.mtssCheckIn.update({
        where: { id: checkInId },
        data: { performed: request.performed, skip_reason: request.skip_reason, value: request.value, signal: request.signal, note: request.note, weekly_focus: request.weekly_focus, version: { increment: 1 } },
      });
      await log(tx, entry.intervention.id, MtssAction.CHECK_IN_EDITED, principal.user.id);
    });
    const updated = await prismaClient.mtssCheckIn.findUniqueOrThrow({ where: { id: checkInId }, include: { author: person } });
    return toCheckIn(updated, entry.intervention.status, viewer);
  }
}

const editable = (date: Date, status: MtssInterventionStatus, authorId: string, viewer: Viewer) =>
  viewer.canWrite && authorId === viewer.userId && status === MtssInterventionStatus.ACTIVE && isoOf(date) >= addDays(today(), -CHECK_IN_BACKDATE_DAYS);

function toCheckIn(entry: Prisma.MtssCheckInGetPayload<{ include: { author: typeof person } }>, status: MtssInterventionStatus, viewer: Viewer): MtssCheckInResponse {
  return {
    id: entry.id,
    date: isoOf(entry.date),
    performed: entry.performed,
    skip_reason: entry.skip_reason,
    value: num(entry.value),
    signal: entry.signal,
    note: entry.note,
    weekly_focus: entry.weekly_focus,
    author: ref(entry.author),
    version: entry.version,
    can_edit: editable(entry.date, status, entry.author_id, viewer),
  };
}
