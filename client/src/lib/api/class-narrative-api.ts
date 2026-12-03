import { LoadStatus } from "#lib/constants/academic.ts";
import { classNarrativeDecisionPath, classNarrativePath, classNarrativeReviewsPath, classNarrativeSubjectPath, classNarrativeSubmitPath } from "#lib/constants/api.ts";
import { NarrativeKind } from "#lib/constants/class-narrative.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { classNarrativeResponseSchema, narrativeApplyResponseSchema, narrativeReviewsResponseSchema, type ClassNarrative, type NarrativeReview } from "#lib/validation/class-narrative.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

const parse = (body: unknown): ClassNarrative | null => classNarrativeResponseSchema.safeParse(body).data?.data ?? null;

export async function fetchNarrative(classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ApiResult<ClassNarrative>> {
  const response = await getJsonWithRefresh(classNarrativePath(classId, key, kind));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const data = parse(response.body);
  return data ? { status: LoadStatus.OK, data } : { status: LoadStatus.UNAVAILABLE };
}

export async function fetchNarrativeReviews(classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ApiResult<NarrativeReview[]>> {
  const response = await getJsonWithRefresh(classNarrativeReviewsPath(classId, key, kind));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = narrativeReviewsResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

export type NarrativeSaveBody = { expected_version: number; focus: string; groups: { level: number; is_rest: boolean; student_ids: string[]; texts: Record<string, string> }[] };

export async function saveNarrativeSubject(classId: string, key: string, subjectId: string, body: NarrativeSaveBody, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<ClassNarrative>> {
  return change(await putJsonWithRefresh(classNarrativeSubjectPath(classId, key, subjectId, kind), body), [HttpStatus.OK], parse);
}

export async function submitNarrative(classId: string, key: string, version: number, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(classNarrativeSubmitPath(classId, key, kind), { expected_version: version }), [HttpStatus.OK], () => true as const);
}

export type NarrativeApplied = { written: number; kept: number; too_long: number } | null;

export async function decideNarrative(classId: string, key: string, body: { command: string; comment: string; expected_version: number }, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<{ applied: NarrativeApplied }>> {
  return change(await postJsonWithRefresh(classNarrativeDecisionPath(classId, key, kind), body), [HttpStatus.OK], (parsed) => {
    const result = narrativeApplyResponseSchema.safeParse(parsed);
    return result.success ? { applied: result.data.data } : null;
  });
}
