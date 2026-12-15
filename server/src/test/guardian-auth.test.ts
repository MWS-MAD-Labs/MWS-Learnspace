import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { createHash } from "node:crypto";
import { CacheKey, cacheKey } from "../constants/cache";
import { GUARDIAN_SESSION_COOKIE, GuardianAuthMessage } from "../constants/guardian-auth";
import { LIMITS } from "../constants/limits";
import { prismaClient } from "../lib/prisma";
import { testOutbox } from "../lib/mailer";
import { redis } from "../lib/redis";
import type { GuardianPrincipal } from "../model/guardian-auth-model";
import { ClassSyncService } from "../service/class-sync-service";
import { GuardianAuthService } from "../service/guardian-auth-service";
import { GuardianSyncService } from "../service/guardian-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralClass, deleteAllTestData, deleteTestClassData, syncTestYear } from "./class-fixtures";
import { FakeCentral } from "./fake-hub";
import { centralGuardian, centralStudent } from "./student-fixtures";
import { closePortalFixture, openPortalToday } from "./portal-fixtures";
import { clearRedisKeys, TEST_RUN_ID } from "./test-utils";

const MOM = `${TEST_RUN_ID}-mom@parents.example.com`;
const DAD = `${TEST_RUN_ID}-dad@parents.example.com`;
const STRANGER = `${TEST_RUN_ID}-stranger@parents.example.com`;

const sessionKeys = new Set<string>();

