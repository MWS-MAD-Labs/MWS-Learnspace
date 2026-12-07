import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { DELIVERED_BY_SCHEDULE, IepErrorMessage, isDeliveredBySchedule } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepDeliveryState, IepNarrativeDecision, IepReportStatus, IepReviewDecision } from "../generated/prisma/client";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepReportResponse } from "../model/iep-report-model";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import type { IepReportDeliveryRequest } from "../validation/iep-report-validation";
import { loadReadableReport, loadReport, toResponse } from "./iep-report-query";
import { IepReportPublicationService } from "./iep-report-publication-service";
import { IepAccessService } from "./iep-access-service";

const later = (a: string, b: string) => (a > b ? a : b);

// An approved weekly report, or the one of the semester, goes to the guardians on its own: on the last day of its period, or at once when that day has passed. The
// SE teacher of the student can send it sooner.
export class IepReportDeliveryService {
  // What a report is given when the coordinator approves it.
  static scheduled(periodEnd: Date, today = todayIn(SCHOOL_TIME_ZONE)) {
    return { delivery_state: IepDeliveryState.SCHEDULED, send_on: parseIsoDate(later(formatIsoDate(periodEnd), today)), delivery_note: null };
  }

  // What a report is given when a revision is asked: nothing is planned for it until it is approved again.
  static cleared() {
    return { delivery_state: null, send_on: null, delivery_note: null };
  }

  // The job: sends the reports whose day has come, on behalf of the coordinator who approved each (for a weekly report, the plan of its week). A report that cannot go is marked failed with
  // the reason, never left scheduled to fail every hour. Returns how many went.
  static async run(today: string): Promise<number> {
    const due = await prismaClient.iepReport.findMany({
      where: { report_type: { in: [...DELIVERED_BY_SCHEDULE] }, status: IepReportStatus.APPROVED, delivery_state: IepDeliveryState.SCHEDULED, send_on: { lte: parseIsoDate(today) } },
      select: {
        id: true,
        plan_id: true,
        period_start: true,
        reviews: { where: { decision: IepReviewDecision.COORDINATOR_APPROVED }, orderBy: { created_at: "desc" }, take: 1, select: { actor_id: true } },
        // A report approved through its narrative goes in the name of the reviewer who approved last.
        narrative: { select: { reviews: { where: { decision: IepNarrativeDecision.APPROVED }, orderBy: { created_at: "desc" }, take: 1, select: { actor_id: true } } } },
      },
    });
    let sent = 0;
    for (const report of due) {
      // A weekly report is approved with the plan of its week, so it goes in the name of the coordinator who approved that plan.
      const planned = report.plan_id ? (await prismaClient.iepWeekPlan.findUnique({ where: { plan_id_week_starting: { plan_id: report.plan_id, week_starting: report.period_start } }, select: { decided_by_id: true } }))?.decided_by_id : null;
      const approver = report.narrative?.reviews[0]?.actor_id ?? report.reviews[0]?.actor_id ?? planned;
      try {
        if (!approver) throw new ResponseError(409, IepErrorMessage.DELIVERY_NOTE_FAILED);
        await IepReportPublicationService.issue(report.id, null, approver);
        sent += 1;
      } catch (error) {
        const note = error instanceof ResponseError ? IepReportDeliveryService.noteOf(error.message) : IepErrorMessage.DELIVERY_NOTE_FAILED;
        if (!(error instanceof ResponseError)) logger.error("Weekly report delivery failed", { report_id: report.id, error: String(error) });
        await prismaClient.iepReport.update({ where: { id: report.id }, data: { delivery_state: IepDeliveryState.FAILED, delivery_note: note } });
      }
    }
    return sent;
  }

  private static noteOf(message: string): string {
    if (message === IepErrorMessage.REPORT_NO_GUARDIAN) return IepErrorMessage.DELIVERY_NOTE_NO_GUARDIAN;
    if (message === IepErrorMessage.REPORT_STALE) return IepErrorMessage.DELIVERY_NOTE_STALE;
    return message;
  }

  // What the SE teacher of the student can do once the report is approved: send it to the guardians now, before the day it is scheduled for.
  static async set(reportId: string, request: IepReportDeliveryRequest, principal: AuthPrincipal): Promise<IepReportResponse> {
    const found = await loadReadableReport(reportId, principal);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    if (!isDeliveredBySchedule(found.report_type) || found.status !== IepReportStatus.APPROVED) throw new ResponseError(409, IepErrorMessage.DELIVERY_NOT_ALLOWED);
    if (found.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
    await IepReportPublicationService.issue(reportId, { version: request.expected_version, versionId: found.versions[0]!.id }, principal.user.id);
    return toResponse(await loadReport(prismaClient, reportId), principal);
  }
}
