import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { classAttentionPath, classRosterPath, classSubjectsPath, classTeachersPath, type ApiUrl, type RosterQuery } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { classAttentionResponseSchema, classSubjectsResponseSchema, classTeachersResponseSchema, rosterResponseSchema, type ClassAttention, type ClassSubject, type ClassTeacher, type RosterList } from "#lib/validation/roster.ts";
import type { ApiResult } from "./academic-api.ts";
import { otherStatus } from "./change-result.ts";
import { getJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

export type RosterParams = Partial<Record<RosterQuery, string>>;
// Where a student list comes from.
export type RosterSource = (params: RosterParams) => Promise<ApiResult<RosterList>>;

export const fetchClassRoster = (classId: string): RosterSource => (params) => read(classRosterPath(classId, params), rosterResponseSchema);
export const fetchClassAttention = (classId: string): Promise<ApiResult<ClassAttention>> =>
  read(classAttentionPath(classId), classAttentionResponseSchema).then((result) => (result.status === LoadStatus.OK ? { status: LoadStatus.OK, data: result.data.students } : result));
export const fetchClassSubjects = (classId: string): Promise<ApiResult<ClassSubject[]>> => read(classSubjectsPath(classId), classSubjectsResponseSchema);
export const fetchClassTeachers = (classId: string): Promise<ApiResult<ClassTeacher[]>> => read(classTeachersPath(classId), classTeachersResponseSchema);
