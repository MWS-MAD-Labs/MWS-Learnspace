import { createHash } from "node:crypto";
import { web } from "../application/web";
import { CacheKey, cacheKey } from "../constants/cache";
import { GUARDIAN_SESSION_COOKIE } from "../constants/guardian-auth";
import { testOutbox } from "../lib/mailer";
import { redis } from "../lib/redis";

const hashed = (prefix: CacheKey, token: string) => cacheKey(prefix, createHash("sha256").update(token).digest("hex"));
const post = (path: string, body: unknown) => web.request(`/api/guardian-auth${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

// Signs a guardian in as a family does: asks for the link by mail and opens it. The keys of the link and the session go into `keys` for the test to clear.
export async function guardianCookie(email: string, keys: string[]): Promise<string> {
  testOutbox.length = 0;
  await redis.del(cacheKey(CacheKey.GUARDIAN_COOLDOWN, email.toLowerCase()));
  await post("/link/request", { email });
  const mail = testOutbox.find((item) => item.to === email.toLowerCase());
  if (!mail) throw new Error(`No sign-in link was mailed to ${email}`);
  const link = new URL(mail.text.match(/https?:\/\/\S+/)![0]).searchParams.get("link")!;
  keys.push(hashed(CacheKey.GUARDIAN_LINK, link));
  const res = await post("/link", { token: link });
  const session = /learnspace_guardian=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[1];
  if (!session) throw new Error(`The sign-in link of ${email} was refused: ${res.status}`);
  keys.push(hashed(CacheKey.GUARDIAN_SESSION, session));
  return `${GUARDIAN_SESSION_COOKIE}=${session}`;
}
