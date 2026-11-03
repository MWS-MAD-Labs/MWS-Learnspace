import { afterAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { AuthErrorMessage, SsoRestoreFlag } from "../constants/auth";
import { LIMITS } from "../constants/limits";
import { env } from "../lib/env";
import { hubCookie } from "./fake-hub";
import { createPersonTracker } from "./test-utils";

const people = createPersonTracker();

async function sso(query: Record<string, string>, cookie?: string) {
  const res = await web.request(`/api/auth/sso?${new URLSearchParams(query)}`, {
    headers: cookie ? { cookie } : {},
  });
  return { status: res.status, location: res.headers.get("location"), res };
}

async function validCookie() {
  return hubCookie(people.create("sso"));
}

describe("GET /api/auth/sso", () => {
  afterAll(async () => {
    await people.cleanup();
  });

  describe("with a valid Hub cookie", () => {
    it("redirects to APP_BASE_URL by default", async () => {
      const res = await sso({}, await validCookie());
      expect(res).toMatchObject({ status: 302, location: env.APP_BASE_URL });
    });

    it("redirects to a relative returnTo on the client", async () => {
      const res = await sso({ returnTo: "/journeys?tab=draft" }, await validCookie());
      expect(res.location).toBe(`${env.APP_BASE_URL}/journeys?tab=draft`);
    });

    it("redirects to an absolute returnTo on the client origin", async () => {
      const res = await sso({ returnTo: `${env.APP_BASE_URL}/attendance` }, await validCookie());
      expect(res.location).toBe(`${env.APP_BASE_URL}/attendance`);
    });

    it("does not ask Central", async () => {
      const res = await sso({ returnTo: "/" }, await validCookie());
      expect(res.status).toBe(302);
    });
  });

  describe("without a Hub cookie", () => {
    it("sends the browser to the Hub to restore the token", async () => {
      const res = await sso({ returnTo: "/journeys" });
      const location = new URL(res.location!);

      expect(res.status).toBe(302);
      expect(`${location.origin}${location.pathname}`).toBe(`${env.HUB_BASE_URL}/auth/restore`);

      const back = new URL(location.searchParams.get("return")!);
      expect(`${back.origin}${back.pathname}`).toBe(`${env.APP_BASE_URL}/api/auth/sso`);
      expect(back.searchParams.get("returnTo")).toBe(`${env.APP_BASE_URL}/journeys`);
      expect(back.searchParams.get("restored")).toBe(SsoRestoreFlag.RESTORED);
    });

    it("sends the browser to the Hub front page after a failed restore", async () => {
      const res = await sso({ restored: SsoRestoreFlag.RESTORED });
      expect(res.status).toBe(302);
      expect(res.location!.replace(/\/$/, "")).toBe(env.HUB_BASE_URL);
    });

    it("treats an expired cookie like no cookie", async () => {
      const cookie = await hubCookie({ ...people.create("sso-expired"), expiresInSeconds: -60 });
      const res = await sso({ restored: SsoRestoreFlag.RESTORED }, cookie);
      expect(res.location!.replace(/\/$/, "")).toBe(env.HUB_BASE_URL);
    });
  });

  describe("validation", () => {
    it.each([
      ["another site", "https://evil.example/steal"],
      ["protocol-relative url", "//evil.example"],
      ["backslash path", "/\\evil.example"],
      ["javascript url", "javascript:alert(1)"],
      ["plain text", "journeys"],
    ])("rejects returnTo as %s", async (_, returnTo) => {
      const res = await sso({ returnTo });
      expect(res.status).toBe(400);
      expect(await res.res.json()).toEqual({ errors: AuthErrorMessage.INVALID_RETURN_TO });
    });

    it(`rejects returnTo longer than ${LIMITS.RETURN_TO_MAX} chars`, async () => {
      const res = await sso({ returnTo: `/${"a".repeat(LIMITS.RETURN_TO_MAX)}` });
      expect(res.status).toBe(400);
      expect(((await res.res.json()) as { errors: string }).errors).toContain(AuthErrorMessage.RETURN_TO_TOO_LONG);
    });

    it("rejects an unknown restored value", async () => {
      expect((await sso({ restored: "yes" })).status).toBe(400);
    });

    it("rejects unknown query fields", async () => {
      expect((await sso({ next: "/" })).status).toBe(400);
    });
  });
});
