import { IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepAction, IepReportStatus, IepReportType, IepReviewDecision, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { reportInclude, type IepReportListResponse, type IepReportResponse, type IepReportSnapshot } from "../model/iep-report-model";
import { formatIsoDate } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import type { IepReportListQuery, IepReportNarrativeRequest, IepReportSubmitRequest } from "../validation/iep-report-validation";
import { IepAccessService } from "./iep-access-service";
import { IepCoverageService } from "./iep-coverage-service";
import { loadReadableReport, loadReport, reportCore, staleIds, toItem, toResponse } from "./iep-report-query";

// Reports of one student: built by the system from the weekly evidence (see IepReportAutomationService), kept as versions, sent for review.
export class IepReportService {
  static async list(studentId: string, query: IepReportListQuery, principal: AuthPrincipal): Promise<IepReportListResponse> {
    await IepAccessService.assertCanRead(studentId, principal);
    const where: Prisma.IepReportWhereInput = { student_id: studentId, ...(query.report_type ? { report_type: query.report_type } : {}), ...(query.status ? { status: query.status } : {}) };
    const [rows, total] = await Promise.all([
      prismaClient.iepReport.findMany({ where, include: reportInclude, orderBy: [{ period_start: "desc" }, { report_type: "asc" }], skip: (query.page - 1) * query.size, take: query.size }),
      prismaClient.iepReport.count({ where }),
    ]);
    const stale = await staleIds(prismaClient, rows);
    return { items: rows.map((row) => toItem(row, stale)), paging: { page: query.page, size: query.size, total, total_pages: Math.ceil(total / query.size) } };
  }

  static async get(reportId: string, principal: AuthPrincipal): Promise<IepReportResponse> {
    return toResponse(await loadReadableReport(reportId, principal), principal);
  }

  // Removes a report that was built by mistake: only one nobody has reviewed or published. The plan keeps a note of it.
  static async delete(reportId: string, principal: AuthPrincipal): Promise<{ deleted: true }> {
    const found = await loadReadableReport(reportId, principal);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    await serializable(async (tx) => {
      const report = await reportCore(tx, reportId);
      if (report.status !== IepReportStatus.GENERATED) throw new ResponseError(409, IepErrorMessage.REPORT_NOT_DELETABLE);
      if ((await tx.iepReportReview.count({ where: { report_id: reportId } })) > 0) throw new ResponseError(409, IepErrorMessage.REPORT_NOT_DELETABLE);
      if ((await tx.iepReportPublication.count({ where: { report_id: reportId } })) > 0) throw new ResponseError(409, IepErrorMessage.REPORT_NOT_DELETABLE);
      await tx.iepReport.delete({ where: { id: reportId } });
      // Without the report of its last week the plan is not closed any more.
      if (found.plan_id && report.plan && report.period_end.getTime() >= report.plan.period_end.getTime()) {
        await tx.iepPlan.update({ where: { id: found.plan_id }, data: { closed_at: null, version: { increment: 1 } } });
        await tx.iepChange.create({ data: { plan_id: found.plan_id, action: IepAction.REPORT_DELETED, reason: `Report of ${formatIsoDate(found.period_start)}`, changed_by_id: principal.user.id } });
      }
    });
    return { deleted: true };
  }

  // The SE teacher writes what they make of a month or a semester over the weekly reports it sums up. It is kept in the latest version,
  // while the report has not gone to review, and carried over when the summary is built again.
  static async setNarrative(reportId: string, request: IepReportNarrativeRequest, principal: AuthPrincipal): Promise<IepReportResponse> {
    const found = await loadReadableReport(reportId, principal);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    await serializable(async (tx) => {
      const report = await reportCore(tx, reportId);
      if (report.plan_id !== null || report.report_type === IepReportType.WEEKLY) throw new ResponseError(409, IepErrorMessage.REPORT_NARRATIVE_NOT_ALLOWED);
      if (report.status !== IepReportStatus.GENERATED && report.status !== IepReportStatus.REVISION_REQUESTED) throw new ResponseError(409, IepErrorMessage.REPORT_NARRATIVE_NOT_ALLOWED);
      if (report.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      const latest = await tx.iepReportVersion.findUniqueOrThrow({ where: { id: report.versions[0]!.id }, select: { snapshot: true } });
      const stored = latest.snapshot as unknown as IepReportSnapshot;
      const isMid = report.report_type === IepReportType.MID_SEMESTER;
      if (!isMid && request.goal_notes.length > 0) throw new ResponseError(409, IepErrorMessage.REPORT_GOAL_NOTES_NOT_ALLOWED);
      const known = new Set(stored.goals.map((goal) => goal.goal_id));
      if (request.goal_notes.some((note) => !known.has(note.goal_id))) throw new ResponseError(400, IepErrorMessage.REPORT_GOAL_NOTE_UNKNOWN);
      const snapshot = { ...stored, narrative: request.narrative, recommendations: request.recommendations, ...(isMid ? { goal_notes: request.goal_notes } : {}) };
      await tx.iepReportVersion.update({ where: { id: report.versions[0]!.id }, data: { snapshot: snapshot as Prisma.InputJsonValue } });
      await tx.iepReport.update({ where: { id: reportId }, data: { version: { increment: 1 } } });
    });
    return toResponse(await loadReport(prismaClient, reportId), principal);
  }

  // Sends the report to the coordinator. A report whose evidence changed is built again first.
  static async submit(reportId: string, request: IepReportSubmitRequest, principal: AuthPrincipal): Promise<IepReportResponse> {
    const found = await loadReadableReport(reportId, principal);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    await IepCoverageService.assertReportReady(found);
    await IepReportService.send(reportId, principal.user.id, { version: request.expected_version, versionId: request.expected_report_version_id });
    return toResponse(await loadReport(prismaClient, reportId), principal);
  }

  // The weekly report goes to the coordinator the moment its week is submitted, so the SE teacher does the work once. It is sent as it is, with
  // no version to match, by the person who submitted the week. A report that cannot be sent is left as it was, and the error is for the caller.
  static async sendWeekly(planId: string, week: string, userId: string): Promise<void> {
    const report = await prismaClient.iepReport.findFirst({ where: { plan_id: planId, report_type: IepReportType.WEEKLY, period_start: new Date(`${week}T00:00:00Z`) }, select: { id: true, status: true } });
    if (!report || (report.status !== IepReportStatus.GENERATED && report.status !== IepReportStatus.REVISION_REQUESTED)) return;
    await IepReportService.send(report.id, userId, null);
  }

  // One sending, for the SE teacher by hand and for the week that was just submitted. `expected` is what the person saw; none takes the report as it is.
  private static async send(reportId: string, userId: string, expected: { version: number; versionId: string } | null): Promise<void> {
    await serializable(async (tx) => {
      const report = await reportCore(tx, reportId);
      if (expected && report.version !== expected.version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (expected && report.versions[0]!.id !== expected.versionId) throw new ResponseError(409, IepErrorMessage.REPORT_VERSION_MISMATCH);
      if (report.status !== IepReportStatus.GENERATED && report.status !== IepReportStatus.REVISION_REQUESTED) throw new ResponseError(409, IepErrorMessage.REPORT_NOT_SUBMITTABLE);
      if ((await staleIds(tx, [report])).has(report.id)) throw new ResponseError(409, IepErrorMessage.REPORT_STALE);
      await tx.iepReport.update({ where: { id: reportId }, data: { status: IepReportStatus.COORDINATOR_REVIEW, version: { increment: 1 } } });
      // Sending the report of the last week of a plan closes it: its goals are not changed any more.
      if (report.plan_id && report.plan && report.period_end.getTime() >= report.plan.period_end.getTime()) await tx.iepPlan.updateMany({ where: { id: report.plan_id, closed_at: null }, data: { closed_at: new Date(), version: { increment: 1 } } });
      await tx.iepReportReview.create({ data: { report_id: reportId, report_version_id: report.versions[0]!.id, decision: IepReviewDecision.SUBMITTED, actor_id: userId } });
    });
  }
}
