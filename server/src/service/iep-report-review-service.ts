import { AuthErrorMessage } from "../constants/auth";
import { IepErrorMessage, IepReportQueue, IepReviewCommand, IepReviewStage, IepRevisionMessage, isDeliveredBySchedule } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepAction, IepEvidenceStatus, IepGoalStatus, IepReportStatus, IepReportType, IepReviewDecision, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { reportInclude, type IepReportListResponse, type IepReportResponse } from "../model/iep-report-model";
import { Permission } from "../permissions";
import { serializable } from "../utils/iep-transaction";
import type { IepReportDecisionRequest, IepReportQueueQuery } from "../validation/iep-report-validation";
import { logger } from "../lib/logger";
import { IepAccessService } from "./iep-access-service";
import { IepRevisionService } from "./iep-revision-service";
import { IepReportAutomationService } from "./iep-report-automation-service";
import { IepCoverageService } from "./iep-coverage-service";
import { LIMITS } from "../constants/limits";
import { log } from "./iep-evidence-service";
import { IepReportDeliveryService } from "./iep-report-delivery-service";
import { loadReadableReport, loadReport, reportCore, staleIds, toItem, toResponse } from "./iep-report-query";

const PERMISSION: Record<IepReviewStage, Permission> = {
  [IepReviewStage.COORDINATOR]: Permission.IEP_MANAGE,
  [IepReviewStage.DIRECTOR]: Permission.IEP_APPROVE,
};

// The report status that waits for each stage.
const WAITING: Record<IepReviewStage, IepReportStatus> = {
  [IepReviewStage.COORDINATOR]: IepReportStatus.COORDINATOR_REVIEW,
  [IepReviewStage.DIRECTOR]: IepReportStatus.DIRECTOR_REVIEW,
};

// The report statuses that wait for this person: the stage of each review permission they hold, none for others.
export const reviewStatusesOf = (principal: AuthPrincipal): IepReportStatus[] =>
  Object.values(IepReviewStage)
    .filter((stage) => principal.user.permissions.includes(PERMISSION[stage]))
    .map((stage) => WAITING[stage]);

function assertMay(stage: IepReviewStage, principal: AuthPrincipal) {
  if (!principal.user.permissions.includes(PERMISSION[stage])) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
}

// What the decision is called in the trail, which tells the stage it was made in.
const DECIDED: Record<IepReviewStage, Record<IepReviewCommand, IepReviewDecision>> = {
  [IepReviewStage.COORDINATOR]: {
    [IepReviewCommand.APPROVE]: IepReviewDecision.COORDINATOR_APPROVED,
    [IepReviewCommand.REQUEST_REVISION]: IepReviewDecision.COORDINATOR_REVISION_REQUESTED,
  },
  [IepReviewStage.DIRECTOR]: {
    [IepReviewCommand.APPROVE]: IepReviewDecision.DIRECTOR_APPROVED,
    [IepReviewCommand.REQUEST_REVISION]: IepReviewDecision.DIRECTOR_REVISION_REQUESTED,
  },
};

// A weekly report ends with the coordinator; the monthly, mid semester and semester ones go on to the director.
const afterCoordinator = (report: { report_type: IepReportType }) => (report.report_type === IepReportType.WEEKLY ? IepReportStatus.APPROVED : IepReportStatus.DIRECTOR_REVIEW);

