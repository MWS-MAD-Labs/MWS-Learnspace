import { ClassReportDecision, ClassReportDeliveryState, ClassReportErrorMessage, ClassReportStatus } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassReportDeliveryResponse } from "../model/class-report-model";
import { formatIsoDate, parseIsoDate } from "../utils/date";
import type { DeliveryRequest } from "../validation/class-report-validation";
import { ClassReportPhotoService } from "./class-report-photo-service";
import { ClassReportPublicationService } from "./class-report-publication-service";

// The last day of a month written YYYY-MM.
const monthEnd = (month: string) => formatIsoDate(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)));

// When an approved report goes to the guardians: on the last day of its month, or the day it was approved when that is later. A report sent back
// has no day until it is approved again.
export class ClassReportDeliveryService {
  static scheduled(month: string, today: string) {
    return ClassReportDeliveryService.scheduledOn(monthEnd(month), today);
  }

  // The same for the last day given: a Mid Semester report goes on the day the first half of its semester ends, or the day it was approved when that is later.
  static scheduledOn(end: string, today: string) {
    return { delivery_state: ClassReportDeliveryState.SCHEDULED, send_on: parseIsoDate(end > today ? end : today), delivery_note: null };
  }

  static cleared() {
    return { delivery_state: null, send_on: null, delivery_note: null };
  }

  // What the report says of its sending; none until it is approved.
  static async responseOf(
    report: { id: string; status: ClassReportStatus; delivery_state: ClassReportDeliveryState | null; send_on: Date | null; delivery_note: string | null },
    classId: string,
    principal: AuthPrincipal,
  ): Promise<{ delivery: ClassReportDeliveryResponse | null; canResend: boolean }> {
    if (report.status !== ClassReportStatus.APPROVED) return { delivery: null, canResend: false };
    const counts = await ClassReportPublicationService.counts(report.id, classId);
    const may = await ClassReportPublicationService.maySend(classId, principal);
    const state = report.delivery_state ?? (counts.sentAt ? ClassReportDeliveryState.SENT : null);
    return {
      delivery: {
        state,
        send_on: report.send_on ? formatIsoDate(report.send_on) : null,
        sent_at: counts.sentAt?.toISOString() ?? null,
        guardian_count: counts.guardians,
        acknowledged_count: counts.acknowledged,
        notice_waiting: counts.waiting,
        notice_failed: counts.failed,
        note: report.delivery_note,
        can_send: may && state !== ClassReportDeliveryState.SENT,
      },
      canResend: may && state === ClassReportDeliveryState.SENT && counts.waiting > 0,
    };
  }

  // Send Now: the report goes to the guardians today instead of on its day.
  static async set(classId: string, month: string, request: DeliveryRequest, principal: AuthPrincipal): Promise<void> {
    await ClassReportPublicationService.assertMaySend(classId, principal);
    await ClassReportPublicationService.issue(classId, month, principal.user.id, request.expected_version);
  }

  // Send Now for the Mid Semester report of a semester.
  static async setMid(classId: string, reportId: string, request: DeliveryRequest, principal: AuthPrincipal): Promise<void> {
    await ClassReportPublicationService.assertMaySend(classId, principal);
    await ClassReportPublicationService.issueReport(reportId, principal.user.id, request.expected_version);
  }

  // Every report whose day has come goes to the guardians, in the name of the principal who approved it. One that cannot go is marked failed with why,
  // and is not tried again by the clock: it is sent by hand once the cause is gone.
  static async run(today: string): Promise<number> {
    const due = await prismaClient.classReport.findMany({
      where: { status: ClassReportStatus.APPROVED, delivery_state: ClassReportDeliveryState.SCHEDULED, send_on: { lte: parseIsoDate(today) } },
      select: { id: true, kind: true, reviews: { where: { decision: ClassReportDecision.DIRECTOR_APPROVED }, orderBy: { created_at: "desc" }, take: 1, select: { actor_id: true } } },
    });
    let sent = 0;
    for (const report of due) {
      // A monthly report still short of photos waits, scheduled, and goes on the first run after the last one is added.
      if (report.kind === "MONTHLY" && (await ClassReportPhotoService.studentsWithoutPhoto(report.id)).length > 0) continue;
      const approver = report.reviews[0]?.actor_id;
      try {
        if (!approver) throw new ResponseError(409, ClassReportErrorMessage.NOT_APPROVED);
        await ClassReportPublicationService.issueReport(report.id, approver, null);
        sent += 1;
      } catch (error) {
        const note = (error instanceof ResponseError ? error.message : "The report could not be sent").slice(0, 300);
        logger.error("Class monthly report was not sent to the guardians", { report: report.id, error: String(error) });
        await prismaClient.classReport.update({ where: { id: report.id }, data: { delivery_state: ClassReportDeliveryState.FAILED, delivery_note: note } });
      }
    }
    return sent;
  }
}

