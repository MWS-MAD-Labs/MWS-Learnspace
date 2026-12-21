import { LoadStatus } from "#lib/constants/academic.ts";
import { narrativesApprovePath, classNarrativeReturnPath, classNarrativeEventPath, classNarrativeEventsPath, classNarrativesPath, classNarrativeCustomPath, classNarrativeDecisionPath, classNarrativeEditsPath, classNarrativeResetPath, classNarrativePath, classNarrativeReviewsPath, classNarrativeRevisionItemPath, classNarrativeSubjectPath, classNarrativeDonePath, classNarrativeNoLearningObjectivesPath, classNarrativeReopenPath, classNarrativeSummaryPath, classNarrativeSummaryDonePath, classNarrativeSummaryReopenPath, classNarrativePhotosDonePath, classNarrativePhotosReopenPath, classNarrativeLearningObjectivesPath } from "#lib/constants/api.ts";
import { NarrativeKind, NarrativeRevisionStatus } from "#lib/constants/class-narrative.ts";
import type { HomeroomSummarySection, NarrativeRevisionTarget } from "#lib/constants/class-narrative.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { narrativesApproveResponseSchema, type NarrativeApproveResult, classNarrativeResponseSchema, narrativeStatusesResponseSchema, customEditsResponseSchema, type CustomEdit, narrativeApplyResponseSchema, narrativeReviewsResponseSchema, type ClassNarrative, type NarrativeReview } from "#lib/validation/class-narrative.ts";
import type { ApiUrl } from "#lib/constants/api.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { deleteJsonWithRefresh, getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";
import { markReportNotificationsRead } from "./user-notification-api.ts";

const parse = (body: unknown): ClassNarrative | null => classNarrativeResponseSchema.safeParse(body).data?.data ?? null;
const withGrade = (path: ApiUrl, gradeId?: string | null): ApiUrl => gradeId ? `${path}?grade_id=${encodeURIComponent(gradeId)}` as ApiUrl : path;

export async function fetchNarrative(classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY, gradeId?: string | null): Promise<ApiResult<ClassNarrative>> {
  const response = await getJsonWithRefresh(withGrade(classNarrativePath(classId, key, kind), gradeId));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const data = parse(response.body);
  if (data) void markReportNotificationsRead(classId, key, kind);
  return data ? { status: LoadStatus.OK, data } : { status: LoadStatus.UNAVAILABLE };
}

