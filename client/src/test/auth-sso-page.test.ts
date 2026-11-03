import { render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthText } from "#lib/constants/copy.ts";

const { goto, page } = vi.hoisted(() => ({
  goto: vi.fn(),
  page: { url: new URL("http://app.test/auth/sso?returnTo=/journeys") },
}));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({ page }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: SsoPage } = await import("../routes/auth/sso/+page.svelte");

describe("/auth/sso page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    goto.mockClear();
  });

  it("shows signing in and moves into the app without calling the API", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(SsoPage);

    expect(screen.getByRole("status")).toHaveTextContent(AuthText.SIGNING_IN);
    expect(goto).toHaveBeenCalledExactlyOnceWith("/journeys", { replaceState: true });
    expect(fetch).not.toHaveBeenCalled();
  });
});
