import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { AuthErrorMessage } from "../constants/auth";
import { LIMITS } from "../constants/limits";
import { MtssErrorMessage } from "../constants/mtss";
import { ResponseError } from "../error/response-error";
import { MtssAction, MtssCaseStatus, MtssDecisionStatus, MtssDecisionType, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { pagingOf, type MtssDecisionResponse, type MtssPaging } from "../model/mtss-model";
import { addDays, formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import { decisionResult } from "../utils/mtss-decision";
import type { MtssDecideRequest, MtssDecisionQuery, MtssProposeRequest, MtssRejectRequest } from "../validation/mtss-validation";
import { MtssAccessService } from "./mtss-access-service";

const person = { select: { central_person_id: true, full_name: true, email: true } } as const;
const include = {
  case: { select: { id: true, case_number: true, student: { select: { id: true, full_name: true } } } },
  proposed_by: person,
  decided_by: person,
} satisfies Prisma.MtssDecisionInclude;
type Row = Prisma.MtssDecisionGetPayload<{ include: typeof include }>;

const ref = (user: { central_person_id: string; full_name: string | null; email: string }) => ({ person_id: user.central_person_id, name: user.full_name ?? user.email });

const toResponse = (row: Row, principal: AuthPrincipal): MtssDecisionResponse => {
  const waiting = row.status === MtssDecisionStatus.PROPOSED;
  return {
    id: row.id,
    case: row.case,
    type: row.type,
    status: row.status,
    from_tier: row.from_tier,
    to_tier: row.to_tier,
    to_status: row.to_status,
    rationale: row.rationale,
    closure_reason: row.closure_reason,
    next_review_at: row.next_review_at ? formatIsoDate(row.next_review_at) : null,
    proposed_by: ref(row.proposed_by),
    proposed_at: row.proposed_at.toISOString(),
    decided_by: row.decided_by ? ref(row.decided_by) : null,
    decided_at: row.decided_at ? row.decided_at.toISOString() : null,
    decision_note: row.decision_note,
    version: row.version,
    can_decide: waiting && MtssAccessService.isManager(principal) && row.proposed_by_id !== principal.user.id,
    can_withdraw: waiting && row.proposed_by_id === principal.user.id,
  };
};

// What the team decides about a case. A decision is proposed by the team, then a manager other than the proposer approves it
// (the case takes its tier and status) or refuses it. One decision waits at a time for a case.
export class MtssDecisionService {
  static async forCase(caseId: string, principal: AuthPrincipal): Promise<{ items: MtssDecisionResponse[] }> {
    const found = await prismaClient.mtssCase.findUnique({ where: { id: caseId }, select: { student_id: true } });
    if (!found) throw new ResponseError(404, MtssErrorMessage.CASE_NOT_FOUND);
    if (!(await MtssAccessService.inReach(found.student_id, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const rows = await prismaClient.mtssDecision.findMany({ where: { case_id: caseId }, include, orderBy: { proposed_at: "desc" } });
    return { items: rows.map((row) => toResponse(row, principal)) };
  }

  // The decisions of the students of a manager's unit, waiting ones by default.
  static async queue(query: MtssDecisionQuery, principal: AuthPrincipal): Promise<{ items: MtssDecisionResponse[]; paging: MtssPaging }> {
    const where: Prisma.MtssDecisionWhereInput = { status: query.status, case: { student: await MtssAccessService.reach(principal) } };
    const [total, rows] = await Promise.all([
      prismaClient.mtssDecision.count({ where }),
      prismaClient.mtssDecision.findMany({ where, include, orderBy: { proposed_at: "asc" }, skip: (query.page - 1) * query.size, take: query.size }),
    ]);
    return { items: rows.map((row) => toResponse(row, principal)), paging: pagingOf(query.page, query.size, total) };
  }

  static async propose(caseId: string, request: MtssProposeRequest, principal: AuthPrincipal): Promise<MtssDecisionResponse> {
    if (!MtssAccessService.canWriteCases(principal)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const found = await prismaClient.mtssCase.findUnique({
      where: { id: caseId },
      select: { student_id: true, status: true, tier: true, members: { select: { user_id: true } } },
    });
    if (!found) throw new ResponseError(404, MtssErrorMessage.CASE_NOT_FOUND);
    if (!(await MtssAccessService.inReach(found.student_id, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    if (!MtssAccessService.canEditCase(found.members.map((member) => member.user_id), principal)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);

    if (request.next_review_at !== null) {
      const today = todayIn(SCHOOL_TIME_ZONE);
      if (request.next_review_at <= today) throw new ResponseError(400, MtssErrorMessage.REVIEW_DATE_PAST);
      if (request.next_review_at > addDays(today, LIMITS.MTSS_REVIEW_DAYS_MAX)) throw new ResponseError(400, MtssErrorMessage.REVIEW_DATE_FAR);
    }

    const id = await serializable(async (tx) => {
      const current = await tx.mtssCase.findUnique({ where: { id: caseId }, select: { status: true, tier: true } });
      if (!current) throw new ResponseError(404, MtssErrorMessage.CASE_NOT_FOUND);
      if (current.status === MtssCaseStatus.CLOSED) throw new ResponseError(409, MtssErrorMessage.CASE_CLOSED);
      const result = decisionResult(request.type, current.tier);
      if (!result) throw new ResponseError(409, MtssErrorMessage.DECISION_NOT_ALLOWED);
      const waiting = await tx.mtssDecision.count({ where: { case_id: caseId, status: MtssDecisionStatus.PROPOSED } });
      if (waiting > 0) throw new ResponseError(409, MtssErrorMessage.DECISION_PENDING);
      const created = await tx.mtssDecision.create({
        data: {
          case_id: caseId,
          type: request.type,
          from_tier: current.tier,
          to_tier: result.tier,
          to_status: result.status,
          rationale: request.rationale,
          closure_reason: request.closure_reason,
          next_review_at: request.next_review_at ? parseIsoDate(request.next_review_at) : null,
          proposed_by_id: principal.user.id,
        },
        select: { id: true },
      });
      await tx.mtssChange.create({ data: { case_id: caseId, action: MtssAction.DECISION_PROPOSED, reason: request.type, changed_by_id: principal.user.id } });
      return created.id;
    });
    return MtssDecisionService.get(id, principal);
  }

  static async get(id: string, principal: AuthPrincipal): Promise<MtssDecisionResponse> {
    const row = await prismaClient.mtssDecision.findUnique({ where: { id }, include });
    if (!row) throw new ResponseError(404, MtssErrorMessage.DECISION_NOT_FOUND);
    if (!(await MtssAccessService.inReach(row.case.student.id, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    return toResponse(row, principal);
  }

  // The decision, with its student in reach checked, as the writes below read it.
  private static async load(id: string, principal: AuthPrincipal) {
    const found = await prismaClient.mtssDecision.findUnique({ where: { id }, select: { case: { select: { student_id: true } } } });
    if (!found) throw new ResponseError(404, MtssErrorMessage.DECISION_NOT_FOUND);
    if (!(await MtssAccessService.inReach(found.case.student_id, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
  }

  // A manager other than the proposer approves: the case takes the tier, the status, and the review date, or is closed.
  static async approve(id: string, request: MtssDecideRequest, principal: AuthPrincipal): Promise<MtssDecisionResponse> {
    if (!MtssAccessService.isManager(principal)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await MtssDecisionService.load(id, principal);
    await serializable(async (tx) => {
      const decision = await tx.mtssDecision.findUnique({ where: { id } });
      if (!decision) throw new ResponseError(404, MtssErrorMessage.DECISION_NOT_FOUND);
      if (decision.status !== MtssDecisionStatus.PROPOSED) throw new ResponseError(409, MtssErrorMessage.DECISION_NOT_PENDING);
      if (decision.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      if (decision.proposed_by_id === principal.user.id) throw new ResponseError(403, MtssErrorMessage.DECISION_OWN);
      const current = await tx.mtssCase.findUnique({ where: { id: decision.case_id }, select: { tier: true, status: true } });
      if (!current) throw new ResponseError(404, MtssErrorMessage.CASE_NOT_FOUND);
      if (current.status === MtssCaseStatus.CLOSED) throw new ResponseError(409, MtssErrorMessage.CASE_CLOSED);
      // The case is as the proposal saw it, or the proposal is stale.
      if (current.tier !== decision.from_tier || decisionResult(decision.type, current.tier) === null) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      const closing = decision.type === MtssDecisionType.CLOSE;
      await tx.mtssCase.update({
        where: { id: decision.case_id },
        data: {
          tier: decision.to_tier,
          status: decision.to_status,
          next_review_at: closing ? null : decision.next_review_at,
          ...(closing ? { closed_at: new Date(), closure_reason: decision.closure_reason } : {}),
          version: { increment: 1 },
        },
      });
      await tx.mtssDecision.update({ where: { id }, data: { status: MtssDecisionStatus.APPROVED, decided_by_id: principal.user.id, decided_at: new Date(), version: { increment: 1 } } });
      await tx.mtssChange.create({ data: { case_id: decision.case_id, action: MtssAction.DECISION_APPROVED, reason: decision.type, changed_by_id: principal.user.id } });
    });
    return MtssDecisionService.get(id, principal);
  }

  static async reject(id: string, request: MtssRejectRequest, principal: AuthPrincipal): Promise<MtssDecisionResponse> {
    if (!MtssAccessService.isManager(principal)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await MtssDecisionService.load(id, principal);
    await serializable(async (tx) => {
      const decision = await tx.mtssDecision.findUnique({ where: { id }, select: { status: true, version: true, proposed_by_id: true, case_id: true, type: true } });
      if (!decision) throw new ResponseError(404, MtssErrorMessage.DECISION_NOT_FOUND);
      if (decision.status !== MtssDecisionStatus.PROPOSED) throw new ResponseError(409, MtssErrorMessage.DECISION_NOT_PENDING);
      if (decision.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      if (decision.proposed_by_id === principal.user.id) throw new ResponseError(403, MtssErrorMessage.DECISION_OWN);
      await tx.mtssDecision.update({
        where: { id },
        data: { status: MtssDecisionStatus.REJECTED, decided_by_id: principal.user.id, decided_at: new Date(), decision_note: request.note, version: { increment: 1 } },
      });
      await tx.mtssChange.create({ data: { case_id: decision.case_id, action: MtssAction.DECISION_REJECTED, reason: request.note, changed_by_id: principal.user.id } });
    });
    return MtssDecisionService.get(id, principal);
  }

  // Only the person who proposed a decision takes it back, while it waits.
  static async withdraw(id: string, request: MtssDecideRequest, principal: AuthPrincipal): Promise<MtssDecisionResponse> {
    if (!MtssAccessService.canWriteCases(principal)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await MtssDecisionService.load(id, principal);
    await serializable(async (tx) => {
      const decision = await tx.mtssDecision.findUnique({ where: { id }, select: { status: true, version: true, proposed_by_id: true, case_id: true, type: true } });
      if (!decision) throw new ResponseError(404, MtssErrorMessage.DECISION_NOT_FOUND);
      if (decision.proposed_by_id !== principal.user.id) throw new ResponseError(403, MtssErrorMessage.DECISION_NOT_YOURS);
      if (decision.status !== MtssDecisionStatus.PROPOSED) throw new ResponseError(409, MtssErrorMessage.DECISION_NOT_PENDING);
      if (decision.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      await tx.mtssDecision.update({ where: { id }, data: { status: MtssDecisionStatus.WITHDRAWN, decided_at: new Date(), version: { increment: 1 } } });
      await tx.mtssChange.create({ data: { case_id: decision.case_id, action: MtssAction.DECISION_WITHDRAWN, reason: decision.type, changed_by_id: principal.user.id } });
    });
    return MtssDecisionService.get(id, principal);
  }
}