export async function fetchNarrativeReviews(classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ApiResult<NarrativeReview[]>> {
  const response = await getJsonWithRefresh(classNarrativeReviewsPath(classId, key, kind));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = narrativeReviewsResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

export type NarrativeSaveBody = { expected_version: number; focus: string; objectives: { id: string; text: string; levels: Record<string, number> }[]; groups: { level: number; is_rest: boolean; student_ids: string[]; texts: Record<string, string> }[]; title?: string; religion_code?: string };

export type LearningObjectiveAddBody = { mode: "CUSTOM" | "SUBJECT"; title?: string; subject_id?: string };

export async function addLearningObjective(classId: string, key: string, body: LearningObjectiveAddBody): Promise<ChangeResult<ClassNarrative>> {
  return change(await postJsonWithRefresh(classNarrativeLearningObjectivesPath(classId, key), body), [HttpStatus.CREATED, HttpStatus.OK], parse);
}

export async function saveNarrativeSubject(classId: string, key: string, subjectId: string, body: NarrativeSaveBody, kind: NarrativeKind = NarrativeKind.MONTHLY, gradeId?: string | null): Promise<ChangeResult<ClassNarrative>> {
  return change(await putJsonWithRefresh(withGrade(classNarrativeSubjectPath(classId, key, subjectId, kind), gradeId), body), [HttpStatus.OK], parse);
}

export async function removeLearningObjective(classId: string, key: string, subjectId: string): Promise<ChangeResult<ClassNarrative>> {
  return change(await deleteJsonWithRefresh(classNarrativeSubjectPath(classId, key, subjectId)), [HttpStatus.OK], parse);
}

export async function markNarrativeDone(classId: string, key: string, subjectId: string, kind: NarrativeKind = NarrativeKind.MONTHLY, religionCode?: string, gradeId?: string | null): Promise<ChangeResult<true>> {
  const query = new URLSearchParams({ ...(religionCode ? { religion_code: religionCode } : {}), ...(gradeId ? { grade_id: gradeId } : {}) });
  return change(await postJsonWithRefresh(`${classNarrativeDonePath(classId, key, subjectId, kind)}${query.size > 0 ? `?${query}` : ""}`, {}), [HttpStatus.OK], () => true as const);
}

export async function markNarrativeNoLearningObjectives(classId: string, key: string, subjectId: string, body: { expected_version: number }, gradeId?: string | null): Promise<ChangeResult<ClassNarrative>> {
  return change(await postJsonWithRefresh(withGrade(classNarrativeNoLearningObjectivesPath(classId, key, subjectId), gradeId), body), [HttpStatus.OK], parse);
}

export async function reopenNarrative(classId: string, key: string, subjectId: string, kind: NarrativeKind = NarrativeKind.MONTHLY, religionCode?: string, gradeId?: string | null): Promise<ChangeResult<true>> {
  const query = new URLSearchParams({ ...(religionCode ? { religion_code: religionCode } : {}), ...(gradeId ? { grade_id: gradeId } : {}) });
  return change(await postJsonWithRefresh(`${classNarrativeReopenPath(classId, key, subjectId, kind)}${query.size > 0 ? `?${query}` : ""}`, {}), [HttpStatus.OK], () => true as const);
}

export async function saveNarrativeSummary(classId: string, key: string, body: { expected_version: number; focus_general?: string; groups?: NarrativeSaveBody["groups"] }, kind: NarrativeKind = NarrativeKind.MONTHLY, gradeId?: string | null): Promise<ChangeResult<ClassNarrative>> {
  return change(await putJsonWithRefresh(withGrade(classNarrativeSummaryPath(classId, key, kind), gradeId), body), [HttpStatus.OK], parse);
}

// The events of a Mid Semester or Semester narrative, written by the homeroom teacher.
export type NarrativeEventBody = { expected_version: number; title: string; text: string };

export async function addNarrativeEvent(classId: string, key: string, body: NarrativeEventBody, kind: NarrativeKind): Promise<ChangeResult<ClassNarrative>> {
  return change(await postJsonWithRefresh(classNarrativeEventsPath(classId, key, kind), body), [HttpStatus.OK], parse);
}

export async function saveNarrativeEvent(classId: string, key: string, eventId: string, body: NarrativeEventBody, kind: NarrativeKind): Promise<ChangeResult<ClassNarrative>> {
  return change(await putJsonWithRefresh(classNarrativeEventPath(classId, key, eventId, kind), body), [HttpStatus.OK], parse);
}

export async function removeNarrativeEvent(classId: string, key: string, eventId: string, kind: NarrativeKind): Promise<ChangeResult<ClassNarrative>> {
  return change(await deleteJsonWithRefresh(classNarrativeEventPath(classId, key, eventId, kind)), [HttpStatus.OK], parse);
}

export async function markEventDone(classId: string, key: string, eventId: string, kind: NarrativeKind): Promise<ChangeResult<ClassNarrative>> {
  return change(await postJsonWithRefresh(`${classNarrativeEventPath(classId, key, eventId, kind)}/done`, {}), [HttpStatus.OK], parse);
}

export async function reopenEvent(classId: string, key: string, eventId: string, kind: NarrativeKind): Promise<ChangeResult<ClassNarrative>> {
  return change(await postJsonWithRefresh(`${classNarrativeEventPath(classId, key, eventId, kind)}/reopen`, {}), [HttpStatus.OK], parse);
}

function summaryUrl(path: ApiUrl, gradeId?: string | null, section?: HomeroomSummarySection): ApiUrl {
  const params = new URLSearchParams({ ...(gradeId ? { grade_id: gradeId } : {}), ...(section ? { section } : {}) });
  return params.size ? `${path}?${params}` as ApiUrl : path;
}

export async function markSummaryDone(classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY, gradeId?: string | null, section?: HomeroomSummarySection): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(summaryUrl(classNarrativeSummaryDonePath(classId, key, kind), gradeId, section), {}), [HttpStatus.OK], () => true as const);
}

