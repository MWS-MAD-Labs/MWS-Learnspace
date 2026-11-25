import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { DELIVERED_BY_SCHEDULE, IepDeliveryAction, IepErrorMessage, isDeliveredBySchedule } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepDeliveryState, IepReportStatus, IepReviewDecision } from "../generated/prisma/client";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepReportResponse } from "../model/iep-report-model";
import { addDays, formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import type { IepReportDeliveryRequest } from "../validation/iep-report-validation";
import { loadReadableReport, loadReport, reportCore, toResponse } from "./iep-report-query";
import { IepReportPublicationService } from "./iep-report-publication-service";
import { IepAccessService } from "./iep-access-service";
import { serializable } from "../utils/iep-transaction";

const later = (a: string, b: string) => (a > b ? a : b);

// An approved weekly report, or the one of the semester, goes to the guardians on its own: on the last day of its period, or at once when that day has passed. The
// coordinator can send it sooner, hold it back, or choose another day.
export class IepReportDeliveryService {
  // What a report is given when the coordinator approves it.
  static scheduled(periodEnd: Date, today = todayIn(SCHOOL_TIME_ZONE)) {
    return { delivery_state: IepDeliveryState.SCHEDULED, send_on: parseIsoDate(later(formatIsoDate(periodEnd), today)), delivery_note: null };
  }

  // What a report is given when a revision is asked: nothing is planned for it until it is approved again.
  static cleared() {
    return { delivery_state: null, send_on: null, delivery_note: null };
  }

  // The job: sends the reports whose day has come, on behalf of the coordinator who approved each. A report that cannot go is marked failed with
  // the reason, never left scheduled to fail every hour. Returns how many went.
  static async run(today: string): Promise<number> {
    const due = await prismaClient.iepReport.findMany({
      where: { report_type: { in: [...DELIVERED_BY_SCHEDULE] }, status: IepReportStatus.APPROVED, delivery_state: IepDeliveryState.SCHEDULED, send_on: { lte: parseIsoDate(today) } },
      select: { id: true, reviews: { where: { decision: IepReviewDecision.COORDINATOR_APPROVED }, orderBy: { created_at: "desc" }, take: 1, select: { actor_id: true } } },
    });
    let sent = 0;
    for (const report of due) {
      const approver = report.reviews[0]?.actor_id;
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

  // What the coordinator decides: send it now, hold it, or choose the day.
  static async set(reportId: string, request: IepReportDeliveryRequest, principal: AuthPrincipal): Promise<IepReportResponse> {
    const found = await loadReadableReport(reportId, principal);
    await IepAccessService.assertCanGuide(found.student_id, principal);
    if (!isDeliveredBySchedule(found.report_type) || found.status !== IepReportStatus.APPROVED) throw new ResponseError(409, IepErrorMessage.DELIVERY_NOT_ALLOWED);
    if (found.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
    if (request.action === IepDeliveryAction.SEND_NOW) {
      await IepReportPublicationService.issue(reportId, { version: request.expected_version, versionId: found.versions[0]!.id }, principal.user.id);
      return toResponse(await loadReport(prismaClient, reportId), principal);
    }
    const today = todayIn(SCHOOL_TIME_ZONE);
    if (request.action === IepDeliveryAction.SCHEDULE && (request.send_on < today || request.send_on > addDays(today, LIMITS.IEP_DELIVERY_DAYS_MAX))) {
      throw new ResponseError(400, IepErrorMessage.DELIVERY_DATE_INVALID);
    }
    await serializable(async (tx) => {
      const report = await reportCore(tx, reportId);
      if (report.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (await tx.iepReportPublication.findUnique({ where: { report_version_id: report.versions[0]!.id }, select: { id: true } })) throw new ResponseError(409, IepErrorMessage.REPORT_ALREADY_PUBLISHED);
      await tx.iepReport.update({
        where: { id: reportId },
        data: request.action === IepDeliveryAction.HOLD ? { delivery_state: IepDeliveryState.HELD, delivery_note: null } : { delivery_state: IepDeliveryState.SCHEDULED, send_on: parseIsoDate(request.send_on), delivery_note: null },
      });
    });
    return toResponse(await loadReport(prismaClient, reportId), principal);
  }
}
