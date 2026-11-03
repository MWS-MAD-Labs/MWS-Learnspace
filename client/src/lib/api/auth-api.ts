import { ApiPath } from "#lib/constants/api.ts";
import { SessionStatus } from "#lib/constants/auth.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { meResponseSchema, type Me } from "#lib/validation/auth.ts";
import { getJsonWithRefresh, type JsonResponse } from "./http.ts";

export type MeResult =
  | { status: SessionStatus.AUTHENTICATED; user: Me }
  | { status: SessionStatus.REDIRECTING | SessionStatus.DENIED | SessionStatus.UNAVAILABLE };

function toMeResult(response: JsonResponse): MeResult {
  switch (response.status) {
    case HttpStatus.OK: {
      const parsed = meResponseSchema.safeParse(response.body);
      return parsed.success
        ? { status: SessionStatus.AUTHENTICATED, user: parsed.data.data }
        : { status: SessionStatus.UNAVAILABLE };
    }
    case HttpStatus.UNAUTHORIZED:
      return { status: SessionStatus.REDIRECTING };
    case HttpStatus.FORBIDDEN:
      return { status: SessionStatus.DENIED };
    default:
      return { status: SessionStatus.UNAVAILABLE };
  }
}

export async function fetchMe(): Promise<MeResult> {
  return toMeResult(await getJsonWithRefresh(ApiPath.AUTH_ME));
}
