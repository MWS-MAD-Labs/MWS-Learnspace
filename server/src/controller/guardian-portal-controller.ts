import type { Context } from "hono";
import { GuardianPortalService } from "../service/guardian-portal-service";
import type { AuthVariables } from "../type/hono-context";
import { GuardianPortalValidation } from "../validation/guardian-portal-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: AuthVariables }>;

const bodyOf = (c: Ctx) => c.req.json().catch(() => null);

export class GuardianPortalController {
  static async get(c: Ctx) {
    return c.json({ data: await GuardianPortalService.get() });
  }

  static async update(c: Ctx) {
    const body = Validation.validate(GuardianPortalValidation.BODY, await bodyOf(c));
    return c.json({ data: await GuardianPortalService.update(body, c.get("principal")) });
  }

  static async periods(c: Ctx) {
    return c.json({ data: await GuardianPortalService.periods() });
  }

  static async addPeriod(c: Ctx) {
    const body = Validation.validate(GuardianPortalValidation.PERIOD, await bodyOf(c));
    return c.json({ data: await GuardianPortalService.addPeriod(body, c.get("principal")) }, 201);
  }

  static async changePeriod(c: Ctx) {
    const params = Validation.validate(GuardianPortalValidation.PARAMS, c.req.param());
    const body = Validation.validate(GuardianPortalValidation.PERIOD, await bodyOf(c));
    return c.json({ data: await GuardianPortalService.changePeriod(params.id, body, c.get("principal")) });
  }

  static async removePeriod(c: Ctx) {
    const params = Validation.validate(GuardianPortalValidation.PARAMS, c.req.param());
    return c.json({ data: await GuardianPortalService.removePeriod(params.id, c.get("principal")) });
  }
}
