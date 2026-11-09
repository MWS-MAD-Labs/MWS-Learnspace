import { IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepEvidenceStatus, IepReportStatus, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import {
  coverageEntryInclude,
  coverageHash,
  reportInclude,
  type IepReportItem,
  type IepReportResponse,
  type IepReportSnapshot,
  type ReportRow,
} from "../model/iep-report-model";
import { Permission } from "../permissions";
import { formatIsoDate } from "../utils/date";
import { IepAccessService } from "./iep-access-service";

type Db = Prisma.TransactionClient | typeof prismaClient;

const has = (principal: AuthPrincipal, permission: Permission) => principal.user.permissions.includes(permission);

// Where a report is in review, so nobody changes it under the reviewer.
export const IN_REVIEW: IepReportStatus[] = [IepReportStatus.COORDINATOR_REVIEW, IepReportStatus.DIRECTOR_REVIEW];

type Period = { student_id: string; period_start: Date; period_end: Date };

// The submitted evidence of a student in a period.
const submittedIn = (studentIds: string[], from: Date, to: Date): Prisma.IepEvidenceEntryWhereInput => ({
  evidence: { student_id: { in: studentIds }, status: IepEvidenceStatus.SUBMITTED, week_starting: { gte: from, lte: to } },
});

export const loadCoverage = (db: Db, studentId: string, period: { start: Date; end: Date }) =>
  db.iepEvidenceEntry.findMany({ where: submittedIn([studentId], period.start, period.end), include: coverageEntryInclude });

// Whether the evidence of each report's period still is what the report was built from. One query for them all.
export async function staleIds(db: Db, reports: readonly (Period & { id: string; versions: { coverage_hash: string }[] })[]): Promise<Set<string>> {
  if (reports.length === 0) return new Set();
  const from = new Date(Math.min(...reports.map((report) => report.period_start.getTime())));
  const to = new Date(Math.max(...reports.map((report) => report.period_end.getTime())));
  const entries = await db.iepEvidenceEntry.findMany({
    where: submittedIn([...new Set(reports.map((report) => report.student_id))], from, to),
    select: { id: true, updated_at: true, evidence: { select: { student_id: true, week_starting: true } } },
  });
  return new Set(
    reports
      .filter((report) => {
        const inPeriod = entries.filter(
          (entry) => entry.evidence.student_id === report.student_id && entry.evidence.week_starting >= report.period_start && entry.evidence.week_starting <= report.period_end,
        );
        return coverageHash(inPeriod) !== report.versions[0]!.coverage_hash;
      })
      .map((report) => report.id),
  );
}

export const toItem = (report: ReportRow, stale: Set<string>): IepReportItem => ({
  id: report.id,
  student: { id: report.student.id, full_name: report.student.full_name },
  report_type: report.report_type,
  period_start: formatIsoDate(report.period_start),
  period_end: formatIsoDate(report.period_end),
  status: report.status,
  version: report.version,
  is_stale: stale.has(report.id),
  version_number: report.versions[0]!.version_number,
  generated_at: report.versions[0]!.generated_at.toISOString(),
  updated_at: report.updated_at.toISOString(),
});

export async function loadReport(db: Db, reportId: string): Promise<ReportRow> {
  const report = await db.iepReport.findUnique({ where: { id: reportId }, include: reportInclude });
  if (!report) throw new ResponseError(404, IepErrorMessage.REPORT_NOT_FOUND);
  return report;
}

// 404 when the report does not exist, 403 when its student is out of reach.
export async function loadReadableReport(reportId: string, principal: AuthPrincipal): Promise<ReportRow> {
  const report = await loadReport(prismaClient, reportId);
  await IepAccessService.assertCanRead(report.student_id, principal);
  return report;
}

export async function toResponse(report: ReportRow, principal: AuthPrincipal): Promise<IepReportResponse> {
  const stale = (await staleIds(prismaClient, [report])).has(report.id);
  const canWrite = await IepAccessService.canWrite(report.student_id, principal);
  const latest = report.versions[0]!;
  const editable = !IN_REVIEW.includes(report.status) && !(report.status === IepReportStatus.APPROVED && !stale);
  return {
    id: report.id,
    student: report.student,
    report_type: report.report_type,
    period_start: formatIsoDate(report.period_start),
    period_end: formatIsoDate(report.period_end),
    status: report.status,
    version: report.version,
    is_stale: stale,
    current: {
      id: latest.id,
      version_number: latest.version_number,
      generated_at: latest.generated_at.toISOString(),
      generated_by: latest.generated_by.email,
      snapshot: latest.snapshot as unknown as IepReportSnapshot,
    },
    reviews: report.reviews.map((review) => ({
      id: review.id,
      report_version: review.report_version.version_number,
      decision: review.decision,
      comment: review.comment,
      actor: review.actor.email,
      created_at: review.created_at.toISOString(),
    })),
    can_generate: canWrite && editable,
    can_submit: canWrite && !stale && (report.status === IepReportStatus.GENERATED || report.status === IepReportStatus.REVISION_REQUESTED),
    can_review:
      (report.status === IepReportStatus.COORDINATOR_REVIEW && has(principal, Permission.IEP_MANAGE)) ||
      (report.status === IepReportStatus.DIRECTOR_REVIEW && has(principal, Permission.IEP_APPROVE)),
  };
}
