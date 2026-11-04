import { afterAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { AuthErrorMessage, HubSource } from "../constants/auth";
import { CacheKey, cacheKey } from "../constants/cache";
import { UserStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { MeResponse } from "../model/auth-model";
import { Permission } from "../permissions";
import { FakeCentral, hubCookie, type HubClaimsInput } from "./fake-hub";
import { createPersonTracker } from "./test-utils";

const people = createPersonTracker();

async function getMe(cookie?: string) {
  const res = await web.request("/api/auth/me", { headers: cookie ? { cookie } : {} });
  return { status: res.status, body: (await res.json()) as { data?: MeResponse; errors?: string } };
}

async function getMeAs(claims: HubClaimsInput) {
  return getMe(await hubCookie(claims));
}

const findUser = (sub: string) => prismaClient.user.findUnique({ where: { central_person_id: sub } });

describe("GET /api/auth/me", () => {
  afterAll(async () => {
    await people.cleanup();
  });

  describe("authentication", () => {
    it("returns 401 without cookie", async () => {
      expect(await getMe()).toEqual({ status: 401, body: { errors: AuthErrorMessage.UNAUTHORIZED } });
    });

    it("returns 401 for a malformed token", async () => {
      expect((await getMe("hub_at=not-a-token")).status).toBe(401);
    });

    it("returns 401 for a token signed by another key", async () => {
      const person = people.create("foreign-key");
      expect((await getMeAs({ ...person, signWithForeignKey: true })).status).toBe(401);
    });

    it("returns 401 for an expired token", async () => {
      const person = people.create("expired");
      expect((await getMeAs({ ...person, expiresInSeconds: -60 })).status).toBe(401);
    });

    it("returns 401 for a wrong audience", async () => {
      const person = people.create("audience");
      expect((await getMeAs({ ...person, aud: "other-app" })).status).toBe(401);
    });

    it("returns 401 for a wrong issuer", async () => {
      const person = people.create("issuer");
      expect((await getMeAs({ ...person, iss: "someone-else" })).status).toBe(401);
    });
  });

  describe("access", () => {
    it.each([HubSource.STUDENT, HubSource.INTERN])("returns 403 for source %s without asking Central", async (source) => {
      const person = people.create(`source-${source}`);
      FakeCentral.grant(person.sub);

      const res = await getMeAs({ ...person, source });

      expect(res).toEqual({ status: 403, body: { errors: AuthErrorMessage.ACCESS_DENIED } });
      expect(FakeCentral.hits(person.sub)).toBe(0);
    });

    it("returns 403 when Central has no entitlement", async () => {
      const person = people.create("no-entitlement");
      expect((await getMeAs(person)).status).toBe(403);
      expect(await findUser(person.sub)).toBeNull();
    });

    it.each([
      ["inactive", { is_active: false }],
      ["another person", { person_id: "someone-else" }],
      ["another application", { application_id: "other-app" }],
      ["another organization", { organization_id: "other-organization" }],
      ["empty role", { role: "" }],
      ["role over 128 chars", { role: "R".repeat(129) }],
      ["badly formed permission", { permissions: ["Journey Read"] }],
      ["duplicate permission", { permissions: ["journey.read", "journey.read"] }],
      ["over 200 permissions", { permissions: Array.from({ length: 201 }, (_, i) => `journey.p${i}`) }],
      ["missing version", { version: undefined }],
      ["no permissions", { permissions: [] }],
      ["no use permission", { permissions: ["journey.read"] }],
    ])("returns 403 for an entitlement with %s", async (label, overrides) => {
      const person = people.create(`entitlement-${label.replaceAll(" ", "-")}`);
      FakeCentral.grant(person.sub, overrides);

      expect(await getMeAs(person)).toEqual({ status: 403, body: { errors: AuthErrorMessage.ACCESS_DENIED } });
    });

    it.each([500, 401])("returns 503 when Central answers %d", async (status) => {
      const person = people.create(`central-${status}`);
      FakeCentral.respond(person.sub, { status, body: { errors: "boom" } });

      expect(await getMeAs(person)).toEqual({ status: 503, body: { errors: AuthErrorMessage.UNAVAILABLE } });
    });

    it("does not cache an unavailable answer", async () => {
      const person = people.create("unavailable-retry");
      FakeCentral.respond(person.sub, { status: 500 });
      await getMeAs(person);

      FakeCentral.grant(person.sub);
      expect((await getMeAs(person)).status).toBe(200);
    });
  });

  describe("success", () => {
    it("returns the user and stores it", async () => {
      const person = people.create("success");
      FakeCentral.grant(person.sub, { role: "TEACHER", permissions: [Permission.USE], version: 3 });
      FakeCentral.employeeUnit(person.sub, "unit-primary", "Success Teacher");

      const res = await getMeAs(person);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        email: person.email,
        full_name: "Success Teacher",
        role: "TEACHER",
        permissions: [Permission.USE],
        status: UserStatus.ACTIVE,
        hub: { home_url: expect.any(String), refresh_url: expect.stringContaining("/auth/refresh") },
      });
      expect(res.body.data!.expires_in).toBeGreaterThan(500);
      expect(res.body.data!.expires_in).toBeLessThanOrEqual(600);

      const user = await findUser(person.sub);
      expect(user).toMatchObject({ id: res.body.data!.id, entitlement_version: 3, status: UserStatus.ACTIVE });
    });

    it("drops permissions the manifest does not list", async () => {
      const person = people.create("unknown-keys");
      FakeCentral.grant(person.sub, { permissions: [Permission.USE, "journey.read", "other.app"] });

      const res = await getMeAs(person);

      expect(res.body.data!.permissions).toEqual([Permission.USE]);
      expect(await findUser(person.sub)).toMatchObject({ permissions: [Permission.USE] });
    });

    it("stores the email in lowercase", async () => {
      const person = people.create("uppercase");
      FakeCentral.grant(person.sub);

      const res = await getMeAs({ ...person, email: person.email.toUpperCase() });

      expect(res.body.data!.email).toBe(person.email);
    });

    it("asks Central once while the answer is cached", async () => {
      const person = people.create("cached");
      FakeCentral.grant(person.sub);

      await getMeAs(person);
      await getMeAs(person);

      expect(FakeCentral.hits(person.sub)).toBe(1);
    });

    it("caches a denial", async () => {
      const person = people.create("cached-denial");
      await getMeAs(person);
      await getMeAs(person);

      expect(FakeCentral.hits(person.sub)).toBe(1);
    });

    it("updates the user when the entitlement changes", async () => {
      const person = people.create("updated");
      FakeCentral.grant(person.sub, { role: "TEACHER", version: 1 });
      const first = await getMeAs(person);

      FakeCentral.grant(person.sub, { role: "PRINCIPAL", version: 2 });
      await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
      const second = await getMeAs(person);

      expect(second.body.data).toMatchObject({ id: first.body.data!.id, role: "PRINCIPAL" });
      expect(await findUser(person.sub)).toMatchObject({ entitlement_version: 2 });
    });

    it("disables the user when access is revoked", async () => {
      const person = people.create("revoked");
      FakeCentral.grant(person.sub);
      await getMeAs(person);

      FakeCentral.grant(person.sub, { is_active: false });
      await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));

      expect((await getMeAs(person)).status).toBe(403);
      expect(await findUser(person.sub)).toMatchObject({ status: UserStatus.DISABLED });
    });

    it("activates a disabled user again when access returns", async () => {
      const person = people.create("restored");
      FakeCentral.grant(person.sub, { is_active: false });
      await getMeAs(person);

      FakeCentral.grant(person.sub);
      await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));

      expect((await getMeAs(person)).body.data!.status).toBe(UserStatus.ACTIVE);
    });
  });
});
