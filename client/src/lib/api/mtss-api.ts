import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { mtssClassPath, mtssClassesPath, mtssStudentsPath, type ApiUrl, type MtssQuery } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import {
  mtssClassDetailResponseSchema,
  mtssClassListResponseSchema,
  mtssStudentListResponseSchema,
  type MtssClassDetail,
  type MtssClassList,
  type MtssStudentList,
} from "#lib/validation/mtss.ts";
import type { ApiResult } from "./academic-api.ts";
import { otherStatus } from "./change-result.ts";
import { getJsonWithRefresh } from "./http.ts";

async function read<T extends z.ZodType<{ data: unknown }>>(path: ApiUrl, schema: T): Promise<ApiResult<z.infer<T>["data"]>> {
  const response = await getJsonWithRefresh(path);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

type Params = Partial<Record<MtssQuery, string>>;

export const fetchMtssStudents = (params: Params): Promise<ApiResult<MtssStudentList>> => read(mtssStudentsPath(params), mtssStudentListResponseSchema);
export const fetchMtssClasses = (params: Params): Promise<ApiResult<MtssClassList>> => read(mtssClassesPath(params), mtssClassListResponseSchema);
export const fetchMtssClass = (id: string): Promise<ApiResult<MtssClassDetail>> => read(mtssClassPath(id), mtssClassDetailResponseSchema);
