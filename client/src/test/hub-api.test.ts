import { afterEach, describe, expect, it, vi } from "vitest";
import { HUB_REQUEST_HEADER, HubPath } from "#lib/constants/api.ts";
import { HUB_URL, mockFetch } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { refreshHubToken } = await import("#lib/api/hub-api.ts");

describe("refreshHubToken", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts to the Hub with its cookie and header", async () => {
    const fetch = mockFetch(200);

    expect(await refreshHubToken()).toBe(true);
    expect(fetch).toHaveBeenCalledWith(`${HUB_URL}${HubPath.REFRESH}`, {
      method: "POST",
      credentials: "include",
      headers: HUB_REQUEST_HEADER,
    });
  });

  it.each([401, 403, 500])("returns false for %d", async (status) => {
    mockFetch(status);
    expect(await refreshHubToken()).toBe(false);
  });

  it("returns false when the Hub can not be reached", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await refreshHubToken()).toBe(false);
  });
});
