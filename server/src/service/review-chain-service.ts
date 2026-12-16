import { ResponseError } from "../error/response-error";
import { AuthErrorMessage } from "../constants/auth";
import { ClassNarrativeErrorMessage } from "../constants/class-narrative";
import { classReviewKind, isClassReviewKind, REVIEW_KINDS } from "../constants/iep-narrative";
import { LIMITS } from "../constants/limits";
import { ClassNarrativeStatus, ClassReportKind, ReviewKind } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ReviewCandidateResponse, ReviewChainResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import type { SetReviewPhasesRequest } from "../validation/class-narrative-validation";
import { UnitScopeService } from "./unit-scope-service";

type Phases = ReviewChainResponse["phases"];

// The phases of a unit; a unit without any has one phase held by whoever has report.manage (fallback).
export type ReviewChain = { fallback: boolean; phases: Phases };

const FALLBACK: ReviewChain = { fallback: true, phases: [] };
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
export const phaseSelect = { select: { kind: true, position: true, name: true, reviewers: { select: { user: { select: { id: true, full_name: true, email: true } } } } }, orderBy: { position: "asc" as const } };

type PhaseRow = { kind?: ReviewKind; position: number; name?: string | null; reviewers: { user: { id: string; full_name: string | null; email: string } }[] };

// The phases a narrative goes through with the editor, per unit: SD may have three phases one after the other, each with its reviewers, and TK two.
export class ReviewChainService {
  static read(rows: PhaseRow[] | undefined): ReviewChain {
    if (!rows || rows.length === 0) return FALLBACK;
    return { fallback: false, phases: rows.map((row) => ({ position: row.position, name: row.name ?? null, reviewers: row.reviewers.map((entry) => ({ id: entry.user.id, name: entry.user.full_name ?? entry.user.email })).sort(byName) })) };
  }

  // Every kind of document of a unit with its phases, in the order of the kinds; a kind with none has an empty list.
  static chains(rows: PhaseRow[] | undefined) {
    return REVIEW_KINDS.map((kind) => ({ kind, phases: ReviewChainService.read(rows?.filter((row) => row.kind === kind)).phases }));
  }

  static async forUnit(unitId: string | null, kind: ReviewKind = ReviewKind.CLASS_REPORT): Promise<ReviewChain> {
    if (!unitId) return FALLBACK;
    return ReviewChainService.read(await prismaClient.unitReviewPhase.findMany({ where: { unit_id: unitId, kind }, ...phaseSelect }));
  }

  // Whether the unit of the student has phases for this kind of IEP report: then the report is reviewed through its narrative, by those phases.
  // Where it has none the report keeps the earlier review (coordinator, then director) until that is taken away.
  static async reviewedByNarrative(studentId: string, kind: ReviewKind): Promise<boolean> {
    const student = await prismaClient.student.findUnique({ where: { id: studentId }, select: { class: { select: { grade: { select: { unit_id: true } } } } } });
    const unitId = student?.class?.grade.unit_id;
    return unitId ? (await prismaClient.unitReviewPhase.count({ where: { unit_id: unitId, kind } })) > 0 : false;
  }

  // The chain of the unit of a class for one kind of its reports.
  static async forClass(classId: string, kind: ClassReportKind): Promise<ReviewChain> {
    const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade: { select: { unit_id: true } } } });
    return ReviewChainService.forUnit(klass.grade.unit_id, classReviewKind(kind));
  }

  static count(chain: ReviewChain) {
    return Math.max(1, chain.phases.length);
  }

  // The phase that holds the narrative, kept inside the chain if the unit shortened it meanwhile.
  static current(chain: ReviewChain, index: number) {
    return Math.min(index, ReviewChainService.count(chain) - 1);
  }

  // Who reviews in a phase: its reviewers, or, with no phases set or none left once the teachers of the class are taken out, whoever has report.manage.
  static may(chain: ReviewChain, phase: number, userId: string, permissions: readonly string[]) {
    const reviewers = chain.fallback ? [] : (chain.phases[phase]?.reviewers ?? []);
    if (reviewers.length === 0) return permissions.includes(Permission.REPORT_MANAGE);
    return reviewers.some((reviewer) => reviewer.id === userId);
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
  static async forNarrative(classId: string, kind: ClassReportKind): Promise<{ chain: ReviewChain; full: ReviewChain; teachers: Set<string> }> {
    const teachers = (await ReviewChainService.teachersOf([classId])).get(classId) ?? new Set<string>();
    const full = await ReviewChainService.forClass(classId, kind);
    return { chain: ReviewChainService.excluding(full, teachers), full, teachers };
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
  static async candidates(unitId: string, kind: ReviewKind, principal: AuthPrincipal): Promise<ReviewCandidateResponse[]> {
    const unit = await ReviewChainService.unitInScope(unitId, principal);
    const users = await prismaClient.user.findMany({
      where: { permissions: { has: ReviewChainService.readPermission(kind) }, OR: [{ unit_central_id: unit.central_id }, { permissions: { has: Permission.SCOPE_ORGANIZATION } }] },
      select: { id: true, full_name: true, email: true },
      take: LIMITS.REVIEW_CANDIDATES_MAX,
    });
    return users.map((user) => ({ id: user.id, name: user.full_name ?? user.email })).sort(byName);
  }

  static async get(unitId: string, kind: ReviewKind = ReviewKind.CLASS_REPORT): Promise<ReviewChainResponse> {
    const chain = await ReviewChainService.forUnit(unitId, kind);
    return { unit_id: unitId, kind, phases: chain.phases };
  }

  static async set(unitId: string, request: SetReviewPhasesRequest, principal: AuthPrincipal): Promise<ReviewChainResponse> {
    await ReviewChainService.unitInScope(unitId, principal);
    const wanted = request.phases.flatMap((phase) => phase.reviewer_ids);
    const allowed = new Set((await ReviewChainService.candidates(unitId, request.kind, principal)).map((candidate) => candidate.id));
    if (wanted.some((id) => !allowed.has(id))) throw new ResponseError(400, ClassNarrativeErrorMessage.REVIEWER_INVALID);
    await prismaClient.$transaction(async (tx) => {
      await tx.unitReviewPhase.deleteMany({ where: { unit_id: unitId, kind: request.kind } });
      for (const [position, phase] of request.phases.entries()) {
        await tx.unitReviewPhase.create({ data: { unit_id: unitId, kind: request.kind, position, name: phase.name || null, updated_by_id: principal.user.id, reviewers: { create: phase.reviewer_ids.map((user_id) => ({ user_id })) } } });
      }
      // A narrative with the editor starts again from the first phase: its approvals were for another chain. The IEP narratives do the same in their own service.
      if (!isClassReviewKind(request.kind)) return;
      const kinds = request.kind === ReviewKind.CLASS_REPORT ? [ClassReportKind.MONTHLY] : [ClassReportKind.MID_SEMESTER, ClassReportKind.SEMESTER];
      const open = { status: ClassNarrativeStatus.EDITOR_REVIEW, kind: { in: kinds }, class: { grade: { unit_id: unitId } } };
      await tx.classNarrativeApproval.deleteMany({ where: { narrative: open } });
      await tx.classNarrative.updateMany({ where: open, data: { review_phase: 0, version: { increment: 1 } } });
    });
    return ReviewChainService.get(unitId, request.kind);
  }
}
