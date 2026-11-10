import type { Context } from "hono";
import { GuardianPortalService } from "../service/guardian-portal-service";
import type { AuthVariables } from "../type/hono-context";
import { GuardianPortalValidation } from "../validation/guardian-portal-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: AuthVariables }>;

export class GuardianPortalController {
  static async get(c: Ctx) {
    return c.json({ data: await GuardianPortalService.get() });
  }

  static async update(c: Ctx) {
    const body = Validation.validate(GuardianPortalValidation.BODY, await c.req.json().catch(() => null));
    return c.json({ data: await GuardianPortalService.update(body, c.get("principal")) });
  }
}
