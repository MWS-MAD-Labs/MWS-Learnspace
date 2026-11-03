import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath } from "#lib/constants/api.ts";
import { SessionStatus } from "#lib/constants/auth.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { mockFetch, mockFetchRoutes, refreshCalls, validMe } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { fetchMe } = await import("#lib/api/auth-api.ts");

describe("fetchMe", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the user for a valid 200", async () => {
    const fetch = mockFetch(200, { data: validMe() });

    expect(await fetchMe()).toEqual({ status: SessionStatus.AUTHENTICATED, user: validMe() });
    expect(fetch).toHaveBeenCalledWith(ApiPath.AUTH_ME, expect.objectContaining({ credentials: "include" }));
  });

  it.each([
    ["missing data", {}],
    ["missing email", { data: { ...validMe(), email: undefined } }],
    ["email over the limit", { data: validMe({ email: `${"a".repeat(LIMITS.EMAIL_MAX)}@x.id` }) }],
    ["role over the limit", { data: validMe({ role: "R".repeat(LIMITS.ROLE_MAX + 1) }) }],
    ["negative expires_in", { data: validMe({ expires_in: -1 }) }],
    ["bad refresh url", { data: validMe({ hub: { home_url: "http://hub.test/", refresh_url: "not a url" } }) }],
  ])("treats a 200 with %s as unavailable", async (_, body) => {
    mockFetch(200, body);
    expect(await fetchMe()).toEqual({ status: SessionStatus.UNAVAILABLE });
  });

  it.each([
    [401, SessionStatus.REDIRECTING],
    [403, SessionStatus.DENIED],
    [503, SessionStatus.UNAVAILABLE],
    [500, SessionStatus.UNAVAILABLE],
    [429, SessionStatus.UNAVAILABLE],
  ])("maps %d to %s", async (status, expected) => {
    mockFetch(status, { errors: "x" });
    expect(await fetchMe()).toEqual({ status: expected });
  });

  describe("expired Hub token", () => {
    it("renews it in the background and retries once", async () => {
      const fetch = mockFetchRoutes({ me: [{ status: 401 }, { status: 200, body: { data: validMe() } }], refresh: [{ status: 200 }] });

      expect(await fetchMe()).toEqual({ status: SessionStatus.AUTHENTICATED, user: validMe() });
      expect(refreshCalls(fetch)).toHaveLength(1);
    });

    it("redirects when the Hub refuses to renew", async () => {
      const fetch = mockFetchRoutes({ me: [{ status: 401 }], refresh: [{ status: 401 }] });

      expect(await fetchMe()).toEqual({ status: SessionStatus.REDIRECTING });
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("redirects when /me is still 401 after renewing, without trying again", async () => {
      const fetch = mockFetchRoutes({ me: [{ status: 401 }], refresh: [{ status: 200 }] });

      expect(await fetchMe()).toEqual({ status: SessionStatus.REDIRECTING });
      expect(refreshCalls(fetch)).toHaveLength(1);
    });

    it("does not renew for other errors", async () => {
      const fetch = mockFetchRoutes({ me: [{ status: 403 }] });

      await fetchMe();
      expect(refreshCalls(fetch)).toHaveLength(0);
    });
  });

  it("treats a network error as unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await fetchMe()).toEqual({ status: SessionStatus.UNAVAILABLE });
  });

  it("treats a non-JSON body as unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 200 })));
    expect(await fetchMe()).toEqual({ status: SessionStatus.UNAVAILABLE });
  });
});
