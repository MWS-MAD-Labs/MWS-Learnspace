import { LoadStatus } from "#lib/constants/academic.ts";
import { iepNarrativeDecisionPath, iepNarrativePath, iepNarrativeReviewsPath, iepNarrativeSectionPath } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { iepNarrativeResponseSchema, iepNarrativeReviewsResponseSchema, type IepNarrative, type IepNarrativeReview } from "#lib/validation/iep-report-narrative.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

const parse = (body: unknown): IepNarrative | null => iepNarrativeResponseSchema.safeParse(body).data?.data ?? null;

export async function fetchIepNarrative(reportId: string): Promise<ApiResult<IepNarrative>> {
  const response = await getJsonWithRefresh(iepNarrativePath(reportId));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const data = parse(response.body);
  return data ? { status: LoadStatus.OK, data } : { status: LoadStatus.UNAVAILABLE };
}

export async function fetchIepNarrativeReviews(reportId: string): Promise<ApiResult<IepNarrativeReview[]>> {
  const response = await getJsonWithRefresh(iepNarrativeReviewsPath(reportId));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = iepNarrativeReviewsResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

export async function saveIepNarrativeSection(reportId: string, part: string, body: { expected_version: number; value: unknown }): Promise<ChangeResult<IepNarrative>> {
  return change(await putJsonWithRefresh(iepNarrativeSectionPath(reportId, part), body), [HttpStatus.OK], parse);
}

export async function markIepNarrativeDone(reportId: string, part: string, expectedVersion: number): Promise<ChangeResult<IepNarrative>> {
  return change(await postJsonWithRefresh(iepNarrativeSectionPath(reportId, part, "done"), { expected_version: expectedVersion }), [HttpStatus.OK], parse);
}

export async function reopenIepNarrative(reportId: string, part: string): Promise<ChangeResult<IepNarrative>> {
  return change(await postJsonWithRefresh(iepNarrativeSectionPath(reportId, part, "reopen"), {}), [HttpStatus.OK], parse);
}

export async function decideIepNarrative(reportId: string, body: { command: string; comment: string; expected_version: number }): Promise<ChangeResult<IepNarrative>> {
  return change(await postJsonWithRefresh(iepNarrativeDecisionPath(reportId), body), [HttpStatus.OK], parse);
}
