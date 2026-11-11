import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { iepGoalPath, iepGoalReopenPath, iepGoalsPath, iepNotePath, iepNoteResolvePath, iepNotesPath, iepPlanPath, iepGoalVersionsPath, iepProgressPath, iepQueueCountsPath, iepReadinessPath, iepStudentPath, iepStudentsPath, type ApiUrl, type IepQuery } from "#lib/constants/api.ts";
import type { IepReadiness } from "#lib/constants/iep.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { iepDesignResponseSchema, iepListResponseSchema, iepProgressResponseSchema, iepQueueCountsResponseSchema, type IepDesign, type IepGoalBody, type IepList, type IepProgress, type IepQueueCounts } from "#lib/validation/iep.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { deleteJsonWithRefresh, getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

const parseDesign = (body: unknown): IepDesign | null => iepDesignResponseSchema.safeParse(body).data?.data ?? null;

export const fetchIepStudents = (params: Partial<Record<IepQuery, string>>): Promise<ApiResult<IepList>> => read(iepStudentsPath(params), iepListResponseSchema);

export const fetchIepQueueCounts = (): Promise<ApiResult<IepQueueCounts>> => read(iepQueueCountsPath(), iepQueueCountsResponseSchema);

export const fetchIepProgress = (studentId: string): Promise<ApiResult<IepProgress>> => read(iepProgressPath(studentId), iepProgressResponseSchema);

export const fetchIepDesign = (studentId: string): Promise<ApiResult<IepDesign>> => read(iepStudentPath(studentId), iepDesignResponseSchema);

export async function addIepGoal(studentId: string, body: IepGoalBody): Promise<ChangeResult<IepDesign>> {
  return change(await postJsonWithRefresh(iepGoalsPath(studentId), body), [HttpStatus.CREATED], parseDesign);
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

export async function setIepReadiness(studentId: string, body: { expected_version: number; readiness: IepReadiness }): Promise<ChangeResult<IepDesign>> {
  return change(await putJsonWithRefresh(iepReadinessPath(studentId), body), [HttpStatus.OK], parseDesign);
}

export async function deleteIepPlan(studentId: string, version: number): Promise<ChangeResult<IepDesign>> {
  return change(await deleteJsonWithRefresh(iepPlanPath(studentId, version)), [HttpStatus.OK], parseDesign);
}

export async function addIepNote(studentId: string, body: { goal_id: string | null; text: string }): Promise<ChangeResult<IepDesign>> {
  return change(await postJsonWithRefresh(iepNotesPath(studentId), body), [HttpStatus.CREATED], parseDesign);
}

export async function resolveIepNote(noteId: string): Promise<ChangeResult<IepDesign>> {
  return change(await putJsonWithRefresh(iepNoteResolvePath(noteId), {}), [HttpStatus.OK], parseDesign);
}

export async function withdrawIepNote(noteId: string): Promise<ChangeResult<IepDesign>> {
  return change(await deleteJsonWithRefresh(iepNotePath(noteId)), [HttpStatus.OK], parseDesign);
}
