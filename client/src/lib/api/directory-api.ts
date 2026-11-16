import { LoadStatus } from "#lib/constants/academic.ts";
import { DirectoryQuery, directoryStudentsPath, directoryTeachersPath, type DirectoryPath } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { directoryStudentResponseSchema, directoryTeacherResponseSchema, type DirectoryStudentList, type DirectoryTeacherList } from "#lib/validation/directory.ts";
import type { ApiResult } from "./academic-api.ts";
import { otherStatus } from "./change-result.ts";
import { getJsonWithRefresh } from "./http.ts";

const read = async <T>(path: DirectoryPath, schema: { safeParse: (value: unknown) => { success: boolean; data?: { data: T } } }): Promise<ApiResult<T>> => {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success && parsed.data ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
};

export const fetchDirectoryStudents = (params: Partial<Record<DirectoryQuery, string>>): Promise<ApiResult<DirectoryStudentList>> =>
  read(directoryStudentsPath(params), directoryStudentResponseSchema);

export const fetchDirectoryTeachers = (params: Partial<Record<DirectoryQuery, string>>): Promise<ApiResult<DirectoryTeacherList>> =>
  read(directoryTeachersPath(params), directoryTeacherResponseSchema);
