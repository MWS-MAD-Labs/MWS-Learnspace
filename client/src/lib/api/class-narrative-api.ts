import { LoadStatus } from "#lib/constants/academic.ts";
import { classNarrativesPath, classNarrativeCustomPath, classNarrativeDecisionPath, classNarrativeEditsPath, classNarrativeEditsReviewPath, classNarrativeEditsRevisionPath, classNarrativeResetPath, classNarrativePath, classNarrativeReviewsPath, classNarrativeSubjectPath, classNarrativeDonePath, classNarrativeReopenPath, classNarrativeSummaryPath, classNarrativeSummaryDonePath, classNarrativeSummaryReopenPath } from "#lib/constants/api.ts";
import { NarrativeKind } from "#lib/constants/class-narrative.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { classNarrativeResponseSchema, narrativeStatusesResponseSchema, customEditsResponseSchema, type CustomEdit, narrativeApplyResponseSchema, narrativeReviewsResponseSchema, type ClassNarrative, type NarrativeReview } from "#lib/validation/class-narrative.ts";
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

export type NarrativeSaveBody = { expected_version: number; focus: string; objectives: { id: string; text: string; levels: Record<string, number> }[]; groups: { level: number; is_rest: boolean; student_ids: string[]; texts: Record<string, string> }[] };

export async function saveNarrativeSubject(classId: string, key: string, subjectId: string, body: NarrativeSaveBody, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<ClassNarrative>> {
  return change(await putJsonWithRefresh(classNarrativeSubjectPath(classId, key, subjectId, kind), body), [HttpStatus.OK], parse);
}

export async function markNarrativeDone(classId: string, key: string, subjectId: string, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(classNarrativeDonePath(classId, key, subjectId, kind), {}), [HttpStatus.OK], () => true as const);
}

export async function reopenNarrative(classId: string, key: string, subjectId: string, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(classNarrativeReopenPath(classId, key, subjectId, kind), {}), [HttpStatus.OK], () => true as const);
}

export async function saveNarrativeSummary(classId: string, key: string, body: { expected_version: number; groups: NarrativeSaveBody["groups"] }, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<ClassNarrative>> {
  return change(await putJsonWithRefresh(classNarrativeSummaryPath(classId, key, kind), body), [HttpStatus.OK], parse);
}

export async function markSummaryDone(classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(classNarrativeSummaryDonePath(classId, key, kind), {}), [HttpStatus.OK], () => true as const);
}

export async function reopenSummary(classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(classNarrativeSummaryReopenPath(classId, key, kind), {}), [HttpStatus.OK], () => true as const);
}

export type NarrativeApplied = { written: number; kept: number; too_long: number } | null;

export async function decideNarrative(classId: string, key: string, body: { command: string; comment: string; expected_version: number }, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<{ applied: NarrativeApplied }>> {
  return change(await postJsonWithRefresh(classNarrativeDecisionPath(classId, key, kind), body), [HttpStatus.OK], (parsed) => {
    const result = narrativeApplyResponseSchema.safeParse(parsed);
    return result.success ? { applied: result.data.data } : null;
  });
}

// The parts written for one student on its own that the editor has not looked at.
export async function fetchCustomEdits(classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ApiResult<CustomEdit[]>> {
  const response = await getJsonWithRefresh(classNarrativeEditsPath(classId, key, kind));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = customEditsResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

export type CustomEditBody = { field: string; subject_id?: string; text: string; reason: string };

export async function saveCustomEdit(classId: string, key: string, studentId: string, body: CustomEditBody, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<true>> {
  return change(await putJsonWithRefresh(classNarrativeCustomPath(classId, key, studentId, kind), body), [HttpStatus.OK], () => true as const);
}

export async function resetCustomEdit(classId: string, key: string, studentId: string, body: { field: string; subject_id?: string }, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(classNarrativeResetPath(classId, key, studentId, kind), body), [HttpStatus.OK], () => true as const);
}

export async function reviewCustomEdits(classId: string, key: string, ids: string[], kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(classNarrativeEditsReviewPath(classId, key, kind), { ids }), [HttpStatus.OK], () => true as const);
}

// The editor sends a part back with the reason: it returns to the words of the narrative.
export async function reviseCustomEdits(classId: string, key: string, ids: string[], comment: string, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(classNarrativeEditsRevisionPath(classId, key, kind), { ids, comment }), [HttpStatus.OK], () => true as const);
}

// Where every narrative of the class stands, by kind and key (the month, or the semester), for the pickers.
export async function fetchNarrativeStatuses(classId: string): Promise<ApiResult<{ kind: string; key: string; status: string }[]>> {
  const response = await getJsonWithRefresh(classNarrativesPath(classId));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = narrativeStatusesResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}
