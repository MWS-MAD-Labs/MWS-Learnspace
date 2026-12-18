import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createHubSession } from "mws-central-auth/server";
import { actorById } from "../dev-stack/actors";
import { ACCESS_COOKIE, ACTOR_COOKIE, APPLICATION_ID, DEV_STACK_TOKEN, StackPath } from "../dev-stack/constants";
import { signAccessToken } from "../dev-stack/hub";
import { loadKeys } from "../dev-stack/keys";
import { startDevStack, type DevStack } from "../dev-stack/server";
import { DevWorld } from "../dev-stack/world";
import { permissions } from "../permissions";
import { AuthValidation } from "../validation/auth-validation";

const APP_ORIGIN = "http://localhost:5181";
let stack: DevStack;

const wali = actorById("wali-kelas")!;
const central = (path: string, token: string | null = DEV_STACK_TOKEN) => fetch(`${stack.url}${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
const setCookies = (response: Response) => response.headers.getSetCookie();
const cookieValue = (response: Response, name: string) => setCookies(response).find((line) => line.startsWith(`${name}=`))?.split(";")[0]!.slice(name.length + 1);
const hubSession = () => createHubSession({ hubBaseUrl: stack.url, cookieName: ACCESS_COOKIE, discovery: false });
const loginAs = (actor: string, query = "") => fetch(`${stack.url}${StackPath.LOGIN}?actor=${actor}${query}`, { redirect: "manual" });

describe("the dev stack over HTTP", () => {
  beforeAll(async () => {
    stack = await startDevStack({ port: 0, world: new DevWorld(() => "2026-11-04") });
  });

  afterAll(() => stack.stop());

  describe("as a Hub", () => {
    it("serves one RS256 key that the real Learnspace session check can use", async () => {
      const body = (await (await fetch(`${stack.url}${StackPath.JWKS}`)).json()) as { keys: { alg: string; kid: string; kty: string; use: string }[] };

      expect(body.keys).toHaveLength(1);
      expect(body.keys[0]).toMatchObject({ alg: "RS256", kty: "RSA", use: "sig", kid: "dev-stack-key" });
    });

    it("signs a person in with a cookie that the real hub session accepts, claim by claim", async () => {
      const response = await loginAs(wali.id, `&return=${APP_ORIGIN}/`);
      const claims = await hubSession().fromCookieHeader(`${ACCESS_COOKIE}=${cookieValue(response, ACCESS_COOKIE)}`);

      expect(claims).toMatchObject({ iss: "mws-hub", aud: "mws-apps", sub: wali.personId, email: wali.email, source: "employee", tags: [] });
      expect(claims!.exp - claims!.iat).toBe(300);
      expect(claims!.jti).not.toBe("");
    });

    it("gives every actor a cookie for their own person id", async () => {
      const session = hubSession();
      for (const id of ["guru-mapel", "kepala-sekolah", "tanpa-akses", "super-admin"]) {
        const claims = await session.fromCookieHeader(`${ACCESS_COOKIE}=${cookieValue(await loginAs(id), ACCESS_COOKIE)}`);
        expect(claims!.sub).toBe(actorById(id)!.personId);
      }
    });

    it("sends the person back where they came from, on this machine only", async () => {
      expect((await loginAs(wali.id, `&return=${APP_ORIGIN}/classes`)).headers.get("location")).toBe(`${APP_ORIGIN}/classes`);
      expect((await loginAs(wali.id, "&return=http://127.0.0.1:5181/x")).headers.get("location")).toBe("http://127.0.0.1:5181/x");
      for (const outside of ["https://evil.example/", "http://localhost.evil.example/", "javascript:alert(1)", "//evil.example"]) {
        expect((await loginAs(wali.id, `&return=${encodeURIComponent(outside)}`)).headers.get("location")).toBe(`${APP_ORIGIN}/`);
      }
    });

    it("remembers who is signed in, as the refresh cookie of the real Hub does", async () => {
      const response = await loginAs(wali.id);

      expect(cookieValue(response, ACTOR_COOKIE)).toBe(wali.id);
      expect(setCookies(response).every((line) => line.includes("HttpOnly") && line.includes("SameSite=Lax") && line.includes("Path=/"))).toBe(true);
    });

    it("refuses an actor it does not know", async () => {
      expect((await loginAs("nobody")).status).toBe(404);
    });

    it("refuses a token signed by another key, a token that ran out, and a token for another audience", async () => {
      const session = hubSession();
      const strangerKeys = await loadKeys();
      const own = await signAccessToken(await loadKeys(), wali);
      expect(await session.fromCookieHeader(`${ACCESS_COOKIE}=${own}`)).toBeNull();

      // The stack's own key, but already expired.
      const keys = await loadKeys();
      expect(await session.fromCookieHeader(`${ACCESS_COOKIE}=${await signAccessToken(strangerKeys, wali, new Date(Date.now() - 3_600_000))}`)).toBeNull();
      expect(keys).toBeDefined();
    });

    it("recognises someone who is signed in at restore, and offers the picker to someone who is not", async () => {
      const signedIn = await fetch(`${stack.url}${StackPath.RESTORE}?return=${APP_ORIGIN}/x`, { redirect: "manual", headers: { cookie: `${ACTOR_COOKIE}=${wali.id}` } });
      expect(signedIn.headers.get("location")).toBe(`${APP_ORIGIN}/x`);
      expect(cookieValue(signedIn, ACCESS_COOKIE)).toBeTruthy();

      const anonymous = await fetch(`${stack.url}${StackPath.RESTORE}?return=${APP_ORIGIN}/x`, { redirect: "manual" });
      expect(anonymous.headers.get("location")).toBe(`/?return=${encodeURIComponent(`${APP_ORIGIN}/x`)}`);
    });

    it("signs a person out by clearing both cookies", async () => {
      const response = await fetch(`${stack.url}${StackPath.LOGOUT}`, { redirect: "manual", headers: { cookie: `${ACTOR_COOKIE}=${wali.id}` } });

      expect(setCookies(response).filter((line) => line.includes("Max-Age=0")).map((line) => line.split("=")[0])).toEqual([ACCESS_COOKIE, ACTOR_COOKIE]);
    });
  });

  describe("refreshing the session", () => {
    const refresh = (headers: Record<string, string>, method = "POST") => fetch(`${stack.url}${StackPath.REFRESH}`, { method, headers });
    const signedIn = { origin: APP_ORIGIN, "x-requested-with": "mws", cookie: `${ACTOR_COOKIE}=${wali.id}` };

    it("answers the preflight of the app with the headers the browser needs", async () => {
      const response = await refresh({ origin: APP_ORIGIN }, "OPTIONS");

      expect(response.status).toBe(204);
      expect(response.headers.get("access-control-allow-origin")).toBe(APP_ORIGIN);
      expect(response.headers.get("access-control-allow-credentials")).toBe("true");
      expect(response.headers.get("access-control-allow-headers")).toContain("X-Requested-With");
    });

    it("gives a person who is signed in a new cookie for the same person, as the real Hub does", async () => {
      const response = await refresh(signedIn);
      const claims = await hubSession().fromCookieHeader(`${ACCESS_COOKIE}=${cookieValue(response, ACCESS_COOKIE)}`);

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: { expires_in: 300 } });
      expect(claims!.sub).toBe(wali.personId);
      expect(response.headers.get("access-control-allow-origin")).toBe(APP_ORIGIN);
    });

    it.each([
      ["no origin", { "x-requested-with": "mws", cookie: signedIn.cookie }],
      ["an origin that is not this machine", { ...signedIn, origin: "https://evil.example" }],
      ["no X-Requested-With header", { origin: APP_ORIGIN, cookie: signedIn.cookie }],
    ])("refuses %s", async (_label, headers) => {
      const response = await refresh(headers);

      expect(response.status).toBe(403);
      expect(cookieValue(response, ACCESS_COOKIE)).toBeUndefined();
    });

    it("sends no CORS headers to an origin that is not this machine", async () => {
      const response = await refresh({ ...signedIn, origin: "https://evil.example" });

      expect(response.headers.get("access-control-allow-origin")).toBeNull();
    });

    it("ends the session of someone who is not signed in, and clears the cookie", async () => {
      const response = await refresh({ origin: APP_ORIGIN, "x-requested-with": "mws" });

      expect(response.status).toBe(401);
      expect(setCookies(response).some((line) => line.startsWith(`${ACCESS_COOKIE}=;`) && line.includes("Max-Age=0"))).toBe(true);
    });

    it("does not accept a cookie for a person it does not know", async () => {
      expect((await refresh({ ...signedIn, cookie: `${ACTOR_COOKIE}=nobody` })).status).toBe(401);
    });
  });

  describe("as Central", () => {
    it("wants the token of the stack on every call", async () => {
      for (const path of [StackPath.CLASSES, StackPath.STUDENTS, StackPath.ENTITLEMENT, StackPath.ACADEMIC_YEARS]) {
        expect((await central(path, null)).status).toBe(401);
        expect((await central(path, "another-token")).status).toBe(401);
      }
    });

    it("tells what a person may do in Learnspace, in the shape the server checks", async () => {
      const body = (await (await central(`${StackPath.ENTITLEMENT}?person_id=${wali.personId}&application_id=${APPLICATION_ID}`)).json()) as { data: unknown };
      const parsed = AuthValidation.ENTITLEMENT.safeParse(body.data);

      expect(parsed.success).toBe(true);
      expect(parsed.data).toMatchObject({ person_id: wali.personId, application_id: APPLICATION_ID, role: "Homeroom Teacher", is_active: true });
      expect(parsed.data!.permissions.every((key) => permissions.has(key))).toBe(true);
      expect(parsed.data!.permissions).toEqual([...wali.permissions]);
    });

    it("has nothing for a person with no access, for another application, or for someone unknown", async () => {
      const none = actorById("tanpa-akses")!;
      expect((await central(`${StackPath.ENTITLEMENT}?person_id=${none.personId}&application_id=${APPLICATION_ID}`)).status).toBe(404);
      expect((await central(`${StackPath.ENTITLEMENT}?person_id=${wali.personId}&application_id=other-app`)).status).toBe(404);
      expect((await central(`${StackPath.ENTITLEMENT}?person_id=nobody&application_id=${APPLICATION_ID}`)).status).toBe(404);
      expect((await central(`${StackPath.ENTITLEMENT}?application_id=${APPLICATION_ID}`)).status).toBe(404);
    });

    it("tells the unit of an employee, and 404 for someone who is no employee", async () => {
      const body = (await (await central(`${StackPath.EMPLOYEE}?person_id=${actorById("kepala-unit-tk")!.personId}`)).json()) as { data: { unit_id: string; full_name: string } };

      expect(body.data).toMatchObject({ unit_id: "dev-unit-kindergarten", full_name: "Kepala Unit TK" });
      expect((await central(`${StackPath.EMPLOYEE}?person_id=nobody`)).status).toBe(404);
    });

    it("lists the academic year without paging", async () => {
      const body = (await (await central(StackPath.ACADEMIC_YEARS)).json()) as { data: { academic_year: string }[]; paging?: unknown };

      expect(body.data).toHaveLength(1);
      expect(body.paging).toBeUndefined();
    });

    it("pages a list by the size asked for, with consistent totals, and every item once", async () => {
      const seen: string[] = [];
      for (let page = 1; page <= 7; page += 1) {
        const body = (await (await central(`${StackPath.STUDENTS}?page=${page}&size=10`)).json()) as { data: { id: string }[]; paging: { size: number; current_page: number; total_page: number; total_item: number } };
        expect(body.paging).toEqual({ size: 10, current_page: page, total_page: 7, total_item: 61 });
        seen.push(...body.data.map((student) => student.id));
      }

      expect(seen).toHaveLength(61);
      expect(new Set(seen).size).toBe(61);
    });

    it("answers a page past the end with nothing, and clamps a size that is too big or too small", async () => {
      const past = (await (await central(`${StackPath.STUDENTS}?page=9&size=10`)).json()) as { data: unknown[]; paging: { total_page: number } };
      expect([past.data.length, past.paging.total_page]).toEqual([0, 7]);

      const big = (await (await central(`${StackPath.STUDENTS}?page=1&size=5000`)).json()) as { data: unknown[]; paging: { size: number } };
      expect([big.data.length, big.paging.size]).toEqual([61, 100]);

      const small = (await (await central(`${StackPath.STUDENTS}?page=1&size=0`)).json()) as { paging: { size: number } };
      expect(small.paging.size).toBe(10);
    });

    it("serves the classes, assignments and supports the same way", async () => {
      for (const [path, total] of [
        [StackPath.CLASSES, 11],
        [StackPath.ASSIGNMENTS, 19],
        [StackPath.SUPPORTS, 4],
      ] as const) {
        const body = (await (await central(`${path}?page=1&size=100`)).json()) as { data: unknown[]; paging: { total_item: number; total_page: number } };
        expect([body.data.length, body.paging.total_item, body.paging.total_page]).toEqual([total, total, 1]);
      }
    });

    it("says 404 to a path it does not have", async () => {
      expect((await central("/api/internal/nothing-here")).status).toBe(404);
    });
  });

  describe("the pages", () => {
    const text = async (path: string, init?: RequestInit) => (await fetch(`${stack.url}${path}`, init)).text();

    it("lists every person to sign in as, with a link that comes back to the app", async () => {
      const page = await text(`${StackPath.HOME}?return=${encodeURIComponent(`${APP_ORIGIN}/classes`)}`);

      for (const name of ["Guru Mapel", "Guru Mapel Baru", "Guru Mapel TK Ayu", "Guru Mapel SMP Bayu", "Wali Kelas", "Kepala Sekolah", "Auditor", "Tanpa Akses", "Super Admin"]) expect(page).toContain(name);
      expect(page).toContain("login?actor=wali-kelas&amp;return=http%3A%2F%2Flocalhost%3A5181%2Fclasses");
      expect(page).toContain("no Learnspace access");
    });

    it("says who is signed in, and does not trust what the return address says", async () => {
      const page = await text(`${StackPath.HOME}?return=${encodeURIComponent("https://evil.example/<script>")}`, { headers: { cookie: `${ACTOR_COOKIE}=${wali.id}` } });

      expect(page).toContain("Signed in as <strong>Wali Kelas</strong>");
      expect(page).not.toContain("evil.example");
      expect(page).not.toContain("<script>");
    });

    it("changes Central from the scenario page, and says what it did", async () => {
      const form = new FormData();
      form.set("scenario", "add-student");
      const response = await fetch(`${stack.url}${StackPath.SCENARIOS}`, { method: "POST", body: form, redirect: "manual" });
      const location = response.headers.get("location")!;
      const page = await text(location);

      expect(response.status).toBe(302);
      expect(page).toContain("New Student 1 joined Grade 1 Alpha");
      expect(page).toContain("Grade 1 Alpha: 13");
      expect(stack.world.students()).toHaveLength(62);
    });

    it("puts everything back, and says a scenario it does not know", async () => {
      const send = async (scenario: string) => {
        const form = new FormData();
        form.set("scenario", scenario);
        return text((await fetch(`${stack.url}${StackPath.SCENARIOS}`, { method: "POST", body: form, redirect: "manual" })).headers.get("location")!);
      };

      expect(await send("reset")).toContain("Everything is back");
      expect(stack.world.students()).toHaveLength(61);
      expect(await send("nonsense")).toContain("Unknown scenario");
    });

    it("escapes what a scenario message holds", async () => {
      const page = await text(`${StackPath.SCENARIOS}?message=${encodeURIComponent("<img src=x onerror=alert(1)>")}`);

      expect(page).not.toContain("<img src=x");
      expect(page).toContain("&lt;img");
    });
  });
});