export async function markNarrativePhotosDone(classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<ClassNarrative>> {
  return change(await postJsonWithRefresh(classNarrativePhotosDonePath(classId, key, kind), {}), [HttpStatus.OK], parse);
}

export async function reopenNarrativePhotos(classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<ClassNarrative>> {
  return change(await postJsonWithRefresh(classNarrativePhotosReopenPath(classId, key, kind), {}), [HttpStatus.OK], parse);
}

export async function reopenSummary(classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY, gradeId?: string | null, section?: HomeroomSummarySection): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(summaryUrl(classNarrativeSummaryReopenPath(classId, key, kind), gradeId, section), {}), [HttpStatus.OK], () => true as const);
}

export type NarrativeApplied = { written: number; kept: number; too_long: number } | null;

export async function decideNarrative(classId: string, key: string, body: { command: string; comment: string; expected_version: number; target?: NarrativeRevisionTarget; targets?: NarrativeRevisionTarget[]; revision_items?: { target: NarrativeRevisionTarget; comment: string; reply_to?: { review_id: string; item_index: number } }[] }, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<{ applied: NarrativeApplied }>> {
  return change(await postJsonWithRefresh(classNarrativeDecisionPath(classId, key, kind), body), [HttpStatus.OK], (parsed) => {
    const result = narrativeApplyResponseSchema.safeParse(parsed);
    return result.success ? { applied: result.data.data } : null;
  });
}

// An approved narrative back to its writers, with the reason.
export async function returnNarrative(classId: string, key: string, body: { reason: string; expected_version: number }, kind: NarrativeKind): Promise<ChangeResult<ClassNarrative>> {
  return change(await postJsonWithRefresh(classNarrativeReturnPath(classId, key, kind), body), [HttpStatus.OK], parse);
}

export async function resolveNarrativeRevision(classId: string, key: string, reviewId: string, itemIndex: number, body: { status: NarrativeRevisionStatus.RESOLVED | NarrativeRevisionStatus.UNCLEAR; note?: string }, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(classNarrativeRevisionItemPath(classId, key, reviewId, itemIndex, kind), body), [HttpStatus.OK], () => true as const);
}

// The editor keeps the words and closes an unclear point.
export async function closeNarrativeRevision(classId: string, key: string, reviewId: string, itemIndex: number, kind: NarrativeKind = NarrativeKind.MONTHLY): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(`${classNarrativeRevisionItemPath(classId, key, reviewId, itemIndex, kind)}/close`, {}), [HttpStatus.OK], () => true as const);
}

// The parts written for one student on its own in this narrative.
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

// Where every narrative of the class stands, by kind and key (the month, or the semester), for the pickers.
export async function fetchNarrativeStatuses(classId: string): Promise<ApiResult<{ kind: string; key: string; status: string }[]>> {
  const response = await getJsonWithRefresh(classNarrativesPath(classId));
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = narrativeStatusesResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

// Several narratives approved together: what became of each.
export async function approveNarratives(items: { class_id: string; kind: NarrativeKind; key: string; expected_version: number }[]): Promise<ChangeResult<NarrativeApproveResult[]>> {
  return change(await postJsonWithRefresh(narrativesApprovePath(), { items }), [HttpStatus.OK], (parsed) => {
    const result = narrativesApproveResponseSchema.safeParse(parsed);
    return result.success ? result.data.data : null;
  });
}
