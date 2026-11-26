import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { iepReportCoveragePath, iepReportDecisionPath, iepReportDeliveryPath, iepReportGuardianPreviewPath, iepReportNarrativePath, iepReportNoticesResendPath, iepReportPath, iepReportPublicationsPath, iepReportQueuePath, iepReportPublishPath, iepReportSubmitPath, iepRevisionItemPath, iepStudentReportsPath, type ApiUrl, type IepReportQuery } from "#lib/constants/api.ts";
import { type IepDeliveryAction, IepReviewStage, type IepReviewCommand, type IepRevisionTarget } from "#lib/constants/iep.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { coverageResponseSchema, guardianPreviewResponseSchema, publicationListResponseSchema, reportListResponseSchema, reportResponseSchema, type GuardianPreview, type IepCoverage, type IepPublicationList, type IepReport, type IepReportList } from "#lib/validation/iep-report.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

const parseReport = (body: unknown): IepReport | null => reportResponseSchema.safeParse(body).data?.data ?? null;

export const fetchStudentReports = (studentId: string, params: Partial<Record<IepReportQuery, string>> = {}): Promise<ApiResult<IepReportList>> =>
  read(iepStudentReportsPath(studentId, params), reportListResponseSchema);

// The reports a reviewer is to look at, across the students of their unit.
export const fetchReportQueue = (params: Partial<Record<IepReportQuery, string>>): Promise<ApiResult<IepReportList>> => read(iepReportQueuePath(params), reportListResponseSchema);

export const fetchReport = (reportId: string): Promise<ApiResult<IepReport>> => read(iepReportPath(reportId), reportResponseSchema);

// What the coordinator decides about the delivery of an approved weekly report: send it now, hold it, or choose the day.
export async function setReportDelivery(reportId: string, body: { expected_version: number; action: IepDeliveryAction.SEND_NOW }): Promise<ChangeResult<IepReport>> {
  return change(await putJsonWithRefresh(iepReportDeliveryPath(reportId), body), [HttpStatus.OK], parseReport);
}

// What the SE teacher wrote about the month or the semester, against the version of the report it was read at.
export async function setReportNarrative(reportId: string, body: { expected_version: number; narrative: string; recommendations: string[]; goal_notes?: { goal_id: string; text: string }[] }): Promise<ChangeResult<IepReport>> {
  return change(await putJsonWithRefresh(iepReportNarrativePath(reportId), body), [HttpStatus.OK], parseReport);
}

type Reviewed = { expected_version: number; expected_report_version_id: string };

export async function submitReport(reportId: string, body: Reviewed): Promise<ChangeResult<IepReport>> {
  return change(await postJsonWithRefresh(iepReportSubmitPath(reportId), body), [HttpStatus.OK], parseReport);
}

export async function decideReport(
  reportId: string,
  stage: IepReviewStage,
  body: Reviewed & ({ command: IepReviewCommand.APPROVE } | { command: IepReviewCommand.REQUEST_REVISION; comment?: string; items?: { target: IepRevisionTarget; ref?: string; comment: string }[] }),
): Promise<ChangeResult<IepReport>> {
  const path = iepReportDecisionPath(reportId, stage === IepReviewStage.COORDINATOR ? "coordinator" : "director");
  return change(await postJsonWithRefresh(path, body), [HttpStatus.OK], parseReport);
}

export async function publishReport(reportId: string, body: Reviewed): Promise<ChangeResult<IepReport>> {
  return change(await postJsonWithRefresh(iepReportPublishPath(reportId), body), [HttpStatus.OK], parseReport);
}

// The email again to the guardians who did not get it.
export async function resendReportNotices(reportId: string): Promise<ChangeResult<IepReport>> {
  return change(await postJsonWithRefresh(iepReportNoticesResendPath(reportId), {}), [HttpStatus.OK], parseReport);
}

export const fetchReportPublications = (reportId: string): Promise<ApiResult<IepPublicationList>> => read(iepReportPublicationsPath(reportId), publicationListResponseSchema);

// What the guardians will read, from the report as it is now.
export const fetchGuardianPreview = (reportId: string): Promise<ApiResult<GuardianPreview>> => read(iepReportGuardianPreviewPath(reportId), guardianPreviewResponseSchema);

export const fetchReportCoverage = (planId: string): Promise<ApiResult<IepCoverage>> => read(iepReportCoveragePath(planId), coverageResponseSchema);


// The SE teacher marks a point of a revision fixed, or open again.
export async function resolveRevisionItem(id: string, resolved: boolean): Promise<ChangeResult<{ resolved: boolean }>> {
  return change(await putJsonWithRefresh(iepRevisionItemPath(id), { resolved }), [HttpStatus.OK], (body) => (typeof (body as { data?: { resolved?: unknown } })?.data?.resolved === "boolean" ? { resolved: (body as { data: { resolved: boolean } }).data.resolved } : null));
}
