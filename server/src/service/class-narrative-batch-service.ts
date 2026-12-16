import { ClassReportCommand } from "../constants/class-report";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { NarrativeApproveResult, NarrativesWaitingResponse, NarrativeWaitingResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import { ClassNarrativeStatus, ClassReportKind, ReviewKind } from "../generated/prisma/client";
import { formatIsoDate } from "../utils/date";
import type { ApproveNarrativesRequest } from "../validation/class-narrative-validation";
import { ClassNarrativeService } from "./class-narrative-service";
import { ReviewChainService, type ReviewChain } from "./review-chain-service";

// The narratives of every class that wait for one reviewer, and approving several of them together: each one is decided on its own, with every rule of a
// single approval, so one that cannot be approved yet does not hold the others back.
export class ClassNarrativeBatchService {
  // Sent to the editor, held by a phase the person reviews in, and not yet approved by them in it.
  static async waiting(principal: AuthPrincipal): Promise<NarrativesWaitingResponse> {
    const isReviewer = principal.user.permissions.includes(Permission.REPORT_MANAGE) || (await prismaClient.unitReviewPhaseReviewer.count({ where: { user_id: principal.user.id, phase: { kind: ReviewKind.CLASS_REPORT } } })) > 0;
    if (!isReviewer) return { is_reviewer: false, items: [] };
    const rows = await prismaClient.classNarrative.findMany({
      where: { status: ClassNarrativeStatus.EDITOR_REVIEW },
      orderBy: [{ month: "asc" }, { updated_at: "asc" }],
      select: { id: true, class_id: true, kind: true, month: true, semester_id: true, version: true, review_phase: true, updated_at: true, semester: { select: { name: true } }, class: { select: { name: true, grade: { select: { name: true, unit_id: true } } } } },
    });
    const approved = new Set(
      (await prismaClient.classNarrativeApproval.findMany({ where: { user_id: principal.user.id, narrative_id: { in: rows.map((row) => row.id) } }, select: { narrative_id: true, phase: true } })).map((row) => `${row.narrative_id}:${row.phase}`),
    );
    const chains = new Map<string, ReviewChain>();
    const chainOf = async (unitId: string | null) => {
      const key = unitId ?? "";
      if (!chains.has(key)) chains.set(key, await ReviewChainService.forUnit(unitId));
      return chains.get(key)!;
    };
    const waiting: NarrativeWaitingResponse[] = [];
    for (const row of rows) {
      const chain = await chainOf(row.class.grade.unit_id);
      const phase = ReviewChainService.current(chain, row.review_phase);
      if (!ReviewChainService.may(chain, phase, principal.user.id, principal.user.permissions) || approved.has(`${row.id}:${phase}`)) continue;
      waiting.push({
        class: { id: row.class_id, name: row.class.name, grade_name: row.class.grade.name },
        kind: row.kind,
        key: row.kind === ClassReportKind.MONTHLY ? formatIsoDate(row.month).slice(0, 7) : row.semester_id!,
        semester_name: row.semester?.name ?? null,
        version: row.version,
        phase,
        phases: ReviewChainService.count(chain),
        waiting_since: row.updated_at.toISOString(),
      });
    }
    return { is_reviewer: true, items: waiting.slice(0, LIMITS.NARRATIVE_WAITING_MAX) };
  }

  static async approve(request: ApproveNarrativesRequest, principal: AuthPrincipal): Promise<NarrativeApproveResult[]> {
    const results: NarrativeApproveResult[] = [];
    // One at a time: each approval writes the reports of its class in its own transaction.
    for (const item of request.items) {
      const result = { class_id: item.class_id, kind: item.kind, key: item.key };
      try {
        await ClassNarrativeService.decide({ kind: item.kind, classId: item.class_id, key: item.key }, { command: ClassReportCommand.APPROVE, comment: "", expected_version: item.expected_version }, principal);
        results.push({ ...result, approved: true, error: null });
      } catch (error) {
        if (!(error instanceof ResponseError)) throw error;
        results.push({ ...result, approved: false, error: error.message });
      }
    }
    return results;
  }
}
