import { vi } from "vitest";
import type { Me } from "#lib/validation/auth.ts";

export const HUB_URL = "http://hub.test";
export const APP_URL = "http://app.test";

export const validMe = (overrides: Partial<Me> = {}): Me => ({
  id: "6f0c4c1e-0000-4000-8000-000000000001",
  full_name: "Test Teacher",
  email: "teacher@millennia21.id",
  role: "TEACHER",
  permissions: ["learnspace.use"],
  status: "ACTIVE",
  hub: { home_url: `${HUB_URL}/`, refresh_url: `${HUB_URL}/auth/refresh` },
  expires_in: 300,
  ...overrides,
});

// Replaces fetch with one that answers every call with the given status and body.
export function mockFetch(status: number, body: unknown = {}) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

export function mockLocation(pathname = "/journeys", search = "?tab=draft", hash = "") {
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname, search, hash, href: `${APP_URL}${pathname}${search}${hash}`, assign });
  return assign;
}

type FakeReply = { status: number; body?: unknown };

// Answers /api calls and Hub refresh calls separately, in order. The last reply repeats.
export function mockFetchRoutes(routes: { me: FakeReply[]; refresh?: FakeReply[] }) {
  const queues = { me: [...routes.me], refresh: [...(routes.refresh ?? [{ status: 401 }])] };
  const next = (queue: FakeReply[]) => (queue.length > 1 ? queue.shift()! : queue[0]!);
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const reply = String(input).endsWith("/auth/refresh") ? next(queues.refresh) : next(queues.me);
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

export const refreshCalls = (fetch: ReturnType<typeof vi.fn>) =>
  fetch.mock.calls.filter(([input]) => String(input).endsWith("/auth/refresh"));
