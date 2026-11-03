import { redis } from "./redis";

export class Cache {
  static async get<T>(key: string): Promise<T | null> {
    const value = await redis.get(key);
    return value === null ? null : (JSON.parse(value) as T);
  }

  static async set(key: string, value: unknown, ttlSeconds: number) {
    await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
  }

  static async del(key: string) {
    await redis.del(key);
  }

  // SCAN instead of KEYS so a large keyspace never blocks Redis.
  static async delByPrefix(prefix: string) {
    let cursor = "0";
    do {
      const [next, keys] = await redis.scan(cursor, "MATCH", `${prefix}*`, "COUNT", 100);
      if (keys.length > 0) await redis.del(...keys);
      cursor = next;
    } while (cursor !== "0");
  }
}
