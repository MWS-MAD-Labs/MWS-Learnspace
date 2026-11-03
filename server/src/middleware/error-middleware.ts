import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";
import { ResponseError } from "../error/response-error";
import { Prisma } from "../generated/prisma/client";
import { logger } from "../lib/logger";

enum PrismaErrorCode {
  UNIQUE_CONSTRAINT = "P2002",
  FOREIGN_KEY_CONSTRAINT = "P2003",
  RECORD_NOT_FOUND = "P2025",
}

const INTERNAL_ERROR = "Internal Server Error";

function handlePrismaError(err: Prisma.PrismaClientKnownRequestError, c: Context) {
  switch (err.code) {
    case PrismaErrorCode.UNIQUE_CONSTRAINT:
      return c.json({ errors: "Data already exists" }, 409);
    case PrismaErrorCode.FOREIGN_KEY_CONSTRAINT:
      return c.json({ errors: "Related data does not exist" }, 400);
    case PrismaErrorCode.RECORD_NOT_FOUND:
      return c.json({ errors: "Data not found" }, 404);
    default:
      logger.error("Unhandled Prisma error", {
        code: err.code,
        meta: err.meta,
        method: c.req.method,
        path: c.req.path,
      });
      return c.json({ errors: INTERNAL_ERROR }, 500);
  }
}

export const errorMiddleware = async (err: Error, c: Context) => {
  if (err instanceof ZodError) {
    return c.json({ errors: err.issues.map((issue) => issue.message).join(", ") }, 400);
  }
  if (err instanceof ResponseError) {
    return c.json({ errors: err.message }, err.status);
  }
  if (err instanceof HTTPException) {
    return c.json({ errors: err.message || "Request failed" }, err.status);
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    return handlePrismaError(err, c);
  }

  logger.error("Unhandled error", {
    message: err.message,
    stack: err.stack,
    method: c.req.method,
    path: c.req.path,
  });
  return c.json({ errors: INTERNAL_ERROR }, 500);
};
