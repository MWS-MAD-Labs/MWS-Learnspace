import { randomUUID } from "node:crypto";
import { CacheKey, cacheKey } from "../constants/cache";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";

// Unique per test run. Every record or key a test creates carries it,
// so existing local data never affects assertions or cleanup.
export const TEST_RUN_ID = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const testLabel = (label: string) => `${TEST_RUN_ID}-${label}`;

export async function clearRedisKeys(prefix: string) {
  const keys = await redis.keys(`${prefix}*`);
  if (keys.length > 0) await redis.del(...keys);
}

// A Hub person owned by one test. Tracked so cleanup only touches its rows.
export type TestPerson = { sub: string; email: string };

export function createPersonTracker() {
  const people: TestPerson[] = [];

  return {
    create(label: string): TestPerson {
      const person = { sub: randomUUID(), email: `${testLabel(label)}@millennia21.id` };
      people.push(person);
      return person;
    },
    async cleanup() {
      const subs = people.map((person) => person.sub);
      await prismaClient.user.deleteMany({ where: { central_person_id: { in: subs } } });
      await Promise.all(subs.map((sub) => redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, sub))));
    },
  };
}
