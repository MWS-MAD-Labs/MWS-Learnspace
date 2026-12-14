import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { AppEnvironment } from "../constants/environment";
import { GUARDIAN_SESSION_COOKIE } from "../constants/guardian-auth";
import { GuardianAuthService } from "../service/guardian-auth-service";
import { GuardianPortalService } from "../service/guardian-portal-service";
import type { GuardianVariables } from "../type/guardian-context";
import { GuardianAuthValidation } from "../validation/guardian-auth-validation";
import { Validation } from "../validation/validation";

const cookieOptions = () => ({ httpOnly: true, sameSite: "Lax" as const, secure: process.env.NODE_ENV === AppEnvironment.PRODUCTION, path: "/" });

export class GuardianAuthController {
  static async requestCode(c: Context) {
    await GuardianAuthService.requestCode(Validation.validate(GuardianAuthValidation.REQUEST_CODE, await c.req.json()));
    return c.json({ data: { sent: true } });
  }

  static async verify(c: Context) {
    const { token, maxAge } = await GuardianAuthService.verify(Validation.validate(GuardianAuthValidation.VERIFY, await c.req.json()));
    setCookie(c, GUARDIAN_SESSION_COOKIE, token, { ...cookieOptions(), maxAge });
    return c.json({ data: await GuardianAuthService.authenticate(token) });
  }

  static async signInWithLink(c: Context) {
    const { token, maxAge } = await GuardianAuthService.signInWithLink(Validation.validate(GuardianAuthValidation.LINK, await c.req.json()));
    setCookie(c, GUARDIAN_SESSION_COOKIE, token, { ...cookieOptions(), maxAge });
    return c.json({ data: await GuardianAuthService.authenticate(token) });
  }

  static async portalStatus(c: Context) {
    return c.json({ data: await GuardianPortalService.status() });
  }

  static async logout(c: Context) {
    await GuardianAuthService.logout(getCookie(c, GUARDIAN_SESSION_COOKIE));
    deleteCookie(c, GUARDIAN_SESSION_COOKIE, cookieOptions());
    return c.json({ data: { signed_out: true } });
  }

  static me(c: Context<{ Variables: GuardianVariables }>) {
    return c.json({ data: c.get("guardian") });
  }
}
