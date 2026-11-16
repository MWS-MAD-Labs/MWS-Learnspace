import { LoadStatus } from "#lib/constants/academic.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { redirectToSso } from "#lib/utils/sso.ts";
import { errorBodySchema } from "#lib/validation/attendance.ts";
import type { JsonResponse } from "./http.ts";

type Other = { status: LoadStatus.FORBIDDEN | LoadStatus.NOT_FOUND | LoadStatus.UNAVAILABLE | LoadStatus.REDIRECTING };

// What a change came to. A refusal carries the server's reason, for the form to show;
// CONFLICT is a 409, such as a draft someone else saved first.
export type ChangeResult<T> = { status: LoadStatus.OK; data: T } | { status: LoadStatus.INVALID | LoadStatus.CONFLICT; message: string } | Other;

export function otherStatus(response: JsonResponse): Other {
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

function refusal(response: JsonResponse): ChangeResult<never> {
  const parsed = errorBodySchema.safeParse(response.body);
  if (!parsed.success) return { status: LoadStatus.UNAVAILABLE };
  return { status: response.status === HttpStatus.CONFLICT ? LoadStatus.CONFLICT : LoadStatus.INVALID, message: parsed.data.errors };
}

export function change<T>(response: JsonResponse, success: number[], read: (body: unknown) => T | null): ChangeResult<T> {
  if (success.includes(response.status)) {
    const data = read(response.body);
    return data === null ? { status: LoadStatus.UNAVAILABLE } : { status: LoadStatus.OK, data };
  }
  if (response.status === HttpStatus.BAD_REQUEST || response.status === HttpStatus.CONFLICT || response.status === HttpStatus.PAYLOAD_TOO_LARGE) return refusal(response);
  return otherStatus(response);
}
