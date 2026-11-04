import { LoadStatus } from "#lib/constants/academic.ts";
import { ApiPath, schoolHourPath } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import {
  schoolHourRemovedResponseSchema,
  schoolHourResponseSchema,
  schoolHoursResponseSchema,
  type SchoolHour,
  type SchoolHourBody,
} from "#lib/validation/school-hour.ts";
import type { ApiResult } from "./academic-api.ts";
import { change, otherStatus, type ChangeResult } from "./change-result.ts";
import { deleteJsonWithRefresh, getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh } from "./http.ts";

const readOne = (body: unknown) => {
  const parsed = schoolHourResponseSchema.safeParse(body);
  return parsed.success ? parsed.data.data : null;
};

export async function fetchSchoolHours(): Promise<ApiResult<SchoolHour[]>> {
  const response = await getJsonWithRefresh(ApiPath.SCHOOL_HOURS);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = schoolHoursResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

export async function createSchoolHour(body: SchoolHourBody): Promise<ChangeResult<SchoolHour>> {
  return change(await postJsonWithRefresh(ApiPath.SCHOOL_HOURS, body), [HttpStatus.CREATED], readOne);
}

export async function updateSchoolHour(id: string, body: SchoolHourBody): Promise<ChangeResult<SchoolHour>> {
  return change(await putJsonWithRefresh(schoolHourPath(id), body), [HttpStatus.OK], readOne);
}

export async function removeSchoolHour(id: string): Promise<ChangeResult<string>> {
  return change(await deleteJsonWithRefresh(schoolHourPath(id)), [HttpStatus.OK], (body) => {
    const parsed = schoolHourRemovedResponseSchema.safeParse(body);
    return parsed.success ? parsed.data.data.id : null;
  });
}
