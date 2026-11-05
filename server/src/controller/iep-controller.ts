import type { Context } from "hono";
import { IepService } from "../service/iep-service";
import type { AuthVariables } from "../type/hono-context";
import { IepValidation } from "../validation/iep-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: AuthVariables }>;

const body = async (c: Ctx) => c.req.json().catch(() => null);

export class IepController {
  static async list(c: Ctx) {
    const query = Validation.validate(IepValidation.LIST_QUERY, c.req.query());
    return c.json({ data: await IepService.list(query, c.get("principal")) });
  }

  static async get(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepService.get(params.id, c.get("principal")) });
  }

  static async addGoal(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepValidation.GOAL, await body(c));
    return c.json({ data: await IepService.addGoal(params.id, request, c.get("principal")) }, 201);
  }

  static async reviseGoal(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepValidation.GOAL_VERSION, await body(c));
    return c.json({ data: await IepService.reviseGoal(params.id, request, c.get("principal")) });
  }

  static async reopenGoal(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepValidation.REOPEN, await body(c));
    return c.json({ data: await IepService.reopenGoal(params.id, request, c.get("principal")) });
  }

  static async setReadiness(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepValidation.READINESS, await body(c));
    return c.json({ data: await IepService.setReadiness(params.id, request, c.get("principal")) });
  }
}
