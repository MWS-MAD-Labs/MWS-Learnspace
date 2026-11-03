import "dotenv/config";
import Redis from "ioredis";

export const redis = new Redis({
  host: process.env.REDIS_HOST || "localhost",
  port: Number(process.env.REDIS_PORT) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  db: Number(process.env.REDIS_DB) || 0,
  // Fail fast instead of hanging requests when Redis is down.
  connectTimeout: 3000,
  maxRetriesPerRequest: 1,
});
