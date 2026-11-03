import { afterAll, describe, expect, it, spyOn } from "bun:test";
import { Hono } from "hono";
import { redis } from "../lib/redis";
import { createLimiterMiddleware } from "../middleware/rate-limiter";
import { errorMiddleware } from "../middleware/error-middleware";
import { clearRedisKeys, testLabel } from "./test-utils";

const POINTS = 2;

function limitedApp(keyPrefix: string, enforceInTest: boolean) {
  const app = new Hono();
  app.use("*", createLimiterMiddleware({ points: POINTS, durationSeconds: 60, keyPrefix, enforceInTest }));
  app.get("/", (c) => c.json({ data: "ok" }));
  app.onError(errorMiddleware);
  return app;
}

const request = (app: Hono, ip = "10.0.0.1") =>
  app.request("/", { headers: { "x-forwarded-for": ip } });

describe("createLimiterMiddleware", () => {
  const prefix = testLabel("ratelimit");

  afterAll(async () => {
    await clearRedisKeys(prefix);
  });

  it("is skipped in test unless enforced", async () => {
    const app = limitedApp(`${prefix}-skip`, false);
    for (let i = 0; i < POINTS + 2; i++) {
      expect((await request(app)).status).toBe(200);
    }
  });

  it("sets limit headers on allowed requests", async () => {
    const app = limitedApp(`${prefix}-headers`, true);
    const res = await request(app);

    expect(res.status).toBe(200);
    expect(res.headers.get("X-RateLimit-Limit")).toBe(String(POINTS));
    expect(res.headers.get("X-RateLimit-Remaining")).toBe(String(POINTS - 1));
  });

  it("returns 429 with Retry-After once points run out", async () => {
    const app = limitedApp(`${prefix}-block`, true);
    for (let i = 0; i < POINTS; i++) await request(app);

    const res = await request(app);
    const body = (await res.json()) as { errors: string };

    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(body.errors).toMatch(/^Too many requests\. Try again in \d+s\.$/);
  });

  it("counts each client ip separately", async () => {
    const app = limitedApp(`${prefix}-per-ip`, true);
    for (let i = 0; i < POINTS; i++) await request(app, "10.0.0.2");

    expect((await request(app, "10.0.0.2")).status).toBe(429);
    expect((await request(app, "10.0.0.3")).status).toBe(200);
  });

  it("returns 500 instead of 429 when redis fails", async () => {
    const app = limitedApp(`${prefix}-redis-down`, true);
    // rate-limiter-flexible registers this Lua command on the shared client.
    const client = redis as unknown as { rlflxIncr: () => Promise<unknown> };
    const spy = spyOn(client, "rlflxIncr").mockRejectedValue(new Error("redis down"));

    try {
      expect((await request(app)).status).toBe(500);
    } finally {
      spy.mockRestore();
    }
  });
});
