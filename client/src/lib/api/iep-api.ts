import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { iepGoalReviewPath, iepGoalPath, iepWeekPlansAllPath, iepWeekSendPath, iepWeekReviewPath, iepWeekReviewDecisionPath, iepWeekNarrativePath, iepWeekPhotosPath, iepWeekPhotoStudentsPath, iepWeekPhotoRemovePath, iepWeekScoresPath, iepWeekDecisionPath, iepGoalReopenPath, iepGoalsBatchPath, iepGoalsPath, iepNotePath, iepNoteResolvePath, iepNotesPath, iepPlanReadPath, iepStudentPlansPath, iepGoalVersionsPath, iepProgressPath, iepStudentProgressPath, iepOverviewPath, iepPlanBoardGoalsPath, iepPlanBoardGroupPath, iepPlanBoardPath, iepQueueCountsPath, iepSemesterWeeksPath, iepWeekPath, iepWeeksPath, iepWorkPath, iepReadinessPath, iepStudentPath, iepStudentsPath, type ApiUrl, type IepQuery } from "#lib/constants/api.ts";
import type { IepGoalDecision, IepNoteField, IepReadiness, IepWeekDecision } from "#lib/constants/iep.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { iepDesignResponseSchema, iepWeekBulkResponseSchema, type IepWeekBulk, iepWeekSendResponseSchema, iepWeekReviewDecisionResponseSchema, type IepWeekReviewDecision, type IepWeekSend, iepWeekNarrativeResponseSchema, iepWeekPhotosResponseSchema, type IepWeekPhotos, type IepWeekNarrative, type IepWeekNarrativeGroup, iepScoreBoardResponseSchema, type IepScoreBoard, iepWeekPlanListResponseSchema, iepListResponseSchema, iepPlanListResponseSchema, type IepPlanItem, iepProgressResponseSchema, iepStudentProgressResponseSchema, type IepStudentProgress, iepQueueCountsResponseSchema, iepOverviewResponseSchema, iepPlanBoardResponseSchema, iepPlanBoardResultSchema, type IepOverview, type IepPlanBoard, type IepPlanBoardBody, type IepPlanBoardGroupBody, type IepPlanBoardResult, iepWeekResponseSchema, iepWeeksResponseSchema, iepWorkResponseSchema, type IepWork, type IepCalendarWeek, type IepDesign, type IepGoalBody, type IepList, type IepProgress, type IepQueueCounts } from "#lib/validation/iep.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { deleteJsonWithRefresh, getJsonWithRefresh, postFormWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

const parseDesign = (body: unknown): IepDesign | null => iepDesignResponseSchema.safeParse(body).data?.data ?? null;

export const fetchIepStudents = (params: Partial<Record<IepQuery, string>>): Promise<ApiResult<IepList>> => read(iepStudentsPath(params), iepListResponseSchema);

// The weeks the plans follow, from the start of the school year to its end.
export async function fetchIepWeeks(): Promise<ApiResult<IepCalendarWeek[]>> {
  const result = await read(iepWeeksPath(), iepWeeksResponseSchema);
  return result.status === LoadStatus.OK ? { status: LoadStatus.OK, data: result.data.items } : result;
}

// The weeks of one semester, for the screen that moves their dates.
export async function fetchIepSemesterWeeks(semesterId: string): Promise<ApiResult<IepCalendarWeek[]>> {
  const result = await read(iepSemesterWeeksPath(semesterId), iepWeeksResponseSchema);
  return result.status === LoadStatus.OK ? { status: LoadStatus.OK, data: result.data.items } : result;
}

// Moves the first and the last day of a week. The server refuses an overlap, a day outside the semester, and a week that is locked.
export async function updateIepWeek(weekId: string, body: { start_date: string; end_date: string }): Promise<ChangeResult<IepCalendarWeek>> {
  return change(await putJsonWithRefresh(iepWeekPath(weekId), body), [HttpStatus.OK], (parsed) => iepWeekResponseSchema.safeParse(parsed).data?.data ?? null);
}

export const fetchIepWork =(): Promise<ApiResult<IepWork>> => read(iepWorkPath(), iepWorkResponseSchema);

export const fetchIepQueueCounts = (): Promise<ApiResult<IepQueueCounts>> => read(iepQueueCountsPath(), iepQueueCountsResponseSchema);

export const fetchStudentProgress = (studentId: string): Promise<ApiResult<IepStudentProgress>> => read(iepStudentProgressPath(studentId), iepStudentProgressResponseSchema);

export const fetchIepProgress = (planId: string): Promise<ApiResult<IepProgress>> => read(iepProgressPath(planId), iepProgressResponseSchema);

