import type { Context } from "hono";
import { SchoolHourService } from "../service/school-hour-service";
import type { AuthVariables } from "../type/hono-context";
import { SchoolHourValidation } from "../validation/school-hour-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: AuthVariables }>;

export class SchoolHourController {
  static async list(c: Ctx) {
    return c.json({ data: await SchoolHourService.list() });
  }

  static async create(c: Ctx) {
    const body = Validation.validate(SchoolHourValidation.BODY, await c.req.json().catch(() => null));
    return c.json({ data: await SchoolHourService.create(body, c.get("principal")) }, 201);
  }

  static async update(c: Ctx) {
    const params = Validation.validate(SchoolHourValidation.PARAMS, c.req.param());
    const body = Validation.validate(SchoolHourValidation.BODY, await c.req.json().catch(() => null));
    return c.json({ data: await SchoolHourService.update(params.id, body) });
  }

  static async remove(c: Ctx) {
    const params = Validation.validate(SchoolHourValidation.PARAMS, c.req.param());
    return c.json({ data: await SchoolHourService.remove(params.id) });
  }
}
