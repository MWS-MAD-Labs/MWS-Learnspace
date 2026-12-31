import { IepErrorMessage, IepReportQueue } from "../constants/iep";
import { IepAction, IepEvidenceReview, IepEvidenceStatus, IepGoalStatus, IepNarrativeStatus, IepReportStatus, IepReportType, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { formatIsoDate, parseIsoDate } from "../utils/date";
import type { AuthPrincipal } from "../model/auth-model";
import { reportInclude, type IepReportPeriodsResponse, type IepReportQueueResponse } from "../model/iep-report-model";
import type { IepReportQueueQuery } from "../validation/iep-report-validation";
import { IepAccessService } from "./iep-access-service";
import { LIMITS } from "../constants/limits";
import { log } from "./iep-evidence-service";
import { IEP_NARRATIVE_PARTS, IEP_REVIEW_KIND, isNarrativeReport } from "../constants/iep-narrative";
import { ReviewChainService } from "./review-chain-service";
import { staleIds, toItem } from "./iep-report-query";

// The ids of the reports that wait for this person: in review, in a phase of the unit where they are a reviewer who has not approved yet. Never the reports of
// a student they support.
export async function awaitingReportIds(principal: AuthPrincipal): Promise<string[]> {
  const rows = await prismaClient.iepReport.findMany({
    where: { status: IepReportStatus.EDITOR_REVIEW, report_type: { not: IepReportType.WEEKLY }, narrative: { is: { status: IepNarrativeStatus.EDITOR_REVIEW } }, student: { AND: [await IepAccessService.reach(principal), { supports: { none: { member_person_id: principal.claims.sub } } }] } },
    select: { id: true, report_type: true, student: { select: { class: { select: { grade: { select: { unit_id: true } } } } } }, narrative: { select: { review_phase: true, approvals: { where: { user_id: principal.user.id }, select: { phase: true } } } } },
    take: LIMITS.IEP_REVIEW_AWAITING_MAX,
  });
  const chains = new Map<string, Awaited<ReturnType<typeof ReviewChainService.forUnit>>>();
  const ids: string[] = [];
  for (const row of rows) {
    const unitId = row.student.class?.grade.unit_id ?? null;
    if (!isNarrativeReport(row.report_type)) continue;
    const kind = IEP_REVIEW_KIND[row.report_type];
    const key = `${unitId}:${kind}`;
    if (!chains.has(key)) chains.set(key, await ReviewChainService.forUnit(unitId, kind));
    const chain = chains.get(key)!;
    if (chain.fallback || !row.narrative) continue;
    const phase = ReviewChainService.current(chain, row.narrative.review_phase);
    if (row.narrative.approvals.some((approval) => approval.phase === phase)) continue;
    if (ReviewChainService.may(chain, phase, principal.user.id, principal.user.permissions)) ids.push(row.id);
  }
  return ids;
}

// The review of IEP reports is the review of their narrative (IepReportNarrativeService); this keeps what is left around it: a week opened again
// when its report is sent back, and the queue of the reports a reviewer is to look at.
export class IepReportReviewService {
  // The week of the report goes back to a draft with the words of the coordinator as the reason, unless a goal was achieved by it: an
  // achievement is final, so that week stays as it was and the comment alone says what to change.
  static async reopenWeek(tx: Prisma.TransactionClient, planId: string, week: Date, comment: string, principal: AuthPrincipal): Promise<boolean> {
    const evidence = await tx.iepWeeklyEvidence.findUnique({ where: { plan_id_week_starting: { plan_id: planId, week_starting: week } }, select: { id: true, status: true } });
    if (!evidence || evidence.status !== IepEvidenceStatus.SUBMITTED) return false;
    const confirmed = (await tx.iepEvidenceEntry.findMany({ where: { evidence_id: evidence.id, achievement_confirmed: true }, select: { goal_id: true } })).map((entry) => entry.goal_id);
    if (confirmed.length > 0 && (await tx.iepGoal.count({ where: { id: { in: confirmed }, status: IepGoalStatus.ACHIEVED } })) > 0) return false;
    await tx.iepWeeklyEvidence.update({ where: { id: evidence.id }, data: { status: IepEvidenceStatus.DRAFT, submitted_at: null, review_status: IepEvidenceReview.REVISION_REQUESTED, review_note: comment.slice(0, 1000), version: { increment: 1 } } });
    await log(tx, planId, evidence.id, null, IepAction.EVIDENCE_REOPENED, principal, `${IepErrorMessage.REVISION_REASON_PREFIX} ${comment}`.slice(0, LIMITS.IEP_REASON_MAX));
    return true;
  }

  // The periods of one kind of report that the students of the person have a report for, newest first.
  static async periods(type: IepReportType, principal: AuthPrincipal): Promise<IepReportPeriodsResponse> {
    const rows = await prismaClient.iepReport.groupBy({
      by: ["period_start", "period_end"],
      where: { report_type: type, student: await IepAccessService.reach(principal) },
      orderBy: { period_start: "desc" },
      take: LIMITS.IEP_REPORT_PERIODS_MAX,
    });
    return { items: rows.map((row) => ({ period_start: formatIsoDate(row.period_start), period_end: formatIsoDate(row.period_end) })) };
  }

  // The reports a reviewer is to look at, the students of their unit only: those waiting for them, or the ones that went through review.
  static async queue(query: IepReportQueueQuery, principal: AuthPrincipal): Promise<IepReportQueueResponse> {
    // The reports of one period of every student are all of them, whatever their status; the lists by queue are the ones a reviewer works from.
    const status: Prisma.IepReportWhereInput = query.period_start
      ? { period_start: parseIsoDate(query.period_start) }
      : query.queue === IepReportQueue.AWAITING
        ? { id: { in: await awaitingReportIds(principal) } }
        : query.queue === IepReportQueue.REVISION_REQUESTED
          ? { status: IepReportStatus.REVISION_REQUESTED }
          : query.queue === IepReportQueue.APPROVED
            ? { status: IepReportStatus.APPROVED }
            : { status: { not: IepReportStatus.GENERATED } };
    const where: Prisma.IepReportWhereInput = { ...status, student: await IepAccessService.reach(principal), ...(query.report_type ? { report_type: query.report_type } : {}) };
    const [rows, total] = await Promise.all([
      prismaClient.iepReport.findMany({ where, include: reportInclude, orderBy: query.period_start ? [{ student: { full_name: "asc" } }, { id: "asc" }] : [{ updated_at: "asc" }, { id: "asc" }], skip: (query.page - 1) * query.size, take: query.size }),
      prismaClient.iepReport.count({ where }),
    ]);
    const stale = await staleIds(prismaClient, rows);
    const narratives = await prismaClient.iepNarrative.findMany({ where: { report_id: { in: rows.map((row) => row.id) } }, select: { report_id: true, status: true, sections: { where: { done_at: { not: null } }, select: { id: true } } } });
    const narrativeOf = new Map(narratives.map((row) => [row.report_id, row]));
    return {
      items: rows.map((row) => {
        const narrative = narrativeOf.get(row.id);
        return { ...toItem(row, stale), narrative: { status: narrative?.status ?? null, done: narrative?.sections.length ?? 0, total: isNarrativeReport(row.report_type) ? IEP_NARRATIVE_PARTS[row.report_type].length : 0 } };
      }),
      paging: { page: query.page, size: query.size, total, total_pages: Math.ceil(total / query.size) },
    };
  }
}