const post = (path: string, body: unknown, cookie?: string) =>
  web.request(`/api/guardian-auth${path}`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
const me = (cookie?: string) => web.request("/api/guardian-auth/me", { headers: cookie ? { cookie } : {} });
const json = async <T>(res: Response) => (await res.json()) as { data?: T; errors?: string };

// The token of the last sign-in link mailed to an address.
const lastLink = (to: string) => {
  const mail = [...testOutbox].reverse().find((item) => item.to === to.toLowerCase());
  return mail ? new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("link") : null;
};
const mailsTo = (to: string) => testOutbox.filter((item) => item.to === to);

// Asks for a sign-in link by mail and opens it, as a guardian does.
async function signIn(email = MOM) {
  await redis.del(cacheKey(CacheKey.GUARDIAN_COOLDOWN, email.toLowerCase()));
  await post("/link/request", { email });
  const token = lastLink(email)!;
  sessionKeys.add(hashKey(CacheKey.GUARDIAN_LINK, token));
  return useLink(token);
}

const hashKey = (prefix: CacheKey, token: string) => cacheKey(prefix, createHash("sha256").update(token).digest("hex"));

// A link made for the address, its token, and the key it is kept under so the test can clear it.
async function linkFor(email: string, seconds?: number) {
  const url = new URL(await GuardianAuthService.issueLink(email, seconds));
  const token = url.searchParams.get("link")!;
  sessionKeys.add(hashKey(CacheKey.GUARDIAN_LINK, token));
  return { url, token };
}

async function useLink(token: string) {
  const res = await post("/link", { token });
  const session = /learnspace_guardian=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[1];
  if (session) sessionKeys.add(hashKey(CacheKey.GUARDIAN_SESSION, session));
  return { res, cookie: `${GUARDIAN_SESSION_COOKIE}=${session}` };
}

const clearKeys = async () => {
  await clearRedisKeys(cacheKey(CacheKey.GUARDIAN_COOLDOWN, TEST_RUN_ID));
  if (sessionKeys.size > 0) await redis.del(...sessionKeys);
  sessionKeys.clear();
};

describe("guardian sign-in with a link by email", () => {
  beforeAll(async () => {
    await openPortalToday();
    await deleteTestClassData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a")]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([centralStudent("ana"), centralStudent("budi")]);
    await StudentSyncService.syncStudents();
  });

  beforeEach(async () => {
    FakeCentral.guardians([
      centralGuardian("ana", "mom-a", { full_name: "Siti Ibu", type: "MOTHER", email: MOM, is_primary: true }),
      centralGuardian("budi", "mom-b", { full_name: "Siti Ibu", type: "MOTHER", email: MOM }),
      centralGuardian("ana", "dad", { full_name: "Joko Ayah", type: "FATHER", email: DAD }),
    ]);
    await GuardianSyncService.syncGuardians({ dryRun: false });
    testOutbox.length = 0;
  });

  afterEach(async () => {
    await clearKeys();
    FakeGuardians();
  });

  afterAll(async () => {
    await closePortalFixture();
    await clearKeys();
    await deleteAllTestData();
  });

  function FakeGuardians() {
    FakeCentral.resetGuardians();
  }

  it("mails a sign-in link to a guardian Central lists, and says the same to anyone else", async () => {
    const known = await post("/link/request", { email: MOM });
    const unknown = await post("/link/request", { email: STRANGER });

    expect(known.status).toBe(200);
    expect(await known.json()).toEqual(await unknown.json());
    expect(mailsTo(MOM)).toHaveLength(1);
    const token = lastLink(MOM)!;
    sessionKeys.add(hashKey(CacheKey.GUARDIAN_LINK, token));
    expect(token).toHaveLength(LIMITS.GUARDIAN_LINK_TOKEN_LENGTH);
    expect(await redis.ttl(hashKey(CacheKey.GUARDIAN_LINK, token))).toBeLessThanOrEqual(LIMITS.GUARDIAN_SIGN_IN_LINK_TTL_SECONDS);
    expect(mailsTo(STRANGER)).toHaveLength(0);
  });

  it("sends no second link within a minute, and keeps only a hash of it", async () => {
    await post("/link/request", { email: MOM });
    await post("/link/request", { email: MOM });

    expect(mailsTo(MOM)).toHaveLength(1);
    const token = lastLink(MOM)!;
    sessionKeys.add(hashKey(CacheKey.GUARDIAN_LINK, token));
    expect(await redis.get(cacheKey(CacheKey.GUARDIAN_LINK, token))).toBeNull();
    expect(await redis.get(hashKey(CacheKey.GUARDIAN_LINK, token))).toBe(MOM);
  });

  it("does not mail a guardian Central no longer lists", async () => {
    FakeCentral.guardians([]);
    await GuardianSyncService.syncGuardians({ dryRun: false });

    await post("/link/request", { email: MOM });

    expect(mailsTo(MOM)).toHaveLength(0);
  });

  it("signs in with the mailed link, in a cookie JavaScript cannot read, and lists the children", async () => {
    const { res, cookie } = await signIn(MOM.toUpperCase());

    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    expect(res.headers.get("set-cookie")).toMatch(/SameSite=Lax/i);
    const principal = (await json<GuardianPrincipal>(await me(cookie))).data!;
    expect(principal.email).toBe(MOM);
    expect(principal.children.map((child) => [child.student_name, child.relationship])).toEqual([["Student ana", "MOTHER"], ["Student budi", "MOTHER"]]);
    expect((await json<GuardianPrincipal>(await me((await signIn(DAD)).cookie))).data!.children).toHaveLength(1);
  });

  it("rejects bad input", async () => {
    expect((await post("/link/request", { email: "not-an-email" })).status).toBe(400);
    expect((await post("/link/request", { email: MOM, extra: 1 })).status).toBe(400);
  });

  it("needs a session, and ends it on sign out", async () => {
    expect((await me()).status).toBe(401);
    expect((await me(`${GUARDIAN_SESSION_COOKIE}=made-up`)).status).toBe(401);
    const { cookie } = await signIn();
    expect((await me(cookie)).status).toBe(200);

    expect((await post("/logout", {}, cookie)).status).toBe(200);

    expect((await me(cookie)).status).toBe(401);
  });

  it("ends the session when Central removes the guardian, and a guardian session does not open staff pages", async () => {
    const { cookie } = await signIn(DAD);
    expect((await web.request("/api/auth/me", { headers: { cookie } })).status).toBe(401);
    expect((await web.request("/api/iep/students", { headers: { cookie } })).status).toBe(401);

    await prismaClient.guardian.updateMany({ where: { email: DAD }, data: { is_active: false } });

    expect((await me(cookie)).status).toBe(401);
  });

  describe("with a link from a mail", () => {
    it("signs in the address the link was made for, keeps only a hash of it, and may be opened again", async () => {
      const { url, token } = await linkFor(MOM);

      expect(url.pathname).toBe("/guardian/sign-in");
      expect(await redis.get(hashKey(CacheKey.GUARDIAN_LINK, token))).toBe(MOM);
      expect(await redis.get(cacheKey(CacheKey.GUARDIAN_LINK, token))).toBeNull();
      expect(await redis.ttl(hashKey(CacheKey.GUARDIAN_LINK, token))).toBeLessThanOrEqual(LIMITS.GUARDIAN_LINK_TTL_SECONDS);
      const first = await useLink(token);
      expect(first.res.status).toBe(200);
      expect(first.res.headers.get("set-cookie")).toContain("HttpOnly");
      expect((await json<GuardianPrincipal>(first.res)).data!.email).toBe(MOM);
      expect((await me(first.cookie)).status).toBe(200);
      expect((await useLink(token)).res.status).toBe(200);
    });

    it("refuses a link that has run out, was never made, or is for a guardian Central no longer lists", async () => {
      const short = await linkFor(MOM, 1);
      await redis.del(hashKey(CacheKey.GUARDIAN_LINK, short.token));
      const never = "a".repeat(LIMITS.GUARDIAN_LINK_TOKEN_LENGTH);
      const { token } = await linkFor(DAD);
      await prismaClient.guardian.updateMany({ where: { email: DAD }, data: { is_active: false } });

      for (const tried of [short.token, never, token]) {
        const { res } = await useLink(tried);
        expect(res.status).toBe(401);
        expect((await json(res)).errors).toBe(GuardianAuthMessage.LINK_INVALID);
      }
    });

    it("refuses a link while the portal is closed, and keeps it for when it opens", async () => {
      const { token } = await linkFor(MOM);
      await closePortalFixture();
      try {
        expect((await useLink(token)).res.status).toBe(403);
      } finally {
        await openPortalToday();
      }
      expect((await useLink(token)).res.status).toBe(200);
    });

    it("rejects a token of the wrong shape or with more fields", async () => {
      expect((await post("/link", { token: "short" })).status).toBe(400);
      expect((await post("/link", { token: "!".repeat(LIMITS.GUARDIAN_LINK_TOKEN_LENGTH) })).status).toBe(400);
      expect((await post("/link", { token: "a".repeat(LIMITS.GUARDIAN_LINK_TOKEN_LENGTH), email: MOM })).status).toBe(400);
    });
  });
});
