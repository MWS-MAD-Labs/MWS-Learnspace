import { Hono } from "hono";
import { cors } from "hono/cors";
import { csrf } from "hono/csrf";
import { logger as requestLogger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import { isTestEnvironment } from "../constants/environment";
import { env } from "../lib/env";
import { errorMiddleware } from "../middleware/error-middleware";
import { apiRouter } from "../routes/api-router";

export const web = new Hono();

// The app's own origin is always allowed, so a missing CORS_ORIGINS never blocks its own uploads.
export function trustedOrigins(corsOrigins: string | undefined, appBaseUrl: string): string[] {
  const listed = (corsOrigins || "http://localhost:5181").split(",").map((origin) => origin.trim()).filter(Boolean);
  return [...new Set([...listed, new URL(appBaseUrl).origin])];
}

const allowedOrigins = trustedOrigins(process.env.CORS_ORIGINS, env.APP_BASE_URL);

web.use("*", secureHeaders());
if (!isTestEnvironment()) web.use("*", requestLogger());

// API data is per request, never let the browser cache it.
web.use("/api/*", async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});

web.use(
  "*",
  cors({
    origin: (origin) => (allowedOrigins.includes(origin) ? origin : null),
    credentials: true,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "Accept"],
  }),
);
web.use("*", csrf({ origin: allowedOrigins }));

web.route("/api", apiRouter);

web.notFound((c) => c.json({ errors: "Route not found" }, 404));
web.onError(errorMiddleware);
