import { randomUUID } from "node:crypto";
import { CacheKey, cacheKey } from "../constants/cache";
import sharp from "sharp";
import { mediaStorage } from "../lib/media-storage";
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

// A week can only be submitted with a photo: this puts one on the evidence of the week the way an upload would, without a file kept.
// The last week of a month also needs its observation and recommendations, so they are put there too unless `month` is false.
// The author of rows a test seeds directly. Always this one user: the first user of the database may be a fixture that is deleted later.
const SEED_AUTHOR = "test-seed-author";
export async function seedAuthorId(): Promise<string> {
  const data = { central_person_id: SEED_AUTHOR, email: `${SEED_AUTHOR}@test.local`, role: "t", permissions: [], entitlement_version: 1, last_login_at: new Date() };
  return (await prismaClient.user.upsert({ where: { central_person_id: SEED_AUTHOR }, create: data, update: {}, select: { id: true } })).id;
}

export async function seedPhoto(planId: string, week: string, month = true): Promise<void> {
  if (month) await prismaClient.iepWeeklyEvidence.updateMany({ where: { plan_id: planId, week_starting: new Date(`${week}T00:00:00.000Z`), month_observation: null }, data: { month_observation: "A month of steady work", month_recommendations: ["Keep reading together"] } });
  const evidence = await prismaClient.iepWeeklyEvidence.findUnique({ where: { plan_id_week_starting: { plan_id: planId, week_starting: new Date(`${week}T00:00:00.000Z`) } }, select: { id: true, student_id: true, author_id: true } });
  if (!evidence || (await prismaClient.iepAttachment.count({ where: { evidence_id: evidence.id } })) > 0) return;
  const bytes = new Uint8Array(await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 180, g: 40, b: 50 } } }).webp().toBuffer());
  const storage_key = `${evidence.student_id}/${randomUUID()}`;
  await mediaStorage.put(storage_key, bytes);
  await prismaClient.iepAttachment.create({
    data: { evidence_id: evidence.id, student_id: evidence.student_id, uploaded_by_id: evidence.author_id, original_name: "work.webp", content_type: "WEBP", size_bytes: bytes.length, checksum_sha256: randomUUID().replaceAll("-", "").repeat(2), storage_key },
  });
}

// Sets the review phases of the unit of a class for one kind of report: each group the people of one phase, who must have signed in once.
export async function setReviewPhases(classId: string, kind: "MONTHLY" | "MID_SEMESTER" | "SEMESTER", ...groups: TestPerson[][]): Promise<void> {
  const reviewKind = { MONTHLY: "CLASS_REPORT", MID_SEMESTER: "CLASS_MID_SEMESTER", SEMESTER: "CLASS_SEMESTER" } as const;
  const unitId = (await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade: { select: { unit_id: true } } } })).grade.unit_id!;
  await prismaClient.unitReviewPhase.deleteMany({ where: { unit_id: unitId, kind: reviewKind[kind] } });
  for (const [position, people] of groups.entries()) {
    const users = await prismaClient.user.findMany({ where: { email: { in: people.map((person) => person.email) } }, select: { id: true } });
    await prismaClient.unitReviewPhase.create({ data: { unit_id: unitId, kind: reviewKind[kind], position, reviewers: { create: users.map((user) => ({ user_id: user.id })) } } });
  }
}
