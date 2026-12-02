import { LoadStatus } from "#lib/constants/academic.ts";
import { classNarrativeDecisionPath, classNarrativePath, classNarrativeReviewsPath, classNarrativeSubjectPath, classNarrativeSubmitPath } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { classNarrativeResponseSchema, narrativeApplyResponseSchema, narrativeReviewsResponseSchema, type ClassNarrative, type NarrativeReview } from "#lib/validation/class-narrative.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

const parse = (body: unknown): ClassNarrative | null => classNarrativeResponseSchema.safeParse(body).data?.data ?? null;

export async function fetchNarrative(classId: string, month: string): Promise<ApiResult<ClassNarrative>> {
  const response = await getJsonWithRefresh(classNarrativePath(classId, month));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const data = parse(response.body);
  return data ? { status: LoadStatus.OK, data } : { status: LoadStatus.UNAVAILABLE };
}

export async function fetchNarrativeReviews(classId: string, month: string): Promise<ApiResult<NarrativeReview[]>> {
  const response = await getJsonWithRefresh(classNarrativeReviewsPath(classId, month));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = narrativeReviewsResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

export type NarrativeSaveBody = { expected_version: number; focus: string; groups: { level: number; is_rest: boolean; student_ids: string[]; texts: Record<string, string> }[] };

export async function saveNarrativeSubject(classId: string, month: string, subjectId: string, body: NarrativeSaveBody): Promise<ChangeResult<ClassNarrative>> {
  return change(await putJsonWithRefresh(classNarrativeSubjectPath(classId, month, subjectId), body), [HttpStatus.OK], parse);
}

export async function submitNarrative(classId: string, month: string, version: number): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(classNarrativeSubmitPath(classId, month), { expected_version: version }), [HttpStatus.OK], () => true as const);
}

export type NarrativeApplied = { written: number; kept: number; too_long: number } | null;

export async function decideNarrative(classId: string, month: string, body: { command: string; comment: string; expected_version: number }): Promise<ChangeResult<{ applied: NarrativeApplied }>> {
  return change(await postJsonWithRefresh(classNarrativeDecisionPath(classId, month), body), [HttpStatus.OK], (parsed) => {
    const result = narrativeApplyResponseSchema.safeParse(parsed);
    return result.success ? { applied: result.data.data } : null;
  });
}
