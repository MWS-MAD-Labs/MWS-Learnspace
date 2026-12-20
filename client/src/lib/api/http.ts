import type { ApiUrl, GuardianUrl } from "#lib/constants/api.ts";
import { HttpMethod, HttpStatus } from "#lib/constants/ui.ts";
import { refreshHubToken } from "./hub-api.ts";
import { appPath } from "#lib/utils/app-path.ts";

// Network errors become status 0 so callers handle every outcome the same way.
export const NETWORK_ERROR_STATUS = 0;

export type JsonResponse = { status: number; body: unknown };

async function sendJson(path: ApiUrl | GuardianUrl, method: HttpMethod, body?: unknown): Promise<JsonResponse> {
  try {
    const response = await fetch(appPath(path), {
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

// A form with a file. The browser writes the content type, with the boundary, so none is set here.
async function sendForm(path: ApiUrl, form: FormData): Promise<JsonResponse> {
  try {
    const response = await fetch(appPath(path), { method: HttpMethod.POST, credentials: "include", headers: { Accept: "application/json" }, body: form });
    return { status: response.status, body: await response.json().catch(() => null) };
  } catch {
    return { status: NETWORK_ERROR_STATUS, body: null };
  }
}

// A file, read with the cookie of the app. The answer is the bytes, or the status when there are none.
export type BlobResponse = { status: number; blob: Blob | null };

async function sendBlob(path: ApiUrl): Promise<BlobResponse> {
  try {
    const response = await fetch(appPath(path), { method: HttpMethod.GET, credentials: "include" });
    return { status: response.status, blob: response.ok ? await response.blob() : null };
  } catch {
    return { status: NETWORK_ERROR_STATUS, blob: null };
  }
}

export async function getBlobWithRefresh(path: ApiUrl): Promise<BlobResponse> {
  const response = await sendBlob(path);
  if (response.status !== HttpStatus.UNAUTHORIZED) return response;
  return (await refreshHubToken()) ? sendBlob(path) : response;
}

export const getJson = (path: ApiUrl | GuardianUrl) => sendJson(path, HttpMethod.GET);

// The guardian portal has its own session, so these two never try the Hub token refresh.
export const postJson = (path: GuardianUrl, body: unknown) => sendJson(path, HttpMethod.POST, body);

export const getJsonWithRefresh = (path: ApiUrl) => withRefresh(() => getJson(path));

export const putJsonWithRefresh = (path: ApiUrl, body: unknown) => withRefresh(() => sendJson(path, HttpMethod.PUT, body));

export const postJsonWithRefresh = (path: ApiUrl, body: unknown) => withRefresh(() => sendJson(path, HttpMethod.POST, body));

export const postFormWithRefresh = (path: ApiUrl, form: FormData) => withRefresh(() => sendForm(path, form));

export const deleteJsonWithRefresh = (path: ApiUrl) => withRefresh(() => sendJson(path, HttpMethod.DELETE));
