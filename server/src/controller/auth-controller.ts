import type { Context } from "hono";
import { AuthService } from "../service/auth-service";
import type { AuthVariables } from "../type/hono-context";
import { AuthValidation } from "../validation/auth-validation";
import { Validation } from "../validation/validation";

export class AuthController {
  static async sso(c: Context) {
    const query = Validation.validate(AuthValidation.SSO_QUERY, c.req.query());
    return c.redirect(await AuthService.ssoRedirect(query, c.req.header("cookie")), 302);
  }

  static me(c: Context<{ Variables: AuthVariables }>) {
    return c.json({ data: AuthService.toMeResponse(c.get("principal")) });
  }
}
