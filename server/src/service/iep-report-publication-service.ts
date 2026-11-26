import { IepAccessService } from "./iep-access-service";
import { IepErrorMessage, isDeliveredBySchedule } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepDeliveryState, IepNoticeState, IepPublicationStatus, IepReportStatus, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { personSelect, toGuardianCopy, toPerson, type GuardianCopy, type IepPerson, type IepReportResponse, type IepReportSnapshot } from "../model/iep-report-model";
import { serializable } from "../utils/iep-transaction";
import type { IepReportPublishRequest } from "../validation/iep-report-validation";
import { GuardianNoticeService } from "./guardian-notice-service";
import { loadReadableReport, loadReport, reportCore, reportSheetMeta, staleIds, toResponse } from "./iep-report-query";

// What became of the email that told this guardian address a report was waiting.
export type IepPublicationNotice = { state: IepNoticeState; at: string; error: string | null };
export type IepPublicationGuardian = { id: string; full_name: string; relationship: string; acknowledged_at: string | null; notice: IepPublicationNotice | null };

export type IepPublicationResponse = {
  id: string;
  number: number;
  status: IepPublicationStatus;
  report_version: number;
  published_at: string;
  published_by: IepPerson;
  guardians: IepPublicationGuardian[];
};

// Showing an approved report to the guardians of the student. Publishing again, after the report was built again
// and approved again, supersedes the earlier publication; the earlier one and its read receipts stay.
export class IepReportPublicationService {
  static async publish(reportId: string, request: IepReportPublishRequest, principal: AuthPrincipal): Promise<IepReportResponse> {
    const found = await loadReadableReport(reportId, principal);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    await IepReportPublicationService.issue(reportId, { version: request.expected_version, versionId: request.expected_report_version_id }, principal.user.id);
    return toResponse(await loadReport(prismaClient, reportId), principal);
  }

  // The one rule for showing a report to the guardians, whoever starts it: the coordinator by hand, by Send Now, or the job on the day it was
  // scheduled for. `expected` is what the person saw; the job has none and takes the report as it is. Returns the student the notice is for.
  static async issue(reportId: string, expected: { version: number; versionId: string } | null, userId: string): Promise<void> {
    const now = new Date();
    let studentId = "";
    let publicationId = "";
    await serializable(async (tx) => {
      const report = await reportCore(tx, reportId);
      const current = report.versions[0]!;
      studentId = report.student_id;
      if (expected && report.version !== expected.version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (expected && current.id !== expected.versionId) throw new ResponseError(409, IepErrorMessage.REPORT_VERSION_MISMATCH);
      if (report.status !== IepReportStatus.APPROVED) throw new ResponseError(409, IepErrorMessage.REPORT_NOT_APPROVED);
      if ((await staleIds(tx, [report])).has(report.id)) throw new ResponseError(409, IepErrorMessage.REPORT_STALE);
      if (await tx.iepReportPublication.findUnique({ where: { report_version_id: current.id }, select: { id: true } })) {
        throw new ResponseError(409, IepErrorMessage.REPORT_ALREADY_PUBLISHED);
      }
      if ((await tx.guardian.count({ where: { student_id: report.student_id, is_active: true } })) === 0) {
        throw new ResponseError(409, IepErrorMessage.REPORT_NO_GUARDIAN);
      }
      const version = await tx.iepReportVersion.findUniqueOrThrow({ where: { id: current.id }, select: { snapshot: true } });
      const meta = await reportSheetMeta(tx, report.student_id);
      await tx.iepReportPublication.updateMany({ where: { report_id: reportId, status: IepPublicationStatus.PUBLISHED }, data: { status: IepPublicationStatus.SUPERSEDED, superseded_at: now } });
      const last = await tx.iepReportPublication.aggregate({ where: { report_id: reportId }, _max: { number: true } });
      const created = await tx.iepReportPublication.create({
        data: {
          report_id: reportId,
          report_version_id: current.id,
          number: (last._max.number ?? 0) + 1,
          snapshot: toGuardianCopy(version.snapshot as unknown as IepReportSnapshot, meta, now) as unknown as Prisma.InputJsonValue,
          published_by_id: userId,
          published_at: now,
        },
        select: { id: true },
      });
      publicationId = created.id;
      // A weekly report that went out is sent, whoever sent it and whatever was planned for it.
      if (isDeliveredBySchedule(report.report_type)) await tx.iepReport.update({ where: { id: reportId }, data: { delivery_state: IepDeliveryState.SENT, delivery_note: null } });
    });
    // The report is out whether or not the mail goes, so a mail that fails never fails the publish.
    await GuardianNoticeService.reportPublished(studentId, publicationId);
  }

  // The email again to the guardians who did not get it, for the publication that is out now.
  static async resendNotices(reportId: string, principal: AuthPrincipal): Promise<IepReportResponse> {
    const report = await loadReadableReport(reportId, principal);
    await IepAccessService.assertCanWrite(report.student_id, principal);
    const published = report.publications[0];
    if (!published) throw new ResponseError(409, IepErrorMessage.NOTICE_NOT_PUBLISHED);
    await GuardianNoticeService.resend(report.student_id, published.id);
    return toResponse(await loadReport(prismaClient, reportId), principal);
  }

  // What the guardians will read, from the version of the report as it is now: the same copy as the one made on publishing, shown to the staff
  // before it goes. Nothing is kept.
  static async preview(reportId: string, principal: AuthPrincipal): Promise<GuardianCopy> {
    const report = await loadReadableReport(reportId, principal);
    return toGuardianCopy(report.versions[0]!.snapshot as unknown as IepReportSnapshot, await reportSheetMeta(prismaClient, report.student_id), new Date());
  }

  // The publications of a report, newest first, with each guardian and whether they have read it.
  static async list(reportId: string, principal: AuthPrincipal): Promise<{ items: IepPublicationResponse[] }> {
    const report = await loadReadableReport(reportId, principal);
    const [publications, guardians] = await Promise.all([
      prismaClient.iepReportPublication.findMany({
        where: { report_id: reportId },
        orderBy: { number: "desc" },
        include: { published_by: { select: personSelect }, report_version: { select: { version_number: true } }, acknowledgments: { select: { guardian_id: true, acknowledged_at: true } }, notices: { select: { email: true, state: true, error: true, created_at: true } } },
      }),
      prismaClient.guardian.findMany({ where: { student_id: report.student_id }, select: { id: true, full_name: true, relationship: true, is_active: true, email: true }, orderBy: [{ is_primary: "desc" }, { full_name: "asc" }] }),
    ]);
    return {
      items: publications.map((publication) => {
        const read = new Map(publication.acknowledgments.map((item) => [item.guardian_id, item.acknowledged_at]));
        return {
          id: publication.id,
          number: publication.number,
          status: publication.status,
          report_version: publication.report_version.version_number,
          published_at: publication.published_at.toISOString(),
          published_by: toPerson(publication.published_by),
          // Those who can read it now, and those who read it before they were deactivated.
          guardians: guardians
            .filter((guardian) => guardian.is_active || read.has(guardian.id))
            .map((guardian) => {
              const notice = publication.notices.find((item) => item.email === guardian.email);
              return {
                id: guardian.id,
                full_name: guardian.full_name,
                relationship: guardian.relationship,
                acknowledged_at: read.get(guardian.id)?.toISOString() ?? null,
                notice: notice ? { state: notice.state, at: notice.created_at.toISOString(), error: notice.error } : null,
              };
            }),
        };
      }),
    };
  }
}
