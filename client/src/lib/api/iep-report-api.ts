import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepCoverageQuery, iepAllowancePath, iepReportCoveragePath, iepReportDecisionPath, iepReportPath, iepReportPublicationsPath, iepReportPublishPath, iepReportSubmitPath, iepStudentReportsPath, iepStudentReportsWritePath, type ApiUrl, type IepReportQuery } from "#lib/constants/api.ts";
import { IepReviewStage, type IepReportType, type IepReviewCommand } from "#lib/constants/iep.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { coverageResponseSchema, publicationListResponseSchema, reportListResponseSchema, reportResponseSchema, type IepCoverage, type IepPublicationList, type IepReport, type IepReportList } from "#lib/validation/iep-report.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { deleteJsonWithRefresh, getJsonWithRefresh, postJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

const parseCoverage = (body: unknown): IepCoverage | null => coverageResponseSchema.safeParse(body).data?.data ?? null;

const parseReport = (body: unknown): IepReport | null => reportResponseSchema.safeParse(body).data?.data ?? null;

export const fetchStudentReports = (studentId: string, params: Partial<Record<IepReportQuery, string>> = {}): Promise<ApiResult<IepReportList>> =>
  read(iepStudentReportsPath(studentId, params), reportListResponseSchema);

export const fetchReport = (reportId: string): Promise<ApiResult<IepReport>> => read(iepReportPath(reportId), reportResponseSchema);

export async function generateReport(studentId: string, body: { report_type: IepReportType; period_start: string; expected_version: number }): Promise<ChangeResult<IepReport>> {
  return change(await postJsonWithRefresh(iepStudentReportsWritePath(studentId), body), [HttpStatus.OK], parseReport);
}

type Reviewed = { expected_version: number; expected_report_version_id: string };

export async function submitReport(reportId: string, body: Reviewed): Promise<ChangeResult<IepReport>> {
  return change(await postJsonWithRefresh(iepReportSubmitPath(reportId), body), [HttpStatus.OK], parseReport);
}

export async function decideReport(
  reportId: string,
  stage: IepReviewStage,
  body: Reviewed & ({ command: IepReviewCommand.APPROVE } | { command: IepReviewCommand.REQUEST_REVISION; comment: string }),
): Promise<ChangeResult<IepReport>> {
  const path = iepReportDecisionPath(reportId, stage === IepReviewStage.COORDINATOR ? "coordinator" : "director");
  return change(await postJsonWithRefresh(path, body), [HttpStatus.OK], parseReport);
}

export async function publishReport(reportId: string, body: Reviewed): Promise<ChangeResult<IepReport>> {
  return change(await postJsonWithRefresh(iepReportPublishPath(reportId), body), [HttpStatus.OK], parseReport);
}

export const fetchReportPublications = (reportId: string): Promise<ApiResult<IepPublicationList>> => read(iepReportPublicationsPath(reportId), publicationListResponseSchema);

export const fetchReportCoverage = (studentId: string, type: IepReportType, periodStart: string): Promise<ApiResult<IepCoverage>> =>
  read(iepReportCoveragePath(studentId, { [IepCoverageQuery.REPORT_TYPE]: type, [IepCoverageQuery.PERIOD_START]: periodStart }), coverageResponseSchema);

export async function deleteReport(reportId: string): Promise<ChangeResult<true>> {
  return change(await deleteJsonWithRefresh(iepReportPath(reportId)), [HttpStatus.OK], () => true as const);
}

// The coordinator lets the SE Teacher build the report of a period before every week was written, and takes it back.
export async function allowIncomplete(studentId: string, body: { report_type: IepReportType; period_start: string; reason: string }): Promise<ChangeResult<IepCoverage>> {
  return change(await postJsonWithRefresh(iepAllowancePath(studentId), body), [HttpStatus.OK], parseCoverage);
}

export async function revokeIncomplete(studentId: string, params: { report_type: IepReportType; period_start: string }): Promise<ChangeResult<IepCoverage>> {
  return change(await deleteJsonWithRefresh(iepAllowancePath(studentId, params)), [HttpStatus.OK], parseCoverage);
}
