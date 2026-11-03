import { randomUUID } from "node:crypto";
import { redis } from "./redis";

// Deletes the key only if this caller still owns it.
const RELEASE_SCRIPT = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;

export type LockResult<T> = { acquired: true; value: T } | { acquired: false };

// Runs fn only when no other process holds the lock, across every server instance.
export async function withLock<T>(key: string, ttlSeconds: number, fn: () => Promise<T>): Promise<LockResult<T>> {
  const token = randomUUID();
  const acquired = await redis.set(key, token, "EX", ttlSeconds, "NX");
  if (acquired !== "OK") return { acquired: false };

  try {
    return { acquired: true, value: await fn() };
  } finally {
    await redis.eval(RELEASE_SCRIPT, 1, key, token);
  }
}
