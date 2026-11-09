import type { Context, Next } from "hono";
import { getCookie } from "hono/cookie";
import { GUARDIAN_SESSION_COOKIE } from "../constants/guardian-auth";
import { GuardianAuthService } from "../service/guardian-auth-service";
import type { GuardianVariables } from "../type/guardian-context";

export const guardianAuthMiddleware = async (c: Context<{ Variables: GuardianVariables }>, next: Next) => {
  c.set("guardian", await GuardianAuthService.authenticate(getCookie(c, GUARDIAN_SESSION_COOKIE)));
  await next();
};
