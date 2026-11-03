import { describe, expect, it } from "bun:test";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { ResponseError } from "../error/response-error";
import { Prisma } from "../generated/prisma/client";
import { errorMiddleware } from "../middleware/error-middleware";
import { Validation } from "../validation/validation";

function appThrowing(error: () => never) {
  const app = new Hono();
  app.get("/", () => error());
  app.onError(errorMiddleware);
  return app;
}

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError("prisma error", {
    code,
    clientVersion: "test",
  });
}

async function call(error: () => never) {
  const res = await appThrowing(error).request("/");
  return { status: res.status, body: (await res.json()) as { errors: string } };
}

describe("errorMiddleware", () => {
  it("maps ZodError to 400 with joined messages", async () => {
    const schema = z
      .object({
        name: z.string().min(1, "Name is required"),
        age: z.number().max(10, "Age is too high"),
      })
      .strict();

    const res = await call(() => {
      Validation.validate(schema, { name: "", age: 11 });
      throw new Error("unreachable");
    });

    expect(res.status).toBe(400);
    expect(res.body.errors).toBe("Name is required, Age is too high");
  });

  it("keeps ResponseError status and message", async () => {
    const res = await call(() => {
      throw new ResponseError(403, "Forbidden");
    });
    expect(res).toEqual({ status: 403, body: { errors: "Forbidden" } });
  });

  it("keeps HTTPException status", async () => {
    const res = await call(() => {
      throw new HTTPException(401, { message: "Unauthorized" });
    });
    expect(res).toEqual({ status: 401, body: { errors: "Unauthorized" } });
  });

  it.each([
    ["P2002", 409, "Data already exists"],
    ["P2003", 400, "Related data does not exist"],
    ["P2025", 404, "Data not found"],
    ["P2000", 500, "Internal Server Error"],
  ])("maps Prisma %s to %d", async (code, status, message) => {
    const res = await call(() => {
      throw prismaError(code);
    });
    expect(res).toEqual({ status, body: { errors: message } });
  });

  it("hides unknown errors behind 500", async () => {
    const res = await call(() => {
      throw new Error("secret detail");
    });
    expect(res).toEqual({ status: 500, body: { errors: "Internal Server Error" } });
  });
});
