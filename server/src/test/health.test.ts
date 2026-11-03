import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";
import { web } from "../application/web";
import { DependencyStatus, type HealthResponse } from "../model/health-model";
import { HealthService } from "../service/health-service";

async function getHealth() {
  const res = await web.request("/api/health");
  const body = (await res.json()) as { data: HealthResponse };
  return { res, data: body.data };
}

describe("GET /api/health", () => {
  afterEach(() => {
    mock.restore();
  });

  it("returns UP when database and redis are reachable", async () => {
    const { res, data } = await getHealth();

    expect(res.status).toBe(200);
    expect(data).toEqual({
      status: DependencyStatus.UP,
      database: DependencyStatus.UP,
      redis: DependencyStatus.UP,
    });
  });

  it("returns 503 when redis is down", async () => {
    spyOn(HealthService, "pingRedis").mockRejectedValueOnce(new Error("connection refused"));

    const { res, data } = await getHealth();

    expect(res.status).toBe(503);
    expect(data).toEqual({
      status: DependencyStatus.DOWN,
      database: DependencyStatus.UP,
      redis: DependencyStatus.DOWN,
    });
  });

  it("returns 503 when database is down", async () => {
    spyOn(HealthService, "pingDatabase").mockRejectedValueOnce(new Error("connection refused"));

    const { res, data } = await getHealth();

    expect(res.status).toBe(503);
    expect(data).toEqual({
      status: DependencyStatus.DOWN,
      database: DependencyStatus.DOWN,
      redis: DependencyStatus.UP,
    });
  });

  it("returns 503 when both are down", async () => {
    spyOn(HealthService, "pingDatabase").mockRejectedValueOnce(new Error("down"));
    spyOn(HealthService, "pingRedis").mockRejectedValueOnce(new Error("down"));

    const { res, data } = await getHealth();

    expect(res.status).toBe(503);
    expect(data.database).toBe(DependencyStatus.DOWN);
    expect(data.redis).toBe(DependencyStatus.DOWN);
  });

  it("sets Cache-Control no-store", async () => {
    const { res } = await getHealth();
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});

describe("unknown route", () => {
  it("returns 404 with errors body", async () => {
    const res = await web.request("/api/does-not-exist");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ errors: "Route not found" });
  });
});
