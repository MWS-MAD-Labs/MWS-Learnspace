import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionStatus } from "#lib/constants/auth.ts";
import { mockFetch, mockFetchRoutes, mockLocation, validMe } from "./auth-fixtures.ts";

const lifecycle = vi.hoisted(() => ({
  keepFresh: vi.fn(() => vi.fn()),
  watchSession: vi.fn(() => vi.fn()),
}));
vi.mock("mws-central-auth/client", () => lifecycle);
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { session } = await import("#lib/stores/session.svelte.ts");
const { ssoUrl } = await import("#lib/utils/sso.ts");

type LifecycleCall = { onEnded?: () => void; onRevoked?: () => void; check?: () => Promise<boolean> };
const firstArg = (fn: { mock: { calls: unknown[][] } }) => fn.mock.calls[0]![0] as LifecycleCall;

describe("session store", () => {
  let assign: ReturnType<typeof mockLocation>;

  beforeEach(() => {
    assign = mockLocation("/journeys", "");
  });

  afterEach(() => {
    session.stop();
    session.user = null;
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("becomes authenticated and starts the lifecycle once", async () => {
    mockFetch(200, { data: validMe({ expires_in: 120 }) });

    await session.load();
    await session.load();

    expect(session.status).toBe(SessionStatus.AUTHENTICATED);
    expect(session.user?.email).toBe(validMe().email);
    expect(lifecycle.keepFresh).toHaveBeenCalledOnce();
    expect(firstArg(lifecycle.keepFresh)).toMatchObject({
      refreshUrl: validMe().hub.refresh_url,
      initialExpiresIn: 120,
    });
    expect(lifecycle.watchSession).toHaveBeenCalledOnce();
  });

  it("redirects to SSO on 401", async () => {
    mockFetch(401);
    await session.load();

    expect(session.status).toBe(SessionStatus.REDIRECTING);
    expect(assign).toHaveBeenCalledWith(ssoUrl("/journeys"));
    expect(lifecycle.keepFresh).not.toHaveBeenCalled();
  });

  it("stays on the page when the Hub token is renewed", async () => {
    mockFetchRoutes({ me: [{ status: 401 }, { status: 200, body: { data: validMe() } }], refresh: [{ status: 200 }] });
    await session.load();

    expect(session.status).toBe(SessionStatus.AUTHENTICATED);
    expect(assign).not.toHaveBeenCalled();
  });

  it.each([
    [403, SessionStatus.DENIED],
    [503, SessionStatus.UNAVAILABLE],
  ])("shows %d as %s without redirecting", async (status, expected) => {
    mockFetch(status);
    await session.load();

    expect(session.status).toBe(expected);
    expect(assign).not.toHaveBeenCalled();
  });

  it("retries after a failure", async () => {
    mockFetch(503);
    await session.load();
    mockFetch(200, { data: validMe() });
    await session.retry();

    expect(session.status).toBe(SessionStatus.AUTHENTICATED);
  });

  it("redirects when the Hub ends the session", async () => {
    mockFetch(200, { data: validMe() });
    await session.load();

    firstArg(lifecycle.keepFresh).onEnded!();
    expect(assign).toHaveBeenCalledWith(ssoUrl("/journeys"));
  });

  it("redirects when another app signed out", async () => {
    mockFetch(200, { data: validMe() });
    await session.load();

    firstArg(lifecycle.watchSession).onRevoked!();
    expect(assign).toHaveBeenCalledWith(ssoUrl("/journeys"));
  });

  it("checks the session with /me", async () => {
    mockFetch(200, { data: validMe() });
    await session.load();
    const check = firstArg(lifecycle.watchSession).check!;

    expect(await check()).toBe(true);
    mockFetch(401);
    expect(await check()).toBe(false);
  });

  it("stops the lifecycle", async () => {
    const stopFresh = vi.fn();
    const stopWatch = vi.fn();
    lifecycle.keepFresh.mockReturnValueOnce(stopFresh);
    lifecycle.watchSession.mockReturnValueOnce(stopWatch);
    mockFetch(200, { data: validMe() });
    await session.load();

    session.stop();

    expect(stopFresh).toHaveBeenCalledOnce();
    expect(stopWatch).toHaveBeenCalledOnce();
  });
});
