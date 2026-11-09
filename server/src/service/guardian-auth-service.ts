import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { CacheKey, cacheKey } from "../constants/cache";
import { GUARDIAN_MAIL_SUBJECT, GuardianAuthMessage } from "../constants/guardian-auth";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { logger } from "../lib/logger";
import { sendMail } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { GuardianPrincipal } from "../model/guardian-auth-model";
import type { GuardianRequestCodeRequest, GuardianVerifyRequest } from "../validation/guardian-auth-validation";

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const codeHash = (email: string, code: string) => sha256(`${email}:${code}`);

// Counts the try and returns the stored hash in one step, so two tries never share a count.
const TRY_SCRIPT = `
local hash = redis.call("hget", KEYS[1], "hash")
if not hash then return false end
local attempts = redis.call("hincrby", KEYS[1], "attempts", 1)
return {attempts, hash}
`;

export class GuardianAuthService {
  // Always looks the same from outside, so nobody can learn which emails are guardians.
  static async requestCode(request: GuardianRequestCodeRequest) {
    const { email } = request;
    const free = await redis.set(cacheKey(CacheKey.GUARDIAN_COOLDOWN, email), "1", "EX", LIMITS.GUARDIAN_CODE_COOLDOWN_SECONDS, "NX");
    if (free !== "OK") return;
    if ((await prismaClient.guardian.count({ where: { email, is_active: true } })) === 0) return;

    const code = randomInt(0, 10 ** LIMITS.GUARDIAN_CODE_LENGTH).toString().padStart(LIMITS.GUARDIAN_CODE_LENGTH, "0");
    const key = cacheKey(CacheKey.GUARDIAN_CODE, email);
    await redis.multi().del(key).hset(key, { hash: codeHash(email, code), attempts: 0 }).expire(key, LIMITS.GUARDIAN_CODE_TTL_SECONDS).exec();
    try {
      await sendMail({
        to: email,
        subject: GUARDIAN_MAIL_SUBJECT,
        text: `Your Learnspace sign-in code is ${code}. It is valid for ${LIMITS.GUARDIAN_CODE_TTL_SECONDS / 60} minutes. If you did not ask for it, you can ignore this message.`,
      });
    } catch (error) {
      await redis.del(key);
      logger.error("Guardian sign-in code was not sent", { error });
    }
  }

  // Returns the session token of a guardian who typed the right code.
  static async verify(request: GuardianVerifyRequest): Promise<string> {
    const { email, code } = request;
    const key = cacheKey(CacheKey.GUARDIAN_CODE, email);
    const tried = (await redis.eval(TRY_SCRIPT, 1, key)) as [number, string] | null;
    if (!tried) throw new ResponseError(401, GuardianAuthMessage.CODE_INVALID);

    const [attempts, stored] = tried;
    if (attempts > LIMITS.GUARDIAN_CODE_ATTEMPTS_MAX) {
      await redis.del(key);
      throw new ResponseError(429, GuardianAuthMessage.CODE_TOO_MANY_ATTEMPTS);
    }
    const given = Buffer.from(codeHash(email, code));
    const right = Buffer.from(stored);
    if (given.length !== right.length || !timingSafeEqual(given, right)) {
      if (attempts >= LIMITS.GUARDIAN_CODE_ATTEMPTS_MAX) await redis.del(key);
      throw new ResponseError(401, GuardianAuthMessage.CODE_INVALID);
    }

    await redis.del(key);
    const token = randomBytes(32).toString("base64url");
    await redis.set(cacheKey(CacheKey.GUARDIAN_SESSION, sha256(token)), email, "EX", LIMITS.GUARDIAN_SESSION_TTL_SECONDS);
    return token;
  }

  static async logout(token: string | undefined) {
    if (token) await redis.del(cacheKey(CacheKey.GUARDIAN_SESSION, sha256(token)));
  }

  // The children are read on every request, so a guardian Central removed loses access at the next sync.
  static async authenticate(token: string | undefined): Promise<GuardianPrincipal> {
    if (!token) throw new ResponseError(401, GuardianAuthMessage.UNAUTHORIZED);
    const sessionKey = cacheKey(CacheKey.GUARDIAN_SESSION, sha256(token));
    const email = await redis.get(sessionKey);
    if (!email) throw new ResponseError(401, GuardianAuthMessage.UNAUTHORIZED);

    const rows = await prismaClient.guardian.findMany({
      where: { email, is_active: true, student: { is_active: true } },
      select: { id: true, student_id: true, relationship: true, student: { select: { full_name: true } } },
      orderBy: [{ student: { full_name: "asc" } }, { id: "asc" }],
    });
    if (rows.length === 0) {
      await redis.del(sessionKey);
      throw new ResponseError(401, GuardianAuthMessage.UNAUTHORIZED);
    }
    return {
      email,
      children: rows.map((row) => ({ guardian_id: row.id, student_id: row.student_id, student_name: row.student.full_name, relationship: row.relationship })),
    };
  }
}
