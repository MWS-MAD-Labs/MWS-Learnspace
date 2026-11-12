import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepReportStatus, IepReportType, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { buildSummarySnapshot, summaryHash, type IepReportResponse, type IepReportSnapshot } from "../model/iep-report-model";
import { addDays, formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import type { IepSummaryRequest } from "../validation/iep-report-validation";
import { IepAccessService } from "./iep-access-service";
import { approvedPlanVersionIds, IN_REVIEW, loadReport, reportCoreSelect, staleIds, toResponse } from "./iep-report-query";

// The days a summary covers: a calendar month, or a semester up to its middle or its end.
async function windowOf(request: IepSummaryRequest): Promise<{ start: Date; end: Date }> {
  const start = parseIsoDate(request.period_start);
  if (request.report_type === IepReportType.MONTHLY) {
    if (request.period_start.slice(8) !== "01") throw new ResponseError(400, IepErrorMessage.MONTH_NOT_FIRST);
    const year = await prismaClient.academicYear.findFirst({ where: { start_date: { lte: start }, end_date: { gte: start } }, select: { id: true } });
    if (!year) throw new ResponseError(400, IepErrorMessage.MONTH_OUTSIDE_YEAR);
    const next = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
    return { start, end: parseIsoDate(addDays(formatIsoDate(next), -1)) };
  }
  const semester = await prismaClient.semester.findFirst({ where: { start_date: start }, select: { end_date: true, half_end_date: true } });
  if (!semester) throw new ResponseError(404, IepErrorMessage.SEMESTER_NOT_FOUND);
  const end = request.report_type === IepReportType.MID_SEMESTER ? semester.half_end_date : semester.end_date;
  if (!end) throw new ResponseError(400, IepErrorMessage.SEMESTER_NO_HALF);
  return { start, end };
}

// A monthly, mid semester or semester report: the approved weekly reports of its days, summed up, every week of them. Made by
// the SE teacher once those days are over, and reviewed by the coordinator and the director.
export class IepSummaryService {
  static async generate(studentId: string, request: IepSummaryRequest, principal: AuthPrincipal): Promise<IepReportResponse> {
    await IepAccessService.assertCanWrite(studentId, principal);
    const { start, end } = await windowOf(request);
    if (formatIsoDate(end) >= todayIn(SCHOOL_TIME_ZONE)) throw new ResponseError(409, IepErrorMessage.REPORT_PERIOD_NOT_ENDED);
    const period = { start: formatIsoDate(start), end: formatIsoDate(end) };
    const now = new Date();
    const reportId = await serializable(async (tx) => {
      const student = await tx.student.findUnique({ where: { id: studentId }, select: { id: true, full_name: true } });
      if (!student) throw new ResponseError(404, IepErrorMessage.STUDENT_NOT_FOUND);
      const reports = await tx.iepReport.findMany({
        where: { student_id: studentId, report_type: IepReportType.WEEKLY, status: IepReportStatus.APPROVED, plan: { period_start: { gte: start, lte: end } } },
        select: { id: true, plan: { select: { id: true, period_start: true, period_end: true, weeks: true } }, versions: { orderBy: { version_number: "desc" }, take: 1, select: { id: true, version_number: true, snapshot: true } } },
      });
      if (reports.length === 0) throw new ResponseError(400, IepErrorMessage.SUMMARY_NO_PLAN_REPORT);
      const plans = await tx.iepPlan.findMany({ where: { student_id: studentId, period_start: { gte: start, lte: end } }, select: { id: true, period_start: true }, orderBy: { period_start: "asc" } });
      const reported = new Set(reports.map((report) => report.plan?.id));
      const missing = plans.filter((plan) => !reported.has(plan.id)).map((plan) => formatIsoDate(plan.period_start));
      const existing = await tx.iepReport.findFirst({ where: { student_id: studentId, report_type: request.report_type, period_start: start }, select: reportCoreSelect });
      if ((existing?.version ?? 0) !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (existing && IN_REVIEW.includes(existing.status)) throw new ResponseError(409, IepErrorMessage.REPORT_IN_REVIEW);
      if (existing && !(await staleIds(tx, [existing])).has(existing.id)) {
        throw new ResponseError(409, existing.status === IepReportStatus.APPROVED ? IepErrorMessage.REPORT_APPROVED_CURRENT : IepErrorMessage.REPORT_UNCHANGED);
      }
      const sources = reports.flatMap((report) =>
        report.plan
          ? [{ snapshot: report.versions[0]!.snapshot as unknown as IepReportSnapshot, report: { id: report.id, version: report.versions[0]!.version_number }, plan: { period_start: formatIsoDate(report.plan.period_start), period_end: formatIsoDate(report.plan.period_end), weeks: report.plan.weeks } }]
          : [],
      );
      const snapshot = buildSummarySnapshot({ id: student.id, full_name: student.full_name }, request.report_type, period, sources, plans.length, now, missing);
      const hash = summaryHash(await approvedPlanVersionIds(tx, studentId, start, end));
      const version = { snapshot: snapshot as unknown as Prisma.InputJsonValue, coverage_hash: hash, generated_by_id: principal.user.id, generated_at: now };
      if (!existing) {
        const created = await tx.iepReport.create({
          data: { student_id: studentId, plan_id: null, report_type: request.report_type, period_start: start, period_end: end, versions: { create: { version_number: 1, ...version } } },
        });
        return created.id;
      }
      await tx.iepReport.update({
        where: { id: existing.id },
        data: { status: IepReportStatus.GENERATED, version: { increment: 1 }, versions: { create: { version_number: existing.versions[0]!.version_number + 1, ...version } } },
      });
      return existing.id;
    });
    return toResponse(await loadReport(prismaClient, reportId), principal);
  }
}
