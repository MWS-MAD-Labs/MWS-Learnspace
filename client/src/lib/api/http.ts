import type { ApiUrl } from "#lib/constants/api.ts";
import { HttpMethod, HttpStatus } from "#lib/constants/ui.ts";
import { refreshHubToken } from "./hub-api.ts";

// Network errors become status 0 so callers handle every outcome the same way.
export const NETWORK_ERROR_STATUS = 0;

export type JsonResponse = { status: number; body: unknown };

async function sendJson(path: ApiUrl, method: HttpMethod, body?: unknown): Promise<JsonResponse> {
  try {
    const response = await fetch(path, {
      method,
      credentials: "include",
      headers: { Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const parsed: unknown = await response.json().catch(() => null);
    return { status: response.status, body: parsed };
  } catch {
    return { status: NETWORK_ERROR_STATUS, body: null };
  }
}

// An expired Hub token is renewed in the background once and the call retried,
// so the user only leaves the page when the Hub session is over.
async function withRefresh(send: () => Promise<JsonResponse>): Promise<JsonResponse> {
  const response = await send();
  if (response.status !== HttpStatus.UNAUTHORIZED) return response;
  if (!(await refreshHubToken())) return response;
  return send();
}

export const getJson = (path: ApiUrl) => sendJson(path, HttpMethod.GET);

export const getJsonWithRefresh = (path: ApiUrl) => withRefresh(() => getJson(path));

export const putJsonWithRefresh = (path: ApiUrl, body: unknown) => withRefresh(() => sendJson(path, HttpMethod.PUT, body));

export const postJsonWithRefresh = (path: ApiUrl, body: unknown) => withRefresh(() => sendJson(path, HttpMethod.POST, body));

export const deleteJsonWithRefresh = (path: ApiUrl) => withRefresh(() => sendJson(path, HttpMethod.DELETE));