// The review of reports: the coordinator first, then the director for the periodic ones.
export class IepReportReviewService {
  static async decide(reportId: string, stage: IepReviewStage, request: IepReportDecisionRequest, principal: AuthPrincipal): Promise<IepReportResponse> {
    assertMay(stage, principal);
    const found = await loadReadableReport(reportId, principal);
    if (request.command === IepReviewCommand.APPROVE) await IepCoverageService.assertReportReady(found);
    // A revision point by point is for the weekly report, whose week the teacher writes again; the others are told in words.
    const items = request.command === IepReviewCommand.REQUEST_REVISION ? (request.items ?? []) : [];
    if (items.length > 0 && found.report_type !== IepReportType.WEEKLY) throw new ResponseError(400, IepRevisionMessage.WEEKLY_ONLY);
    await serializable(async (tx) => {
      const report = await reportCore(tx, reportId);
      if (report.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (report.versions[0]!.id !== request.expected_report_version_id) throw new ResponseError(409, IepErrorMessage.REPORT_VERSION_MISMATCH);
      if (report.status !== WAITING[stage]) throw new ResponseError(409, IepErrorMessage.REPORT_NOT_IN_REVIEW);
      const approving = request.command === IepReviewCommand.APPROVE;
      // A report whose evidence changed cannot be approved, but a revision can still be asked.
      if (approving && (await staleIds(tx, [report])).has(report.id)) throw new ResponseError(409, IepErrorMessage.REPORT_STALE);
      const next = !approving ? IepReportStatus.REVISION_REQUESTED : stage === IepReviewStage.COORDINATOR ? afterCoordinator(report) : IepReportStatus.APPROVED;
      // A report that ends in approval is scheduled for the guardians once it is approved for good (the coordinator for the weekly one, the
      // director for the one of the semester); a revision at any stage takes the schedule away.
      const delivery = !isDeliveredBySchedule(report.report_type) ? {} : next === IepReportStatus.APPROVED ? IepReportDeliveryService.scheduled(report.period_end) : !approving ? IepReportDeliveryService.cleared() : {};
      await tx.iepReport.update({ where: { id: reportId }, data: { status: next, version: { increment: 1 }, ...delivery } });
      if (items.length > 0) await IepRevisionService.assertTargets(tx, report.plan_id!, report.period_start, items);
      const comment = request.command === IepReviewCommand.REQUEST_REVISION ? ((request.comment ?? "") === "" ? null : request.comment!) : null;
      const review = await tx.iepReportReview.create({
        data: {
          report_id: reportId,
          report_version_id: report.versions[0]!.id,
          decision: DECIDED[stage][request.command],
          comment,
          actor_id: principal.user.id,
        },
      });
      if (items.length > 0) await IepRevisionService.create(tx, review.id, reportId, items);
      // A revision asked on a weekly report opens its week again, so the teacher can write it right away.
      if (request.command === IepReviewCommand.REQUEST_REVISION && report.report_type === IepReportType.WEEKLY && report.plan_id) {
        await IepReportReviewService.reopenWeek(tx, report.plan_id, report.period_start, comment ?? `${items.length} ${IepRevisionMessage.POINTS_WORD}`, principal);
      }
    });
    // An approved weekly report counts toward the monthly, mid semester and semester ones, which follow it.
    if (request.command === IepReviewCommand.APPROVE && found.report_type === IepReportType.WEEKLY) {
      try {
        await IepReportAutomationService.syncStudent(found.student_id);
      } catch (error) {
        logger.error("Summary reports failed", { student_id: found.student_id, error: String(error) });
      }
    }
    return toResponse(await loadReport(prismaClient, reportId), principal);
  }

  // The week of the report goes back to a draft with the words of the coordinator as the reason, unless a goal was achieved by it: an
  // achievement is final, so that week stays as it was and the comment alone says what to change.
  private static async reopenWeek(tx: Prisma.TransactionClient, planId: string, week: Date, comment: string, principal: AuthPrincipal) {
    const evidence = await tx.iepWeeklyEvidence.findUnique({ where: { plan_id_week_starting: { plan_id: planId, week_starting: week } }, select: { id: true, status: true } });
    if (!evidence || evidence.status !== IepEvidenceStatus.SUBMITTED) return;
    const confirmed = (await tx.iepEvidenceEntry.findMany({ where: { evidence_id: evidence.id, achievement_confirmed: true }, select: { goal_id: true } })).map((entry) => entry.goal_id);
    if (confirmed.length > 0 && (await tx.iepGoal.count({ where: { id: { in: confirmed }, status: IepGoalStatus.ACHIEVED } })) > 0) return;
    await tx.iepWeeklyEvidence.update({ where: { id: evidence.id }, data: { status: IepEvidenceStatus.DRAFT, submitted_at: null, version: { increment: 1 } } });
    await log(tx, planId, evidence.id, null, IepAction.EVIDENCE_REOPENED, principal, `${IepErrorMessage.REVISION_REASON_PREFIX} ${comment}`.slice(0, LIMITS.IEP_REASON_MAX));
  }

  // The reports a reviewer is to look at, the students of their unit only. The director never sees weekly reports.
  static async queue(query: IepReportQueueQuery, principal: AuthPrincipal): Promise<IepReportListResponse> {
    assertMay(query.stage, principal);
    const status: Prisma.IepReportWhereInput =
      query.queue === IepReportQueue.AWAITING
        ? { status: WAITING[query.stage] }
        : query.queue === IepReportQueue.REVISION_REQUESTED
          ? { status: IepReportStatus.REVISION_REQUESTED }
          : query.queue === IepReportQueue.APPROVED
            ? { status: IepReportStatus.APPROVED }
            : { status: { not: IepReportStatus.GENERATED } };
    const where: Prisma.IepReportWhereInput = {
      ...status,
      student: await IepAccessService.reach(principal),
      ...(query.report_type ? { report_type: query.report_type } : {}),
      ...(query.stage === IepReviewStage.DIRECTOR ? { AND: [{ report_type: { not: IepReportType.WEEKLY } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      prismaClient.iepReport.findMany({ where, include: reportInclude, orderBy: [{ updated_at: "asc" }, { id: "asc" }], skip: (query.page - 1) * query.size, take: query.size }),
      prismaClient.iepReport.count({ where }),
    ]);
    const stale = await staleIds(prismaClient, rows);
    return { items: rows.map((row) => toItem(row, stale)), paging: { page: query.page, size: query.size, total, total_pages: Math.ceil(total / query.size) } };
  }
}
