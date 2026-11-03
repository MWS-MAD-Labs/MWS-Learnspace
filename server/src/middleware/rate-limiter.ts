import type { Context, Next } from "hono";
import { getConnInfo } from "hono/bun";
import { routePath } from "hono/route";
import { RateLimiterRedis, RateLimiterRes } from "rate-limiter-flexible";
import { isTestEnvironment } from "../constants/environment";
import { redis } from "../lib/redis";

export enum RateLimitBucket {
  AUTH = "ratelimit_auth",
  READ = "ratelimit_read",
  WRITE = "ratelimit_write",
}

type LimiterOptions = {
  points: number;
  durationSeconds: number;
  keyPrefix: string;
  // Rate limit is skipped in tests unless a test opts in.
  enforceInTest?: boolean;
};

function getClientIp(c: Context): string {
  return (
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
    getConnInfo(c).remote.address ||
    "unknown_ip"
  );
}

function setLimitHeaders(c: Context, points: number, remaining: number, msBeforeNext: number) {
  c.header("X-RateLimit-Limit", points.toString());
  c.header("X-RateLimit-Remaining", remaining.toString());
  c.header("X-RateLimit-Reset", (Date.now() + msBeforeNext).toString());
}

export function createLimiterMiddleware(options: LimiterOptions) {
  const limiter = new RateLimiterRedis({
    storeClient: redis,
    points: options.points,
    duration: options.durationSeconds,
    keyPrefix: options.keyPrefix,
  });

  return async (c: Context, next: Next) => {
    if (isTestEnvironment() && !options.enforceInTest) {
      await next();
      return;
    }

    const key = `${c.req.method}_${routePath(c)}_${getClientIp(c)}`;

    try {
      const result = await limiter.consume(key);
      setLimitHeaders(c, options.points, result.remainingPoints, result.msBeforeNext);
    } catch (rejection) {
      // Redis failures must not look like a rate-limit rejection.
      if (!(rejection instanceof RateLimiterRes)) throw rejection;

      const retryAfterSeconds = Math.ceil(rejection.msBeforeNext / 1000);
      setLimitHeaders(c, options.points, rejection.remainingPoints, rejection.msBeforeNext);
      c.header("Retry-After", retryAfterSeconds.toString());
      return c.json({ errors: `Too many requests. Try again in ${retryAfterSeconds}s.` }, 429);
    }

    await next();
  };
}

export const authLimiterMiddleware = createLimiterMiddleware({
  points: 5,
  durationSeconds: 15 * 60,
  keyPrefix: RateLimitBucket.AUTH,
});

export const readLimiterMiddleware = createLimiterMiddleware({
  points: 300,
  durationSeconds: 3 * 60,
  keyPrefix: RateLimitBucket.READ,
});

export const writeLimiterMiddleware = createLimiterMiddleware({
  points: 40,
  durationSeconds: 60,
  keyPrefix: RateLimitBucket.WRITE,
});
