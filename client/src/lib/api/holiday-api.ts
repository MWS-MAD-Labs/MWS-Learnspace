import { LoadStatus } from "#lib/constants/academic.ts";
import { ApiPath, holidayPath } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { redirectToSso } from "#lib/utils/sso.ts";
import { errorBodySchema } from "#lib/validation/attendance.ts";
import {
  holidayRemovedResponseSchema,
  holidayResponseSchema,
  holidaysResponseSchema,
  type Holiday,
  type HolidayBody,
} from "#lib/validation/holiday.ts";
import type { ApiResult } from "./academic-api.ts";
import { deleteJsonWithRefresh, getJsonWithRefresh, postJsonWithRefresh, putJsonWithRefresh, type JsonResponse } from "./http.ts";

// What a change to the list came to. A refusal carries the server's reason, for the form to show.
export type HolidayChange<T> =
  | { status: LoadStatus.OK; data: T }
  | { status: LoadStatus.INVALID | LoadStatus.CONFLICT; message: string }
  | { status: LoadStatus.FORBIDDEN | LoadStatus.NOT_FOUND | LoadStatus.UNAVAILABLE | LoadStatus.REDIRECTING };

function otherStatus(response: JsonResponse): { status: LoadStatus.FORBIDDEN | LoadStatus.NOT_FOUND | LoadStatus.UNAVAILABLE | LoadStatus.REDIRECTING } {
  switch (response.status) {
    case HttpStatus.UNAUTHORIZED:
      redirectToSso();
      return { status: LoadStatus.REDIRECTING };
    case HttpStatus.FORBIDDEN:
      return { status: LoadStatus.FORBIDDEN };
    case HttpStatus.NOT_FOUND:
      return { status: LoadStatus.NOT_FOUND };
    default:
      return { status: LoadStatus.UNAVAILABLE };
  }
}

function refusal(response: JsonResponse): HolidayChange<never> {
  const parsed = errorBodySchema.safeParse(response.body);
  if (!parsed.success) return { status: LoadStatus.UNAVAILABLE };
  return { status: response.status === HttpStatus.CONFLICT ? LoadStatus.CONFLICT : LoadStatus.INVALID, message: parsed.data.errors };
}

function change<T>(response: JsonResponse, success: number[], read: (body: unknown) => T | null): HolidayChange<T> {
  if (success.includes(response.status)) {
    const data = read(response.body);
    return data === null ? { status: LoadStatus.UNAVAILABLE } : { status: LoadStatus.OK, data };
  }
  if (response.status === HttpStatus.BAD_REQUEST || response.status === HttpStatus.CONFLICT) return refusal(response);
  return otherStatus(response);
}

const readHoliday = (body: unknown) => {
  const parsed = holidayResponseSchema.safeParse(body);
  return parsed.success ? parsed.data.data : null;
};

export async function fetchHolidays(): Promise<ApiResult<Holiday[]>> {
  const response = await getJsonWithRefresh(ApiPath.SCHOOL_HOLIDAYS);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = holidaysResponseSchema.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
}

export async function createHoliday(body: HolidayBody): Promise<HolidayChange<Holiday>> {
  return change(await postJsonWithRefresh(ApiPath.SCHOOL_HOLIDAYS, body), [HttpStatus.CREATED], readHoliday);
}

export async function updateHoliday(id: string, body: HolidayBody): Promise<HolidayChange<Holiday>> {
  return change(await putJsonWithRefresh(holidayPath(id), body), [HttpStatus.OK], readHoliday);
}

export async function removeHoliday(id: string): Promise<HolidayChange<string>> {
  return change(await deleteJsonWithRefresh(holidayPath(id)), [HttpStatus.OK], (body) => {
    const parsed = holidayRemovedResponseSchema.safeParse(body);
    return parsed.success ? parsed.data.data.id : null;
  });
}
