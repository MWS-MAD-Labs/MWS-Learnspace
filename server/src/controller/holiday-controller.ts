import type { Context } from "hono";
import { HolidayService } from "../service/holiday-service";
import type { AuthVariables } from "../type/hono-context";
import { HolidayValidation } from "../validation/holiday-validation";
import { Validation } from "../validation/validation";

export class HolidayController {
  static async list(c: Context<{ Variables: AuthVariables }>) {
    return c.json({ data: await HolidayService.list() });
  }

  static async create(c: Context<{ Variables: AuthVariables }>) {
    const body = Validation.validate(HolidayValidation.BODY, await c.req.json().catch(() => null));
    return c.json({ data: await HolidayService.create(body, c.get("principal")) }, 201);
  }

  static async update(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(HolidayValidation.PARAMS, c.req.param());
    const body = Validation.validate(HolidayValidation.BODY, await c.req.json().catch(() => null));
    return c.json({ data: await HolidayService.update(params.id, body) });
  }

  static async remove(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(HolidayValidation.PARAMS, c.req.param());
    return c.json({ data: await HolidayService.remove(params.id) });
  }
}
