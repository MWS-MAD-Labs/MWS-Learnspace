import { ResponseError } from "../error/response-error";
import { AuthErrorMessage } from "../constants/auth";
import { ClassNarrativeErrorMessage } from "../constants/class-narrative";
import { classReviewKind, holdsRole, isClassReviewKind, reportKindOfReview, REVIEW_KINDS, ReviewBlock, ReviewPhaseRole, reviewPhaseName, reviewPhaseRole, ROLE_PERMISSIONS } from "../constants/iep-narrative";
import { LIMITS } from "../constants/limits";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { ClassNarrativeStatus, ClassReportKind, ReviewKind } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ReviewCandidateResponse, ReviewChainResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import type { SetReviewPhasesRequest } from "../validation/class-narrative-validation";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { UnitScopeService } from "./unit-scope-service";

type Phases = ReviewChainResponse["phases"];

// The phases of a unit; a unit without any for a class report (fallback) has nobody who may decide until they are set.
export type ReviewChain = { fallback: boolean; phases: Phases };

const FALLBACK: ReviewChain = { fallback: true, phases: [] };
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
export const phaseSelect = {
  select: { kind: true, position: true, effective_from: true, reviewers: { select: { user: { select: { id: true, full_name: true, email: true } } } } },
  orderBy: [{ effective_from: "asc" as const }, { position: "asc" as const }],
};

type PhaseRow = { kind?: ReviewKind; position: number; effective_from?: Date; reviewers: { user: { id: string; full_name: string | null; email: string } }[] };

// The start of the first version of every chain: from the start.
export const SINCE_START = parseIsoDate("2000-01-01");
// A version's start as the API gives it: null from the start, else its month ("YYYY-MM").
const startKey = (from: Date) => (from.getTime() === SINCE_START.getTime() ? null : formatIsoDate(from).slice(0, 7));
const monthAfter = (from: Date, months: number) => new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));

// The phases a narrative goes through with the editor, per unit: SD may have three phases one after the other, each with its reviewers, and TK two.
export class ReviewChainService {
  static read(rows: PhaseRow[] | undefined, kind?: ReviewKind): ReviewChain {
    if (!rows || rows.length === 0) return FALLBACK;
    return { fallback: false, phases: rows.map((row) => ({ position: row.position, name: reviewPhaseName((kind ?? row.kind)!, row.position, rows.length), role: reviewPhaseRole((kind ?? row.kind)!, row.position, rows.length), reviewers: row.reviewers.map((entry) => ({ id: entry.user.id, name: entry.user.full_name ?? entry.user.email })).sort(byName) })) };
  }

  // The versions of one kind of chain, oldest first, each with its phases in order.
  static versions(rows: PhaseRow[]): { from: Date; rows: PhaseRow[] }[] {
    const byStart = new Map<number, PhaseRow[]>();
    for (const row of rows) {
      const start = (row.effective_from ?? SINCE_START).getTime();
      byStart.set(start, [...(byStart.get(start) ?? []), row]);
    }
    return [...byStart.entries()].sort(([a], [b]) => a - b).map(([start, list]) => ({ from: new Date(start), rows: list.sort((a, b) => a.position - b.position) }));
  }

  // The phases used for a period (a month, or the start of a semester): the latest version that starts on or before it.
  static inForce(rows: PhaseRow[], period: Date) {
    return ReviewChainService.versions(rows).filter((version) => version.from.getTime() <= period.getTime()).at(-1)?.rows ?? [];
  }

  static today() {
    return parseIsoDate(todayIn(SCHOOL_TIME_ZONE));
  }

  // A kind of chain as Report Setup shows it: the phases used today, and every version with where it starts.
  static described(rows: PhaseRow[], kind: ReviewKind) {
    return {
      phases: ReviewChainService.read(ReviewChainService.inForce(rows, ReviewChainService.today()), kind).phases,
      versions: ReviewChainService.versions(rows).map((version) => ({ effective_from: startKey(version.from), phases: ReviewChainService.read(version.rows, kind).phases })),
    };
  }

  // Every kind of document of a unit with its phases, in the order of the kinds; a kind with none has an empty list.
  static chains(rows: PhaseRow[] | undefined) {
    return REVIEW_KINDS.map((kind) => ({ kind, ...ReviewChainService.described(rows?.filter((row) => row.kind === kind) ?? [], kind) }));
  }

