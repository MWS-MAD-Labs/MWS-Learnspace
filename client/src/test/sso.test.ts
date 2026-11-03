import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath } from "#lib/constants/api.ts";
import { Route } from "#lib/constants/routes.ts";
import { HUB_URL, mockLocation } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ goto }));

const { enterApp, goToHub, redirectToSso, safeReturnPath, ssoUrl } = await import("#lib/utils/sso.ts");

describe("sso", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("encodes returnTo", () => {
    expect(ssoUrl("/journeys?tab=draft&x=1")).toBe(`${ApiPath.AUTH_SSO}?returnTo=%2Fjourneys%3Ftab%3Ddraft%26x%3D1`);
  });

  it("redirects back to the current path and query", () => {
    const assign = mockLocation("/journeys", "?tab=draft");
    redirectToSso();
    expect(assign).toHaveBeenCalledWith(ssoUrl("/journeys?tab=draft"));
  });

  it("goes to the Hub", () => {
    const assign = mockLocation();
    goToHub();
    expect(assign).toHaveBeenCalledWith(HUB_URL);
  });

  it.each([
    ["/journeys?tab=draft", "/journeys?tab=draft"],
    [null, Route.HOME],
    ["", Route.HOME],
    ["//evil.example", Route.HOME],
    ["/\\evil.example", Route.HOME],
    ["https://evil.example", Route.HOME],
    ["journeys", Route.HOME],
  ])("safeReturnPath(%s) is %s", (value, expected) => {
    expect(safeReturnPath(value)).toBe(expected);
  });

  it("enters the app at returnTo without adding history", () => {
    enterApp(new URL("http://app.test/auth/sso?returnTo=/journeys"));
    expect(goto).toHaveBeenCalledWith("/journeys", { replaceState: true });
  });

  it("enters the app at home without returnTo", () => {
    enterApp(new URL("http://app.test/auth/sso"));
    expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true });
  });
});
