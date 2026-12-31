import { ResponseError } from "../error/response-error";
import { AuthErrorMessage } from "../constants/auth";
import { ClassNarrativeErrorMessage } from "../constants/class-narrative";
import { classReviewKind, endsWithSignOff, holdsRole, IEP_REVIEW_KIND, iepTypeOfReview, isClassReviewKind, isNarrativeReport, keepsCoordinators, reportKindOfReview, REVIEW_KINDS, ReviewBlock, ReviewPhaseRole, ReviewPhaseName, reviewPhaseName, reviewPhaseRole, rolePermissions } from "../constants/iep-narrative";
import { LIMITS } from "../constants/limits";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { ClassNarrativeStatus, ClassReportKind, IepNarrativeStatus, IepProgramStatus, type Prisma, ReviewKind, UserNotificationKind } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ReviewCandidateResponse, ReviewChainResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import type { SetReviewPhasesRequest } from "../validation/class-narrative-validation";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { UnitScopeService } from "./unit-scope-service";
import { UserNotificationService } from "./user-notification-service";

type Phases = ReviewChainResponse["phases"];

// The phases of a unit; a unit without any for a class report (fallback) has nobody who may decide until they are set.
// `unsigned`: nobody who may sign off (or review, for the weeks of the IEP) is set, so the last phase waits. `kind`: whose permissions its phases ask for.
export type ReviewChain = { kind: ReviewKind; fallback: boolean; phases: Phases; unsigned?: boolean };

type ReviewGaps = { waiting: { month: string; count: number }[]; classes: string[] };

const noPhases = (kind: ReviewKind): ReviewChain => ({ kind, fallback: true, phases: [] });
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
export const phaseSelect = {
  select: { kind: true, position: true, effective_from: true, reviewers: { select: { user: { select: { id: true, full_name: true, email: true, permissions: true } } } } },
  orderBy: [{ effective_from: "asc" as const }, { position: "asc" as const }],
};

type PhaseRow = { kind?: ReviewKind; position: number; effective_from?: Date; reviewers: { user: { id: string; full_name: string | null; email: string; permissions: string[] } }[] };

// The start of the first version of every chain: from the start.
export const SINCE_START = parseIsoDate("2000-01-01");
// A version's start as the API gives it: null from the start, else its month ("YYYY-MM").
const startKey = (from: Date) => (from.getTime() === SINCE_START.getTime() ? null : formatIsoDate(from).slice(0, 7));
const monthAfter = (from: Date, months: number) => new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));

// The phases a narrative goes through with the editor, per unit: SD may have three phases one after the other, each with its reviewers, and TK two.
export class ReviewChainService {
  static read(rows: PhaseRow[], kind: ReviewKind): ReviewChain {
    if (rows.length === 0) return noPhases(kind);
    if (!endsWithSignOff(kind)) return ReviewChainService.reviewersOnly(rows, kind);
    // A chain ends with the sign-off. One saved with a lone review, from before that was asked for, waits there until someone is set.
    const all: PhaseRow[] = rows.length === 1 ? [...rows, { position: rows[0]!.position + 1, reviewers: [] }] : rows;
    const phases = all.map((row, index) => ({ position: row.position, name: reviewPhaseName(index, all.length), role: reviewPhaseRole(index, all.length), reviewers: row.reviewers.map((entry) => ({ id: entry.user.id, name: entry.user.full_name ?? entry.user.email })).sort(byName) }));
    return { kind, fallback: false, phases, unsigned: !all.at(-1)!.reviewers.some((entry) => holdsRole(kind, ReviewPhaseRole.SIGN_OFF, entry.user.permissions)) };
  }

