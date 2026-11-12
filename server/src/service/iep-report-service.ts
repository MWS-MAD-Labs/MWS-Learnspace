import { IepErrorMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepAction, IepReadiness, IepReportStatus, IepReportType, IepReviewDecision, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { buildSnapshot, coverageHash, reportInclude, type IepReportListResponse, type IepReportResponse } from "../model/iep-report-model";
import { formatIsoDate } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import type { IepReportGenerateRequest, IepReportListQuery, IepReportSubmitRequest } from "../validation/iep-report-validation";
import { IepAccessService } from "./iep-access-service";
import { IepCoverageService } from "./iep-coverage-service";
import { IN_REVIEW, loadCoverage, loadReadableReport, loadReport, reportCore, reportCoreSelect, staleIds, toItem, toResponse } from "./iep-report-query";

// Reports of one student: built from the weekly evidence submitted in a period, kept as versions, sent for review.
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

  // Builds the report of a plan once its weeks are over, or builds it again as a new version. The new version starts over in
  // review. Making the report closes the plan: its goals are not changed any more.
  static async generate(planId: string, request: IepReportGenerateRequest, principal: AuthPrincipal): Promise<IepReportResponse> {
    const found = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: { id: true, student_id: true, readiness: true, period_start: true, period_end: true } });
    if (!found) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    if (found.readiness !== IepReadiness.READY) throw new ResponseError(409, IepErrorMessage.REPORT_NEEDS_READY_PLAN);
    // Going on before every week was written takes the coordinator's permission, with the reason they gave.
    const allowance = await IepCoverageService.allowanceOf(planId);
    const ready = await IepCoverageService.assertReady(planId, allowance !== null);
    const weeks = { expected: ready.expected, written: ready.written, incompleteReason: ready.owed ? (allowance?.reason ?? null) : null };
    const period = { start: formatIsoDate(found.period_start), end: formatIsoDate(found.period_end) };
    const now = new Date();
    const reportId = await serializable(async (tx) => {
      const student = await tx.student.findUnique({ where: { id: found.student_id }, select: { id: true, full_name: true } });
      if (!student) throw new ResponseError(404, IepErrorMessage.STUDENT_NOT_FOUND);
      const existing = await tx.iepReport.findUnique({ where: { plan_id: planId }, select: reportCoreSelect });
      if ((existing?.version ?? 0) !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (existing && IN_REVIEW.includes(existing.status)) throw new ResponseError(409, IepErrorMessage.REPORT_IN_REVIEW);
      // Building it again changes nothing unless the evidence did.
      if (existing && !(await staleIds(tx, [existing])).has(existing.id)) {
        throw new ResponseError(409, existing.status === IepReportStatus.APPROVED ? IepErrorMessage.REPORT_APPROVED_CURRENT : IepErrorMessage.REPORT_UNCHANGED);
      }
      const entries = await loadCoverage(tx, found.student_id, { start: found.period_start, end: found.period_end });
      if (entries.length === 0) throw new ResponseError(400, IepErrorMessage.REPORT_NO_EVIDENCE);
      const snapshot = buildSnapshot({ id: student.id, full_name: student.full_name }, IepReportType.WEEKLY, period, entries, now, weeks);
      const version = { snapshot: snapshot as unknown as Prisma.InputJsonValue, coverage_hash: coverageHash(entries), generated_by_id: principal.user.id, generated_at: now };
      const acknowledged = weeks.incompleteReason;
      const note = async (id: string) => {
        if (acknowledged) {
          await tx.iepChange.create({ data: { plan_id: planId, action: IepAction.REPORT_INCOMPLETE_ACKNOWLEDGED, reason: `${period.start}: ${acknowledged}`.slice(0, LIMITS.IEP_REASON_MAX), changed_by_id: principal.user.id } });
        }
        return id;
      };
      if (!existing) {
        const created = await tx.iepReport.create({
          data: { student_id: found.student_id, plan_id: planId, report_type: IepReportType.WEEKLY, period_start: found.period_start, period_end: found.period_end, versions: { create: { version_number: 1, ...version } } },
        });
        await tx.iepPlan.update({ where: { id: planId }, data: { closed_at: now, version: { increment: 1 } } });
        return note(created.id);
      }
      await tx.iepReport.update({
        where: { id: existing.id },
        data: { status: IepReportStatus.GENERATED, version: { increment: 1 }, versions: { create: { version_number: existing.versions[0]!.version_number + 1, ...version } } },
      });
      return note(existing.id);
    });
    return toResponse(await loadReport(prismaClient, reportId), principal);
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
      // Without its report the plan is not closed any more.
      if (found.plan_id) {
        await tx.iepPlan.update({ where: { id: found.plan_id }, data: { closed_at: null, version: { increment: 1 } } });
        await tx.iepChange.create({ data: { plan_id: found.plan_id, action: IepAction.REPORT_DELETED, reason: `Report of ${formatIsoDate(found.period_start)}`, changed_by_id: principal.user.id } });
      }
    });
    return { deleted: true };
  }

  // Sends the report to the coordinator. A report whose evidence changed is built again first.
  static async submit(reportId: string, request: IepReportSubmitRequest, principal: AuthPrincipal): Promise<IepReportResponse> {
    const found = await loadReadableReport(reportId, principal);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    await IepCoverageService.assertReportReady(found);
    await serializable(async (tx) => {
      const report = await reportCore(tx, reportId);
      if (report.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (report.versions[0]!.id !== request.expected_report_version_id) throw new ResponseError(409, IepErrorMessage.REPORT_VERSION_MISMATCH);
      if (report.status !== IepReportStatus.GENERATED && report.status !== IepReportStatus.REVISION_REQUESTED) throw new ResponseError(409, IepErrorMessage.REPORT_NOT_SUBMITTABLE);
      if ((await staleIds(tx, [report])).has(report.id)) throw new ResponseError(409, IepErrorMessage.REPORT_STALE);
      await tx.iepReport.update({ where: { id: reportId }, data: { status: IepReportStatus.COORDINATOR_REVIEW, version: { increment: 1 } } });
      await tx.iepReportReview.create({ data: { report_id: reportId, report_version_id: report.versions[0]!.id, decision: IepReviewDecision.SUBMITTED, actor_id: principal.user.id } });
    });
    return toResponse(await loadReport(prismaClient, reportId), principal);
  }
}