// The plan of today of a student, or the next or last one; with a plan id, that plan.
export const fetchIepDesign = (studentId: string, week?: string): Promise<ApiResult<IepDesign>> => read(week ? `${iepStudentPath(studentId)}?week=${encodeURIComponent(week)}` : iepStudentPath(studentId), iepDesignResponseSchema);

export const fetchIepPlan = (planId: string, week?: string): Promise<ApiResult<IepDesign>> => read(week ? `${iepPlanReadPath(planId)}?week=${encodeURIComponent(week)}` : iepPlanReadPath(planId), iepDesignResponseSchema);

export async function fetchIepPlans(studentId: string): Promise<ApiResult<IepPlanItem[]>> {
  const result = await read(iepStudentPlansPath(studentId), iepPlanListResponseSchema);
  return result.status === LoadStatus.OK ? { status: LoadStatus.OK, data: result.data.items } : result;
}

export async function addIepGoal(planId: string, body: IepGoalBody): Promise<ChangeResult<IepDesign>> {
  return change(await postJsonWithRefresh(iepGoalsPath(planId), body), [HttpStatus.CREATED], parseDesign);
}

// Goals written together are all made or none.
export async function addIepGoals(planId: string, goals: IepGoalBody[]): Promise<ChangeResult<IepDesign>> {
  return change(await postJsonWithRefresh(iepGoalsBatchPath(planId), { goals }), [HttpStatus.CREATED], parseDesign);
}

export async function reviseIepGoal(goalId: string, body: IepGoalBody & { expected_lifecycle_version: number }): Promise<ChangeResult<IepDesign>> {
  return change(await postJsonWithRefresh(iepGoalVersionsPath(goalId), body), [HttpStatus.OK], parseDesign);
}

export async function deleteIepGoal(goalId: string, lifecycleVersion: number): Promise<ChangeResult<IepDesign>> {
  return change(await deleteJsonWithRefresh(iepGoalPath(goalId, lifecycleVersion)), [HttpStatus.OK], parseDesign);
}

export async function reopenIepGoal(goalId: string, body: { expected_lifecycle_version: number; reason: string; confirmed: true }): Promise<ChangeResult<IepDesign>> {
  return change(await postJsonWithRefresh(iepGoalReopenPath(goalId), body), [HttpStatus.OK], parseDesign);
}

// The coordinator approves a goal that waits for review, or sends it back with the reason.
export async function reviewIepGoal(goalId: string, body: { expected_lifecycle_version: number; decision: IepGoalDecision; comment?: string }): Promise<ChangeResult<IepDesign>> {
  return change(await putJsonWithRefresh(iepGoalReviewPath(goalId), body), [HttpStatus.OK], parseDesign);
}

export async function setIepReadiness(planId: string, body: { expected_version: number; readiness: IepReadiness }): Promise<ChangeResult<IepDesign>> {
  return change(await putJsonWithRefresh(iepReadinessPath(planId), body), [HttpStatus.OK], parseDesign);
}

export async function addIepNote(planId: string, body: { goal_id: string | null; text: string }): Promise<ChangeResult<IepDesign>> {
  return change(await postJsonWithRefresh(iepNotesPath(planId), body), [HttpStatus.CREATED], parseDesign);
}

export async function resolveIepNote(noteId: string): Promise<ChangeResult<IepDesign>> {
  return change(await putJsonWithRefresh(iepNoteResolvePath(noteId), {}), [HttpStatus.OK], parseDesign);
}

export async function withdrawIepNote(noteId: string): Promise<ChangeResult<IepDesign>> {
  return change(await deleteJsonWithRefresh(iepNotePath(noteId)), [HttpStatus.OK], parseDesign);
}

// What the SE teacher sees of all their students at once: the semester that holds today.
export const fetchIepOverview = (): Promise<ApiResult<IepOverview>> => read(iepOverviewPath(), iepOverviewResponseSchema);

// The plan of a month for every student of the SE teacher.
// The goals of a week the person scores, and the scores written for them (one per goal).
export const fetchIepScoreBoard = (week: string): Promise<ApiResult<IepScoreBoard>> => read(iepWeekScoresPath(week), iepScoreBoardResponseSchema);

export async function saveIepScores(week: string, scores: { goal_id: string; score: number; achieved: boolean }[]): Promise<ChangeResult<true>> {
  return change(await putJsonWithRefresh(iepWeekScoresPath(), { week_starting: week, scores }), [HttpStatus.OK], () => true);
}

export const fetchIepWeekNarrative = (week: string): Promise<ApiResult<IepWeekNarrative>> => read(iepWeekNarrativePath(week), iepWeekNarrativeResponseSchema);