  // The one phase of a document with no sign-off: everyone set for it, also where more than one phase was saved before.
  private static reviewersOnly(rows: PhaseRow[], kind: ReviewKind): ReviewChain {
    const users = new Map(rows.flatMap((row) => row.reviewers).map((entry) => [entry.user.id, entry.user]));
    const reviewers = [...users.values()].map((user) => ({ id: user.id, name: user.full_name ?? user.email })).sort(byName);
    return { kind, fallback: false, phases: [{ position: 0, name: ReviewPhaseName.REVIEWER, role: ReviewPhaseRole.REVIEW, reviewers }], unsigned: ![...users.values()].some((user) => holdsRole(kind, ReviewPhaseRole.REVIEW, user.permissions)) };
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
  static chains(rows: PhaseRow[] | undefined, gaps: ReadonlyMap<ReviewKind, ReviewGaps> = new Map()) {
    return REVIEW_KINDS.map((kind) => {
      const own = rows?.filter((row) => row.kind === kind) ?? [];
      const today = ReviewChainService.read(ReviewChainService.inForce(own, ReviewChainService.today()), kind);
      return { kind, ...ReviewChainService.described(own, kind), missing: ReviewChainService.unset(today), ...(gaps.get(kind) ?? { waiting: [], classes: [] }) };
    });
  }

  // What the chain still lacks, whoever teaches the class.
  static unset(chain: ReviewChain): ReviewBlock | null {
    if (chain.fallback) return keepsCoordinators(chain.kind) ? null : ReviewBlock.NO_PHASES;
    if (!endsWithSignOff(chain.kind)) return chain.unsigned ? ReviewBlock.NO_REVIEWER_LEFT : null;
    return chain.unsigned ? ReviewBlock.NO_SIGN_OFF : null;
  }

  // What Report Setup warns about, by unit and kind: the reports that wait where nobody is set to decide, with their months, and the classes whose
  // own phases have no sign-off. One query at a time.
  static async gapsOf(unitIds: readonly string[]): Promise<Map<string, Map<ReviewKind, ReviewGaps>>> {
    const inUnits = { is_active: true, grade: { unit_id: { in: [...unitIds] } } };
    const classes = await prismaClient.class.findMany({ where: inUnits, select: { id: true, name: true, grade: { select: { unit_id: true } }, review_phases: phaseSelect }, orderBy: { name: "asc" } });
    const units = await prismaClient.unit.findMany({ where: { id: { in: [...unitIds] } }, select: { id: true, review_phases: phaseSelect } });
    const open = await prismaClient.classNarrative.findMany({ where: { status: ClassNarrativeStatus.EDITOR_REVIEW, class: inUnits }, select: { class_id: true, kind: true, month: true, review_phase: true }, orderBy: { month: "asc" } });
    const gaps = new Map(units.map((unit) => [unit.id, new Map(REVIEW_KINDS.map((kind): [ReviewKind, ReviewGaps] => [kind, { waiting: [], classes: [] }]))]));
    const unitRows = new Map(units.map((unit) => [unit.id, unit.review_phases]));
    const classOf = new Map(classes.map((klass) => [klass.id, klass]));
    const at = (rows: PhaseRow[], kind: ReviewKind, period: Date) => ReviewChainService.inForce(rows.filter((row) => row.kind === kind), period);
    const waits = (chain: ReviewChain, phase: number) => chain.fallback || (chain.unsigned === true && ReviewChainService.current(chain, phase) === chain.phases.length - 1);
    const count = (unitId: string, kind: ReviewKind, period: Date) => {
      const waiting = gaps.get(unitId)!.get(kind)!.waiting;
      const month = formatIsoDate(period).slice(0, 7);
      const same = waiting.find((item) => item.month === month);
      if (same) same.count += 1;
      else waiting.push({ month, count: 1 });
    };
    for (const klass of classes) {
      for (const kind of REVIEW_KINDS) {
        const own = at(klass.review_phases, kind, ReviewChainService.today());
        if (own.length > 0 && ReviewChainService.read(own, kind).unsigned) gaps.get(klass.grade.unit_id!)?.get(kind)?.classes.push(klass.name);
      }
    }
    for (const row of open) {
      const klass = classOf.get(row.class_id)!;
      const kind = classReviewKind(row.kind);
      // A class with its own phases is named on its own above.
      if (at(klass.review_phases, kind, row.month).length > 0) continue;
      const chain = ReviewChainService.read(at(unitRows.get(klass.grade.unit_id!) ?? [], kind, row.month), kind);
      if (!waits(chain, row.review_phase)) continue;
      count(klass.grade.unit_id!, kind, row.month);
    }
    // The IEP reports wait in the phases of the unit, one version for every period.
    const reports = await prismaClient.iepNarrative.findMany({ where: { status: IepNarrativeStatus.EDITOR_REVIEW, report: { student: { class: inUnits } } }, select: { review_phase: true, report: { select: { report_type: true, period_start: true, student: { select: { class: { select: { grade: { select: { unit_id: true } } } } } } } } }, orderBy: { report: { period_start: "asc" } } });
    for (const { review_phase, report } of reports) {
      const unitId = report.student.class?.grade.unit_id;
      if (!unitId || !isNarrativeReport(report.report_type)) continue;
      const kind = IEP_REVIEW_KIND[report.report_type];
      const chain = ReviewChainService.read(at(unitRows.get(unitId) ?? [], kind, ReviewChainService.today()), kind);
      if (waits(chain, review_phase)) count(unitId, kind, report.period_start);
    }
    // A Plan IEP waits only where phases are set: the coordinators decide on the others.
    const programs = await prismaClient.iepProgram.findMany({ where: { status: IepProgramStatus.IN_REVIEW, student: { class: inUnits } }, select: { review_phase: true, semester: { select: { start_date: true } }, student: { select: { class: { select: { grade: { select: { unit_id: true } } } } } } }, orderBy: { semester: { start_date: "asc" } } });
    for (const { review_phase, semester, student } of programs) {
      const unitId = student.class?.grade.unit_id;
      if (!unitId) continue;
      const chain = ReviewChainService.read(at(unitRows.get(unitId) ?? [], ReviewKind.IEP_PROGRAM, ReviewChainService.today()), ReviewKind.IEP_PROGRAM);
      if (!chain.fallback && waits(chain, review_phase)) count(unitId, ReviewKind.IEP_PROGRAM, semester.start_date);
    }
    return gaps;
  }

  // The chain of a unit for a period; with none given, the one used today.
  static async forUnit(unitId: string | null, kind: ReviewKind = ReviewKind.CLASS_REPORT, period?: Date): Promise<ReviewChain> {
    if (!unitId) return noPhases(kind);
    const rows = await prismaClient.unitReviewPhase.findMany({ where: { unit_id: unitId, kind }, ...phaseSelect });
    return ReviewChainService.read(ReviewChainService.inForce(rows, period ?? ReviewChainService.today()), kind);
  }

  // The chain an IEP report of a student is reviewed by, and the users who support the student: they write the report, so they do not review it.
  static async forStudent(studentId: string, kind: ReviewKind): Promise<{ chain: ReviewChain; supporters: Set<string> }> {
    const student = await prismaClient.student.findUnique({ where: { id: studentId }, select: { class: { select: { grade: { select: { unit_id: true } } } }, supports: { select: { member_person_id: true } } } });
    const users = await prismaClient.user.findMany({ where: { central_person_id: { in: student?.supports.map((row) => row.member_person_id) ?? [] } }, select: { id: true } });
    const supporters = new Set(users.map((user) => user.id));
    const full = await ReviewChainService.forUnit(student?.class?.grade.unit_id ?? null, kind);
    return { chain: ReviewChainService.excluding(full, supporters), supporters };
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

  // Who reviews in a phase: its reviewers, each keeping the permission the phase asks for (`rolePermissions`).
  // Nobody else: with no phases set, or none left once the teachers of the class are taken out, the phase waits until Report Setup gives it someone.
  static may(chain: ReviewChain, phase: number, userId: string, permissions: readonly string[]) {
    if (chain.fallback) return false;
    const held = chain.phases[phase];
    return (held?.reviewers ?? []).some((reviewer) => reviewer.id === userId) && holdsRole(chain.kind, held!.role, permissions);
  }

  // Why nobody can decide at the phase, if so: the chain is the one without the teachers of the class.
  static blocked(chain: ReviewChain, phase: number | null): ReviewBlock | null {
    if (chain.fallback) return ReviewBlock.NO_PHASES;
    if (phase !== null && chain.unsigned && phase === chain.phases.length - 1) return ReviewBlock.NO_SIGN_OFF;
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

  // The chain without the users who write the narrative, the teachers of the class or of the student: they do not review it.
  static excluding(chain: ReviewChain, userIds: ReadonlySet<string>): ReviewChain {
    if (chain.fallback || userIds.size === 0) return chain;
    return { ...chain, phases: chain.phases.map((phase) => ({ ...phase, reviewers: phase.reviewers.filter((reviewer) => !userIds.has(reviewer.id)) })) };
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
      if (chain.phases.some((phase) => phase.reviewers.some((reviewer) => reviewer.id === principal.user.id) && holdsRole(chain.kind, phase.role, principal.user.permissions))) return true;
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
  // Only who holds the permission to review or to sign off it, each marked with what they can be: a teacher who only reads or writes is not offered.
  static async candidates(unitId: string, kind: ReviewKind, principal: AuthPrincipal): Promise<ReviewCandidateResponse[]> {
    const unit = await ReviewChainService.unitInScope(unitId, principal);
    const roles = [...rolePermissions(kind, ReviewPhaseRole.REVIEW), ...rolePermissions(kind, ReviewPhaseRole.SIGN_OFF)];
    const users = await prismaClient.user.findMany({
      where: {
        AND: [
          { permissions: { has: ReviewChainService.readPermission(kind) } },
          { permissions: { hasSome: roles } },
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
        can_review: holdsRole(kind, ReviewPhaseRole.REVIEW, user.permissions),
        can_sign_off: holdsRole(kind, ReviewPhaseRole.SIGN_OFF, user.permissions),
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

  // How many phases from the first one stay as they were, with the same reviewers: a narrative that passed them does not pass them again.
  static kept(before: ReviewChain, request: Pick<SetReviewPhasesRequest, "kind" | "phases">): number {
    const count = request.phases.length;
    const same = (index: number) => {
      const old = before.phases[index];
      if (!old || old.role !== reviewPhaseRole(index, count)) return false;
      const ids = new Set(request.phases[index]!.reviewer_ids);
      return old.reviewers.length === ids.size && old.reviewers.every((reviewer) => ids.has(reviewer.id));
    };
    let kept = 0;
    while (kept < count && same(kept)) kept += 1;
    return kept;
  }

  // The narratives with the editor go on from the first phase that changed, without the approvals given from there on, and who holds them now is told.
  private static async restart(tx: Prisma.TransactionClient, open: Prisma.ClassNarrativeWhereInput, kept: number, followsUnit: ReviewKind | null) {
    const rows = await tx.classNarrative.findMany({ where: open, select: { id: true, class_id: true, kind: true, month: true, review_phase: true } });
    // Phases of the unit do not touch a class that has its own for the period.
    const own = followsUnit === null || rows.length === 0 ? [] : await tx.classReviewPhase.findMany({ where: { kind: followsUnit, class_id: { in: rows.map((row) => row.class_id) } }, select: { class_id: true, effective_from: true } });
    for (const row of rows.filter((item) => !own.some((phase) => phase.class_id === item.class_id && phase.effective_from.getTime() <= item.month.getTime()))) {
      const review_phase = Math.min(row.review_phase, kept);
      await tx.classNarrativeApproval.deleteMany({ where: { narrative_id: row.id, phase: { gte: kept } } });
      await tx.classNarrative.update({ where: { id: row.id }, data: { review_phase, version: { increment: 1 } } });
      if (review_phase !== kept) continue;
      const last = await tx.classNarrativeReview.findFirst({ where: { narrative_id: row.id }, orderBy: { created_at: "desc" }, select: { id: true } });
      if (last) await UserNotificationService.reviewers(tx, { classId: row.class_id, kind: row.kind, monthKey: row.month }, last.id, kept === 0 ? UserNotificationKind.CLASS_REPORT_SUBMITTED : UserNotificationKind.CLASS_REPORT_REVIEW_ADVANCED, kept);
    }
  }

  // The same for the IEP reports of the unit with the reviewers. They are not told one by one: what waits for a person is read from the reports.
  private static async restartIep(tx: Prisma.TransactionClient, unitId: string, kind: ReviewKind, kept: number) {
    if (kind === ReviewKind.IEP_PROGRAM) {
      const waiting = { status: IepProgramStatus.IN_REVIEW, student: { class: { grade: { unit_id: unitId } } } };
      await tx.iepProgramApproval.deleteMany({ where: { phase: { gte: kept }, program: waiting } });
      await tx.iepProgram.updateMany({ where: { ...waiting, review_phase: { gt: kept } }, data: { review_phase: kept } });
      await tx.iepProgram.updateMany({ where: waiting, data: { version: { increment: 1 } } });
      return;
    }
    const type = iepTypeOfReview(kind);
    // A week has no phase to go back to: it waits for whoever is set now.
    if (!type) return;
    const open = { status: IepNarrativeStatus.EDITOR_REVIEW, report: { report_type: type, student: { class: { grade: { unit_id: unitId } } } } };
    await tx.iepNarrativeApproval.deleteMany({ where: { phase: { gte: kept }, narrative: open } });
    await tx.iepNarrative.updateMany({ where: { ...open, review_phase: { gt: kept } }, data: { review_phase: kept } });
    await tx.iepNarrative.updateMany({ where: open, data: { version: { increment: 1 } } });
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
    const fits = (id: string, role: ReviewPhaseRole) => (role === ReviewPhaseRole.SIGN_OFF ? candidates.get(id)!.can_sign_off : candidates.get(id)!.can_review);
    if (request.phases.some((phase, position) => phase.reviewer_ids.some((id) => !fits(id, reviewPhaseRole(position, request.phases.length))))) throw new ResponseError(400, isClassReviewKind(request.kind) ? ClassNarrativeErrorMessage.REVIEWER_ROLE : ClassNarrativeErrorMessage.REVIEWER_ROLE_IEP);
    const kept = ReviewChainService.kept(await ReviewChainService.forUnit(unitId, request.kind, from), request);
    await prismaClient.$transaction(async (tx) => {
      await tx.unitReviewPhase.deleteMany({ where: { unit_id: unitId, kind: request.kind, effective_from: from } });
      for (const [position, phase] of request.phases.entries()) {
        await tx.unitReviewPhase.create({ data: { unit_id: unitId, kind: request.kind, position, effective_from: from, updated_by_id: principal.user.id, reviewers: { create: phase.reviewer_ids.map((user_id) => ({ user_id })) } } });
      }
      if (!isClassReviewKind(request.kind)) return ReviewChainService.restartIep(tx, unitId, request.kind, kept);
      const month = { gte: from, ...(next ? { lt: next.effective_from } : {}) };
      await ReviewChainService.restart(tx, { status: ClassNarrativeStatus.EDITOR_REVIEW, kind: reportKindOfReview(request.kind)!, month, class: { grade: { unit_id: unitId } } }, kept, request.kind);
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
    const fits = (id: string, role: ReviewPhaseRole) => (role === ReviewPhaseRole.SIGN_OFF ? candidates.get(id)!.can_sign_off : candidates.get(id)!.can_review);
    if (request.phases.some((phase, position) => phase.reviewer_ids.some((id) => !fits(id, reviewPhaseRole(position, request.phases.length))))) throw new ResponseError(400, ClassNarrativeErrorMessage.REVIEWER_ROLE);
    const kept = ReviewChainService.kept(await ReviewChainService.forClass(classId, reportKindOfReview(request.kind)!, from), request);
    await prismaClient.$transaction(async (tx) => {
      await tx.classReviewPhase.deleteMany({ where: { class_id: classId, kind: request.kind, effective_from: from } });
      for (const [position, phase] of request.phases.entries()) await tx.classReviewPhase.create({ data: { class_id: classId, kind: request.kind, position, effective_from: from, updated_by_id: principal.user.id, reviewers: { create: phase.reviewer_ids.map((user_id) => ({ user_id })) } } });
      const month = { gte: from, ...(next ? { lt: next.effective_from } : {}) };
      await ReviewChainService.restart(tx, { status: ClassNarrativeStatus.EDITOR_REVIEW, kind: reportKindOfReview(request.kind)!, month, class_id: classId }, kept, null);
    });
    return ReviewChainService.getClass(classId, request.kind, principal);
  }
}
