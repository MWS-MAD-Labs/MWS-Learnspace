import { IepErrorMessage, IepWeekReviewSkip } from "../constants/iep";
import { IepEvidenceReview, IepEvidenceStatus } from "../generated/prisma/client";
import { ResponseError } from "../error/response-error";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { parseIsoDate } from "../utils/date";
import type { IepWeekReviewDecisionRequest } from "../validation/iep-evidence-validation";
import { IepAccessService } from "./iep-access-service";
import { IepReportAutomationService } from "./iep-report-automation-service";
import { IepReportNarrativeService } from "./iep-report-narrative-service";
import { IepReportReviewService } from "./iep-report-review-service";
import { IepWeekReviewerService } from "./iep-week-reviewer-service";
import { serializable } from "../utils/iep-transaction";

export type IepWeekReviewResponse = { done: string[]; skipped: { student_id: string; reason: IepWeekReviewSkip }[] };

// What a reviewer decides about the weeks sent for review, a student at a time, one decision being enough: approved, or sent back with the reason to the teacher.
export class IepWeekReviewService {
  static async decide(request: IepWeekReviewDecisionRequest, principal: AuthPrincipal): Promise<IepWeekReviewResponse> {
    const reach = await prismaClient.student.findMany({ where: { AND: [await IepAccessService.reach(principal), { id: { in: request.student_ids } }] }, select: { id: true } });
    const reachable = new Set(reach.map((student) => student.id));
    const week = parseIsoDate(request.week_starting);
    const result: IepWeekReviewResponse = { done: [], skipped: [] };
    // Everything is checked before anything is decided.
    if (request.student_ids.some((id) => !reachable.has(id))) throw new ResponseError(403, "Access denied");
    const reviewers = [...(await IepWeekReviewerService.of(request.student_ids, principal)).values()];
    if (reviewers.some((reviewer) => reviewer.own)) throw new ResponseError(403, IepErrorMessage.WEEK_OWN_STUDENT);
    if (reviewers.some((reviewer) => !reviewer.may)) throw new ResponseError(403, IepErrorMessage.WEEK_NOT_REVIEWER);
    for (const studentId of request.student_ids) {
      const evidence = await prismaClient.iepWeeklyEvidence.findFirst({ where: { student_id: studentId, week_starting: week }, select: { id: true, plan_id: true, status: true, review_status: true } });
      if (!evidence || evidence.status !== IepEvidenceStatus.SUBMITTED || evidence.review_status !== IepEvidenceReview.IN_REVIEW) {
        result.skipped.push({ student_id: studentId, reason: IepWeekReviewSkip.NOT_IN_REVIEW });
        continue;
      }
      const now = new Date();
      const decided = await serializable(async (tx) => {
        // Another reviewer may have decided meanwhile.
        const fresh = await tx.iepWeeklyEvidence.findUnique({ where: { id: evidence.id }, select: { status: true, review_status: true } });
        if (fresh?.status !== IepEvidenceStatus.SUBMITTED || fresh.review_status !== IepEvidenceReview.IN_REVIEW) return null;
        if (request.decision === "APPROVE") {
          await tx.iepWeeklyEvidence.update({ where: { id: evidence.id }, data: { review_status: IepEvidenceReview.APPROVED, review_note: null, reviewed_by: principal.user.id, reviewed_at: now } });
          return true;
        }
        const reopened = await IepReportReviewService.reopenWeek(tx, evidence.plan_id, week, request.note ?? "", principal);
        if (reopened) await tx.iepWeeklyEvidence.update({ where: { id: evidence.id }, data: { reviewed_by: principal.user.id, reviewed_at: now } });
        return reopened;
      });
      if (decided === null) {
        result.skipped.push({ student_id: studentId, reason: IepWeekReviewSkip.NOT_IN_REVIEW });
        continue;
      }
      // The weekly report is approved with the results of its week.
      if (decided && request.decision === "APPROVE") {
        try {
          if (await IepReportAutomationService.settleWeekly(evidence.plan_id, request.week_starting)) {
            await IepReportAutomationService.syncStudent(studentId);
            await IepReportNarrativeService.prefillMonth(evidence.plan_id, request.week_starting);
          }
        } catch (error) {
          logger.error("Weekly report settle failed", { plan_id: evidence.plan_id, error: String(error) });
        }
      }
      if (decided) result.done.push(studentId);
      else result.skipped.push({ student_id: studentId, reason: IepWeekReviewSkip.FINAL });
    }
    return result;
  }
}
