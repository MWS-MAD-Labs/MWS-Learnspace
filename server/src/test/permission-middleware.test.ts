import { describe, expect, it } from "bun:test";
import { Hono } from "hono";
import type { HubSessionClaims } from "mws-central-auth/server";
import { AuthErrorMessage } from "../constants/auth";
import { UserStatus } from "../generated/prisma/client";
import { errorMiddleware } from "../middleware/error-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

function appWith(permissions: string[]) {
  const app = new Hono<{ Variables: AuthVariables }>();
  app.use("*", async (c, next) => {
    c.set("principal", {
      user: { id: "u1", full_name: "Teacher", email: "a@millennia21.id", role: "TEACHER", permissions, status: UserStatus.ACTIVE, unit_central_id: null },
      claims: {} as HubSessionClaims,
    });
    await next();
  });
  app.get("/", requirePermission(Permission.USE), (c) => c.json({ data: "ok" }));
  app.onError(errorMiddleware);
  return app;
}

describe("requirePermission", () => {
  it("lets a user with the permission through", async () => {
    expect((await appWith([Permission.USE]).request("/")).status).toBe(200);
  });

  it.each([[[]], [["learnspace.other"]]])("returns 403 for permissions %j", async (permissions) => {
    const res = await appWith(permissions).request("/");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ errors: AuthErrorMessage.ACCESS_DENIED });
  });
});