export async function saveIepWeekNarrative(week: string, expectedVersion: number, groups: IepWeekNarrativeGroup[]): Promise<ChangeResult<IepWeekNarrative>> {
  return change(await putJsonWithRefresh(iepWeekNarrativePath(), { week_starting: week, expected_version: expectedVersion, groups }), [HttpStatus.OK], (json) => iepWeekNarrativeResponseSchema.safeParse(json).data?.data ?? null);
}

export const fetchIepWeekPhotos = (week: string): Promise<ApiResult<IepWeekPhotos>> => read(iepWeekPhotosPath(week), iepWeekPhotosResponseSchema);

const parsePhotos = (json: unknown) => iepWeekPhotosResponseSchema.safeParse(json).data?.data ?? null;

export async function uploadIepWeekPhoto(week: string, studentIds: string[], file: File): Promise<ChangeResult<IepWeekPhotos>> {
  const form = new FormData();
  form.set("week_starting", week);
  for (const id of studentIds) form.append("student_ids", id);
  form.set("file", file);
  return change(await postFormWithRefresh(iepWeekPhotosPath(), form), [HttpStatus.CREATED], parsePhotos);
}

export async function retagIepWeekPhoto(week: string, key: string, studentIds: string[]): Promise<ChangeResult<IepWeekPhotos>> {
  return change(await putJsonWithRefresh(iepWeekPhotoStudentsPath(), { week_starting: week, key, student_ids: studentIds }), [HttpStatus.OK], parsePhotos);
}

export async function removeIepWeekPhoto(week: string, key: string): Promise<ChangeResult<IepWeekPhotos>> {
  return change(await deleteJsonWithRefresh(iepWeekPhotoRemovePath(week, key)), [HttpStatus.OK], parsePhotos);
}

export const fetchIepWeekSend = (week: string): Promise<ApiResult<IepWeekSend>> => read(iepWeekSendPath(week), iepWeekSendResponseSchema);

export const fetchIepWeekReview = (week: string): Promise<ApiResult<IepWeekSend>> => read(iepWeekReviewPath(week), iepWeekSendResponseSchema);

// The coordinator approves the weeks sent for review of some students, or sends them back with the reason.
export async function decideIepWeekReview(week: string, studentIds: string[], decision: "APPROVE" | "REVISE", note?: string): Promise<ChangeResult<IepWeekReviewDecision>> {
  return change(await postJsonWithRefresh(iepWeekReviewDecisionPath(), { week_starting: week, student_ids: studentIds, decision, ...(note ? { note } : {}) }), [HttpStatus.OK], (json) => iepWeekReviewDecisionResponseSchema.safeParse(json).data?.data ?? null);
}

export async function sendIepWeek(week: string): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(iepWeekSendPath(), { week_starting: week }), [HttpStatus.CREATED, HttpStatus.OK], () => true);
}

export const fetchIepPlanBoard = (month: string, week?: string): Promise<ApiResult<IepPlanBoard>> => read(iepPlanBoardPath(month, week), iepPlanBoardResponseSchema);

// The coordinator approves the plan of a week, or sends it back.
// Every plan of the week sent, or approved, at once; the server says who was done and who passed over.
export async function bulkIepWeekPlans(action: "submit" | "approve", week: string): Promise<ChangeResult<IepWeekBulk>> {
  return change(await postJsonWithRefresh(iepWeekPlansAllPath(action), { week_starting: week }), [HttpStatus.OK], (json) => iepWeekBulkResponseSchema.safeParse(json).data?.data ?? null);
}

export type RevisionItem = { goal_id: string; field: IepNoteField; text: string };

export async function decideIepWeekPlan(planId: string, week: string, decision: IepWeekDecision, expectedVersion: number, items: RevisionItem[] = []): Promise<ChangeResult<true>> {
  return change(await postJsonWithRefresh(iepWeekDecisionPath(planId, week), { decision, expected_version: expectedVersion, items }), [HttpStatus.OK], (json) => (iepWeekPlanListResponseSchema.safeParse(json).success ? true : null));
}

// The goals written once for groups of students: the server fills the plans it can and says which it passed over.
// The goals of a group of the week changed for all its students at once; the board of that week comes back.
export async function editIepPlanBoardGroup(id: string, body: IepPlanBoardGroupBody): Promise<ChangeResult<IepPlanBoard>> {
  return change(await putJsonWithRefresh(iepPlanBoardGroupPath(id), body), [HttpStatus.OK], (json) => iepPlanBoardResponseSchema.safeParse(json).data?.data ?? null);
}

export async function applyIepPlanBoard(body: IepPlanBoardBody): Promise<ChangeResult<IepPlanBoardResult>> {
  return change(await postJsonWithRefresh(iepPlanBoardGoalsPath(), body), [HttpStatus.CREATED], (json) => iepPlanBoardResultSchema.safeParse(json).data?.data ?? null);
}
