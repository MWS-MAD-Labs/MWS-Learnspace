import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath } from "#lib/constants/api.ts";
import { Route } from "#lib/constants/routes.ts";
import { APP_URL, HUB_URL, mockLocation } from "./auth-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/env/public", () => ({ PUBLIC_APP_BASE_PATH: "/learnspace", PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { enterApp, goToHub, redirectToSso, safeReturnPath, ssoUrl } = await import("#lib/utils/sso.ts");

describe("sso", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("encodes returnTo", () => {
    expect(ssoUrl("/journeys?tab=draft&x=1")).toBe(`/learnspace${ApiPath.AUTH_SSO}?returnTo=%2Fjourneys%3Ftab%3Ddraft%26x%3D1`);
  });

  it("uses the app SSO endpoint and keeps the complete return URL", () => {
    const assign = mockLocation("/learnspace/journeys", "?tab=draft", "#details");
    redirectToSso();
    expect(assign).toHaveBeenCalledOnce();
    const redirect = new URL(assign.mock.calls[0]![0], APP_URL);
    expect(redirect.pathname).toBe("/learnspace/api/auth/sso");
    expect(redirect.searchParams.get("returnTo")).toBe(`${APP_URL}/learnspace/journeys?tab=draft#details`);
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
    enterApp(new URL(`${APP_URL}/learnspace/auth/sso?returnTo=/learnspace/journeys`));
    expect(goto).toHaveBeenCalledWith("/learnspace/journeys", { replaceState: true });
  });

  it("enters the app at home without returnTo", () => {
    enterApp(new URL(`${APP_URL}/learnspace/auth/sso`));
    expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true });
  });
});
