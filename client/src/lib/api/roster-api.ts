import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { classRosterPath, classTeachersPath, mtssStudentsPath, type ApiUrl, type RosterQuery } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { classTeachersResponseSchema, rosterResponseSchema, type ClassTeacher, type RosterList } from "#lib/validation/roster.ts";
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
// Where a student list comes from: a class, or every class a person reaches in MTSS.
export type RosterSource = (params: RosterParams) => Promise<ApiResult<RosterList>>;

export const fetchMtssStudents: RosterSource = (params) => read(mtssStudentsPath(params), rosterResponseSchema);
export const fetchClassRoster = (classId: string): RosterSource => (params) => read(classRosterPath(classId, params), rosterResponseSchema);
export const fetchClassTeachers = (classId: string): Promise<ApiResult<ClassTeacher[]>> => read(classTeachersPath(classId), classTeachersResponseSchema);