  // The chain of a unit for a period; with none given, the one used today.
  static async forUnit(unitId: string | null, kind: ReviewKind = ReviewKind.CLASS_REPORT, period?: Date): Promise<ReviewChain> {
    if (!unitId) return FALLBACK;
    const rows = await prismaClient.unitReviewPhase.findMany({ where: { unit_id: unitId, kind }, ...phaseSelect });
    return ReviewChainService.read(ReviewChainService.inForce(rows, period ?? ReviewChainService.today()), kind);
  }

  // Whether the unit of the student has phases for this kind of IEP report: then the report is reviewed through its narrative, by those phases.
  // Where it has none the report keeps the earlier review (coordinator, then director) until that is taken away.
  static async reviewedByNarrative(studentId: string, kind: ReviewKind): Promise<boolean> {
    const student = await prismaClient.student.findUnique({ where: { id: studentId }, select: { class: { select: { grade: { select: { unit_id: true } } } } } });
    const unitId = student?.class?.grade.unit_id;
    return unitId ? (await prismaClient.unitReviewPhase.count({ where: { unit_id: unitId, kind } })) > 0 : false;
  }

  // The chain of the unit of a class for one kind of its reports, for the period of a narrative (its month).
  static async forClass(classId: string, kind: ClassReportKind, period?: Date): Promise<ReviewChain> {
    const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade: { select: { unit_id: true } } } });
    const reviewKind = classReviewKind(kind);
    const rows = await prismaClient.classReviewPhase.findMany({ where: { class_id: classId, kind: reviewKind }, ...phaseSelect });
    const own = ReviewChainService.inForce(rows, period ?? ReviewChainService.today());
    return own.length > 0 ? ReviewChainService.read(own, reviewKind) : ReviewChainService.forUnit(klass.grade.unit_id, reviewKind, period);
  }

  static count(chain: ReviewChain) {
    return Math.max(1, chain.phases.length);
  }

  // The phase that holds the narrative, kept inside the chain if the unit shortened it meanwhile.
  static current(chain: ReviewChain, index: number) {
    return Math.min(index, ReviewChainService.count(chain) - 1);
  }

  // Who reviews in a phase: its reviewers, each keeping the permission of the phase (report.manage or report.review to review, report.approve to sign off).
  // Nobody else: with no phases set, or none left once the teachers of the class are taken out, the phase waits until Report Setup gives it someone.
  static may(chain: ReviewChain, phase: number, userId: string, permissions: readonly string[]) {
    if (chain.fallback) return false;
    const held = chain.phases[phase];
    return (held?.reviewers ?? []).some((reviewer) => reviewer.id === userId) && (!held?.role || holdsRole(held.role, permissions));
  }

  // Why nobody can decide at the phase, if so: the chain is the one without the teachers of the class.
  static blocked(chain: ReviewChain, phase: number | null): ReviewBlock | null {
    if (chain.fallback) return ReviewBlock.NO_PHASES;
    if (phase !== null && (chain.phases[phase]?.reviewers.length ?? 0) === 0) return ReviewBlock.NO_REVIEWER_LEFT;
    return null;
  }

  // Whether the user reviews in any phase of the chain; with no phases set, whoever has report.manage.
  static isReviewer(chain: ReviewChain, userId: string, permissions: readonly string[]) {
    if (chain.fallback) return permissions.includes(Permission.REPORT_MANAGE);
    return chain.phases.some((phase) => phase.reviewers.some((reviewer) => reviewer.id === userId));
  }

  // The reviewers of a phase that still have to approve; the fallback phase needs only one approval.
  static pending(chain: ReviewChain, phase: number, approved: ReadonlySet<string>) {
    const reviewers = chain.fallback ? [] : (chain.phases[phase]?.reviewers ?? []);
    if (reviewers.length === 0) return approved.size > 0 ? 0 : 1;
    return reviewers.filter((reviewer) => !approved.has(reviewer.id)).length;
  }

  // The chain without the users who teach the class: they write its narrative, so they do not review it.
  static excluding(chain: ReviewChain, userIds: ReadonlySet<string>): ReviewChain {
    if (chain.fallback || userIds.size === 0) return chain;
    return { fallback: false, phases: chain.phases.map((phase) => ({ ...phase, reviewers: phase.reviewers.filter((reviewer) => !userIds.has(reviewer.id)) })) };
  }

  // The users who teach each class, in any role, by the central person id of their teaching.
  static async teachersOf(classIds: readonly string[]): Promise<Map<string, Set<string>>> {
    const teachers = new Map<string, Set<string>>();
    if (classIds.length === 0) return teachers;
    const rows = await prismaClient.teachingAssignment.findMany({ where: { class_id: { in: [...classIds] } }, select: { class_id: true, member_person_id: true } });
    const users = await prismaClient.user.findMany({ where: { central_person_id: { in: [...new Set(rows.map((row) => row.member_person_id))] } }, select: { id: true, central_person_id: true } });
    const userOf = new Map(users.map((user) => [user.central_person_id, user.id]));
    for (const row of rows) {
      const userId = userOf.get(row.member_person_id);
      if (!userId) continue;
      if (!teachers.has(row.class_id)) teachers.set(row.class_id, new Set());
      teachers.get(row.class_id)!.add(userId);
    }
    return teachers;
  }

  // The chain of a class as its narrative is reviewed, and the users who teach it and may not.
  static async forNarrative(classId: string, kind: ClassReportKind, period?: Date): Promise<{ chain: ReviewChain; full: ReviewChain; teachers: Set<string> }> {
    const teachers = (await ReviewChainService.teachersOf([classId])).get(classId) ?? new Set<string>();
    const full = await ReviewChainService.forClass(classId, kind, period);
    return { chain: ReviewChainService.excluding(full, teachers), full, teachers };
  }

  // A reviewer may open an assigned class report only when the class is still in the person's unit scope.
  static async canReviewClass(classId: string, principal: AuthPrincipal): Promise<boolean> {
    if (!principal.user.permissions.includes(Permission.REPORT_READ)) return false;
    if (!UnitScopeService.classInScope(await UnitScopeService.of(principal), classId)) return false;
    for (const kind of [ClassReportKind.MONTHLY, ClassReportKind.MID_SEMESTER, ClassReportKind.SEMESTER]) {
      const chain = await ReviewChainService.forClass(classId, kind);
      if (chain.phases.some((phase) => phase.reviewers.some((reviewer) => reviewer.id === principal.user.id) && (!phase.role || holdsRole(phase.role, principal.user.permissions)))) return true;
    }
    return false;
  }

  static async unitInScope(unitId: string, principal: AuthPrincipal) {
    if (!principal.user.permissions.includes(Permission.REPORT_MANAGE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    if (!UnitScopeService.includesUnit(await UnitScopeService.of(principal), unitId)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const unit = await prismaClient.unit.findUnique({ where: { id: unitId }, select: { central_id: true } });
    if (!unit) throw new ResponseError(404, "Unit not found");
    return unit;
  }

  // What a person needs to review a kind of document: to read class reports, or the IEP.
  static readPermission(kind: ReviewKind) {
    return isClassReviewKind(kind) ? Permission.REPORT_READ : Permission.IEP_READ;
  }

  // The people who can review in a unit: they read that kind of document and are of that unit, or see every unit.
  // For a class report, only who reviews (report.manage, report.review) or signs off (report.approve), each marked with what they can be: a teacher who
  // only reads or writes reports is not offered.
  static async candidates(unitId: string, kind: ReviewKind, principal: AuthPrincipal): Promise<ReviewCandidateResponse[]> {
    const unit = await ReviewChainService.unitInScope(unitId, principal);
    const roles = isClassReviewKind(kind) ? [...ROLE_PERMISSIONS[ReviewPhaseRole.REVIEW], ...ROLE_PERMISSIONS[ReviewPhaseRole.SIGN_OFF]] : null;
    const users = await prismaClient.user.findMany({
      where: {
        AND: [
          { permissions: { has: ReviewChainService.readPermission(kind) } },
          ...(roles ? [{ permissions: { hasSome: roles } }] : []),
          { OR: [{ unit_central_id: unit.central_id }, { permissions: { has: Permission.SCOPE_ORGANIZATION } }] },
        ],
      },
      select: { id: true, full_name: true, email: true, permissions: true },
      take: LIMITS.REVIEW_CANDIDATES_MAX,
    });
    return users
      .map((user) => ({
        id: user.id,
        name: user.full_name ?? user.email,
        can_review: !roles || holdsRole(ReviewPhaseRole.REVIEW, user.permissions),
        can_sign_off: !roles || holdsRole(ReviewPhaseRole.SIGN_OFF, user.permissions),
      }))
      .sort(byName);
  }

  static async classCandidates(classId: string, kind: ReviewKind, principal: AuthPrincipal): Promise<ReviewCandidateResponse[]> {
    const klass = await prismaClient.class.findUnique({ where: { id: classId }, select: { grade: { select: { unit_id: true } } } });
    const unitId = klass?.grade.unit_id;
    if (!unitId) throw new ResponseError(404, "Class unit not found");
    return ReviewChainService.candidates(unitId, kind, principal);
  }

  static async get(unitId: string, kind: ReviewKind = ReviewKind.CLASS_REPORT): Promise<ReviewChainResponse> {
    const rows = await prismaClient.unitReviewPhase.findMany({ where: { unit_id: unitId, kind }, ...phaseSelect });
    return { unit_id: unitId, kind, ...ReviewChainService.described(rows, kind) };
  }

  static async getClass(classId: string, kind: ReviewKind = ReviewKind.CLASS_REPORT, principal?: AuthPrincipal): Promise<ReviewChainResponse> {
    const klass = await prismaClient.class.findUnique({ where: { id: classId }, select: { id: true, grade: { select: { unit_id: true } } } });
    const unitId = klass?.grade.unit_id;
    if (!unitId) throw new ResponseError(404, "Class unit not found");
    if (principal) await ReviewChainService.unitInScope(unitId, principal);
    const rows = await prismaClient.classReviewPhase.findMany({ where: { class_id: classId, kind }, ...phaseSelect });
    if (rows.length === 0) return { ...(await ReviewChainService.get(unitId, kind)), class_id: classId, inherited: true };
    return { unit_id: unitId, class_id: classId, inherited: false, kind, ...ReviewChainService.described(rows, kind) };
  }

  // Where a later version may start: a monthly chain from any month up to a year ahead, a Mid Semester or Semester one from the month a semester starts.
  static async assertStart(kind: ReviewKind, from: Date) {
    if (reportKindOfReview(kind) === ClassReportKind.MONTHLY) {
      if (from.getTime() > monthAfter(ReviewChainService.today(), LIMITS.REVIEW_EFFECTIVE_MONTHS_AHEAD).getTime()) throw new ResponseError(400, ClassNarrativeErrorMessage.EFFECTIVE_FROM_TOO_FAR);
      return;
    }
    const semesters = await prismaClient.semester.count({ where: { start_date: { gte: from, lt: monthAfter(from, 1) } } });
    if (semesters === 0) throw new ResponseError(400, ClassNarrativeErrorMessage.EFFECTIVE_FROM_NOT_SEMESTER);
  }

  // Sets one version of a chain: the phases used from its start until the next version. No phases for a later start takes that version away, and its
  // periods go back to the version before.
  static async set(unitId: string, request: SetReviewPhasesRequest, principal: AuthPrincipal): Promise<ReviewChainResponse> {
    await ReviewChainService.unitInScope(unitId, principal);
    const from = request.effective_from ? parseIsoDate(`${request.effective_from}-01`) : SINCE_START;
    if (request.effective_from) await ReviewChainService.assertStart(request.kind, from);
    if (request.phases.length === 0 && (await prismaClient.unitReviewPhase.count({ where: { unit_id: unitId, kind: request.kind, effective_from: from } })) === 0) {
      throw new ResponseError(404, ClassNarrativeErrorMessage.VERSION_NOT_FOUND);
    }
    const next = await prismaClient.unitReviewPhase.findFirst({ where: { unit_id: unitId, kind: request.kind, effective_from: { gt: from } }, orderBy: { effective_from: "asc" }, select: { effective_from: true } });
    const wanted = request.phases.flatMap((phase) => phase.reviewer_ids);
    const candidates = new Map((await ReviewChainService.candidates(unitId, request.kind, principal)).map((candidate) => [candidate.id, candidate]));
    if (wanted.some((id) => !candidates.has(id))) throw new ResponseError(400, ClassNarrativeErrorMessage.REVIEWER_INVALID);
    const fits = (id: string, role: ReviewPhaseRole | null) => role === null || (role === ReviewPhaseRole.SIGN_OFF ? candidates.get(id)!.can_sign_off : candidates.get(id)!.can_review);
    if (request.phases.some((phase, position) => phase.reviewer_ids.some((id) => !fits(id, reviewPhaseRole(request.kind, position, request.phases.length))))) throw new ResponseError(400, ClassNarrativeErrorMessage.REVIEWER_ROLE);
    await prismaClient.$transaction(async (tx) => {
      await tx.unitReviewPhase.deleteMany({ where: { unit_id: unitId, kind: request.kind, effective_from: from } });
      for (const [position, phase] of request.phases.entries()) {
        await tx.unitReviewPhase.create({ data: { unit_id: unitId, kind: request.kind, position, effective_from: from, updated_by_id: principal.user.id, reviewers: { create: phase.reviewer_ids.map((user_id) => ({ user_id })) } } });
      }
      // A narrative with the editor in the periods of this version starts again from the first phase: its approvals were for another chain. The IEP
      // narratives do the same in their own service.
      if (!isClassReviewKind(request.kind)) return;
      const month = { gte: from, ...(next ? { lt: next.effective_from } : {}) };
      const open = { status: ClassNarrativeStatus.EDITOR_REVIEW, kind: reportKindOfReview(request.kind)!, month, class: { grade: { unit_id: unitId } } };
      await tx.classNarrativeApproval.deleteMany({ where: { narrative: open } });
      await tx.classNarrative.updateMany({ where: open, data: { review_phase: 0, version: { increment: 1 } } });
    });
    return ReviewChainService.get(unitId, request.kind);
  }

  static async setClass(classId: string, request: SetReviewPhasesRequest, principal: AuthPrincipal): Promise<ReviewChainResponse> {
    const klass = await prismaClient.class.findUnique({ where: { id: classId }, select: { id: true, grade: { select: { unit_id: true } } } });
    const unitId = klass?.grade.unit_id;
    if (!unitId) throw new ResponseError(404, "Class unit not found");
    await ReviewChainService.unitInScope(unitId, principal);
    if (!isClassReviewKind(request.kind)) throw new ResponseError(400, ClassNarrativeErrorMessage.EFFECTIVE_FROM_IEP);
    const from = request.effective_from ? parseIsoDate(`${request.effective_from}-01`) : SINCE_START;
    if (request.effective_from) await ReviewChainService.assertStart(request.kind, from);
    if (request.phases.length === 0 && (await prismaClient.classReviewPhase.count({ where: { class_id: classId, kind: request.kind, effective_from: from } })) === 0) throw new ResponseError(404, ClassNarrativeErrorMessage.VERSION_NOT_FOUND);
    const next = await prismaClient.classReviewPhase.findFirst({ where: { class_id: classId, kind: request.kind, effective_from: { gt: from } }, orderBy: { effective_from: "asc" }, select: { effective_from: true } });
    const wanted = request.phases.flatMap((phase) => phase.reviewer_ids);
    const candidates = new Map((await ReviewChainService.classCandidates(classId, request.kind, principal)).map((candidate) => [candidate.id, candidate]));
    if (wanted.some((id) => !candidates.has(id))) throw new ResponseError(400, ClassNarrativeErrorMessage.REVIEWER_INVALID);
    const fits = (id: string, role: ReviewPhaseRole | null) => role === null || (role === ReviewPhaseRole.SIGN_OFF ? candidates.get(id)!.can_sign_off : candidates.get(id)!.can_review);
    if (request.phases.some((phase, position) => phase.reviewer_ids.some((id) => !fits(id, reviewPhaseRole(request.kind, position, request.phases.length))))) throw new ResponseError(400, ClassNarrativeErrorMessage.REVIEWER_ROLE);
    await prismaClient.$transaction(async (tx) => {
      await tx.classReviewPhase.deleteMany({ where: { class_id: classId, kind: request.kind, effective_from: from } });
      for (const [position, phase] of request.phases.entries()) await tx.classReviewPhase.create({ data: { class_id: classId, kind: request.kind, position, effective_from: from, updated_by_id: principal.user.id, reviewers: { create: phase.reviewer_ids.map((user_id) => ({ user_id })) } } });
      const month = { gte: from, ...(next ? { lt: next.effective_from } : {}) };
      const open = { status: ClassNarrativeStatus.EDITOR_REVIEW, kind: reportKindOfReview(request.kind)!, month, class_id: classId };
      await tx.classNarrativeApproval.deleteMany({ where: { narrative: open } });
      await tx.classNarrative.updateMany({ where: open, data: { review_phase: 0, version: { increment: 1 } } });
    });
    return ReviewChainService.getClass(classId, request.kind, principal);
  }
}
