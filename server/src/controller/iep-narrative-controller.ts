import type { Context } from "hono";
import { IepNarrativeTemplateService } from "../service/iep-narrative-template-service";
import type { AuthVariables } from "../type/hono-context";
import { IepNarrativeValidation } from "../validation/iep-narrative-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: AuthVariables }>;

const body = async (c: Ctx) => c.req.json().catch(() => null);

export class IepNarrativeController {
  static async list(c: Ctx) {
    const query = Validation.validate(IepNarrativeValidation.QUERY, c.req.query());
    return c.json({ data: await IepNarrativeTemplateService.list(query, c.get("principal")) });
  }

  static async create(c: Ctx) {
    const request = Validation.validate(IepNarrativeValidation.CREATE, await body(c));
    return c.json({ data: await IepNarrativeTemplateService.create(request, c.get("principal")) }, 201);
  }

  static async update(c: Ctx) {
    const params = Validation.validate(IepNarrativeValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepNarrativeValidation.UPDATE, await body(c));
    return c.json({ data: await IepNarrativeTemplateService.update(params.id, request, c.get("principal")) });
  }

  static async setActive(c: Ctx) {
    const params = Validation.validate(IepNarrativeValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepNarrativeValidation.ACTIVE, await body(c));
    return c.json({ data: await IepNarrativeTemplateService.setActive(params.id, request, c.get("principal")) });
  }
}
