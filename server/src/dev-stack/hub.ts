import { randomUUID } from "node:crypto";
import {
  ACCESS_COOKIE,
  ACCESS_TTL_SECONDS,
  ACTOR_COOKIE,
  ACTOR_TTL_SECONDS,
  DEFAULT_RETURN,
  HUB_AUDIENCE,
  HUB_ISSUER,
  KEY_ID,
  StackPath,
} from "./constants";
import { actorById, type DevActor } from "./actors";
import { signWith, type StackKeys } from "./keys";

const json = (value: unknown, init: ResponseInit = {}) => Response.json(value, init);

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

// What the real Hub puts in `hub_at`, for one actor. `sid` stays the same for a person's session.
export async function signAccessToken(keys: StackKeys, actor: DevActor, now: Date = new Date(), ttlSeconds: number = ACCESS_TTL_SECONDS): Promise<string> {
  const issued = Math.floor(now.getTime() / 1000);
  const header = encode({ alg: "RS256", typ: "JWT", kid: KEY_ID });
  const payload = encode({
    iss: HUB_ISSUER,
    aud: HUB_AUDIENCE,
    sub: actor.personId,
    email: actor.email,
    source: "employee",
    tags: [],
    sid: `dev-session-${actor.id}`,
    jti: randomUUID(),
    iat: issued,
    exp: issued + ttlSeconds,
  });
  return `${header}.${payload}.${await signWith(keys.privateKey, `${header}.${payload}`)}`;
}

const cookie = (name: string, value: string, maxAge: number) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;

export const cookieOf = (request: Request, name: string): string | null => {
  const part = (request.headers.get("cookie") ?? "").split(";").map((item) => item.trim()).find((item) => item.startsWith(`${name}=`));
  return part ? part.slice(name.length + 1) : null;
};

// The picker only sends a person back to this machine, never to an address someone typed in.
const LOCAL_RETURN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/;
export const safeReturn = (value: string | null) => (value && LOCAL_RETURN.test(value) ? value : DEFAULT_RETURN);

export function jwksResponse(keys: StackKeys) {
  return json({ keys: [{ ...keys.publicJwk, kid: KEY_ID, alg: "RS256", use: "sig" }] });
}

async function signedIn(keys: StackKeys, actor: DevActor, location: string): Promise<Response> {
  const headers = new Headers({ Location: location });
  headers.append("Set-Cookie", cookie(ACCESS_COOKIE, await signAccessToken(keys, actor), ACCESS_TTL_SECONDS));
  headers.append("Set-Cookie", cookie(ACTOR_COOKIE, actor.id, ACTOR_TTL_SECONDS));
  return new Response(null, { status: 302, headers });
}

const signedOut = (location: string) => {
  const headers = new Headers({ Location: location });
  headers.append("Set-Cookie", cookie(ACCESS_COOKIE, "", 0));
  headers.append("Set-Cookie", cookie(ACTOR_COOKIE, "", 0));
  return new Response(null, { status: 302, headers });
};

export async function login(request: Request, keys: StackKeys): Promise<Response> {
  const url = new URL(request.url);
  const actor = actorById(url.searchParams.get("actor") ?? "");
  if (!actor) return new Response("Unknown actor", { status: 404 });
  return signedIn(keys, actor, safeReturn(url.searchParams.get("return")));
}

// Like the real Hub: someone already signed in goes straight back to the app, anyone else to the picker.
export async function restore(request: Request, keys: StackKeys): Promise<Response> {
  const url = new URL(request.url);
  const target = safeReturn(url.searchParams.get("return"));
  const actor = actorById(cookieOf(request, ACTOR_COOKIE) ?? "");
  if (actor) return signedIn(keys, actor, target);
  return new Response(null, { status: 302, headers: { Location: `${StackPath.HOME}?return=${encodeURIComponent(target)}` } });
}

export const logout = () => signedOut(StackPath.HOME);

// The browser may call this from the app on another port, so the answer carries CORS headers for local origins.
function corsHeaders(origin: string | null): Headers {
  const headers = new Headers({ Vary: "Origin" });
  if (origin && LOCAL_RETURN.test(`${origin}/`)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Access-Control-Allow-Headers", "X-Requested-With, Content-Type");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  }
  return headers;
}

// The same rules as the real Hub: a local Origin, the X-Requested-With header, and a signed-in person.
export async function refresh(request: Request, keys: StackKeys): Promise<Response> {
  const origin = request.headers.get("origin");
  const headers = corsHeaders(origin);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (!origin || !LOCAL_RETURN.test(`${origin}/`) || !request.headers.get("x-requested-with")) {
    return json({ errors: "Forbidden" }, { status: 403, headers });
  }
  const actor = actorById(cookieOf(request, ACTOR_COOKIE) ?? "");
  if (!actor) {
    headers.append("Set-Cookie", cookie(ACCESS_COOKIE, "", 0));
    return json({ errors: "Unauthorized" }, { status: 401, headers });
  }
  headers.append("Set-Cookie", cookie(ACCESS_COOKIE, await signAccessToken(keys, actor), ACCESS_TTL_SECONDS));
  return json({ data: { expires_in: ACCESS_TTL_SECONDS } }, { headers });
}
