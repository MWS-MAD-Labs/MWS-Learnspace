import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { CacheKey, cacheKey } from "../constants/cache";
import { GUARDIAN_LINK_PARAM, GUARDIAN_MAIL_SUBJECT, GUARDIAN_SIGN_IN_PATH, GuardianAuthMessage } from "../constants/guardian-auth";
import { env } from "../lib/env";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { logger } from "../lib/logger";
import { sendMail } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { GuardianPrincipal } from "../model/guardian-auth-model";
import { codeMail } from "./guardian-mail";
import { GuardianPortalService } from "./guardian-portal-service";
import type { GuardianLinkRequest, GuardianRequestCodeRequest, GuardianVerifyRequest } from "../validation/guardian-auth-validation";

const SECONDS_PER_HOUR = 3600;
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
    // The hours are not a secret, so a closed portal can say so before it looks at the address.
    await GuardianPortalService.assertOpen();
    const free = await redis.set(cacheKey(CacheKey.GUARDIAN_COOLDOWN, email), "1", "EX", LIMITS.GUARDIAN_CODE_COOLDOWN_SECONDS, "NX");
    if (free !== "OK") return;
    if ((await prismaClient.guardian.count({ where: { email, is_active: true } })) === 0) return;

    const code = randomInt(0, 10 ** LIMITS.GUARDIAN_CODE_LENGTH).toString().padStart(LIMITS.GUARDIAN_CODE_LENGTH, "0");
    const key = cacheKey(CacheKey.GUARDIAN_CODE, email);
    await redis.multi().del(key).hset(key, { hash: codeHash(email, code), attempts: 0 }).expire(key, LIMITS.GUARDIAN_CODE_TTL_SECONDS).exec();
    try {
      await sendMail(codeMail({ to: email, subject: GUARDIAN_MAIL_SUBJECT, code, minutes: LIMITS.GUARDIAN_CODE_TTL_SECONDS / 60 }));
    } catch (error) {
      await redis.del(key);
      logger.error("Guardian sign-in code was not sent", { error });
    }
  }

  // Returns the session token of a guardian who typed the right code, and how long the session lasts.
  static async verify(request: GuardianVerifyRequest): Promise<{ token: string; maxAge: number }> {
    const { email, code } = request;
    const portal = await GuardianPortalService.assertOpen();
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
    return GuardianAuthService.startSession(email, portal.session_hours);
  }

  // The address of a sign-in link for one guardian address, put in the mails that tell of a report. Only a hash is kept. The link may be used
  // more than once while it lasts, as mail programs open links to check them before the guardian does.
  static async issueLink(email: string, seconds: number = LIMITS.GUARDIAN_LINK_TTL_SECONDS): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    await redis.set(cacheKey(CacheKey.GUARDIAN_LINK, sha256(token)), email, "EX", Math.max(1, Math.round(seconds)));
    return `${env.APP_BASE_URL}${GUARDIAN_SIGN_IN_PATH}?${GUARDIAN_LINK_PARAM}=${token}`;
  }

  // Signs in the guardian the link was made for, if it still lasts and the address is still a guardian.
  static async signInWithLink(request: GuardianLinkRequest): Promise<{ token: string; maxAge: number }> {
    const portal = await GuardianPortalService.assertOpen();
    const email = await redis.get(cacheKey(CacheKey.GUARDIAN_LINK, sha256(request.token)));
    if (!email || (await prismaClient.guardian.count({ where: { email, is_active: true } })) === 0) throw new ResponseError(401, GuardianAuthMessage.LINK_INVALID);
    return GuardianAuthService.startSession(email, portal.session_hours);
  }

  private static async startSession(email: string, hours: number): Promise<{ token: string; maxAge: number }> {
    const token = randomBytes(32).toString("base64url");
    const maxAge = hours * SECONDS_PER_HOUR;
    await redis.set(cacheKey(CacheKey.GUARDIAN_SESSION, sha256(token)), email, "EX", maxAge);
    return { token, maxAge };
  }

  static async logout(token: string | undefined) {
    if (token) await redis.del(cacheKey(CacheKey.GUARDIAN_SESSION, sha256(token)));
  }

  // The children are read on every request, so a guardian Central removed loses access at the next sync.
  static async authenticate(token: string | undefined): Promise<GuardianPrincipal> {
    if (!token) throw new ResponseError(401, GuardianAuthMessage.UNAUTHORIZED);
    // Closed hours refuse the request but keep the session, which works again when the portal opens.
    await GuardianPortalService.assertOpen();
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
