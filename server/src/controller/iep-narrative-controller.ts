import type { Context } from "hono";
import { IepNarrativeTemplateService } from "../service/iep-narrative-template-service";
import type { AuthVariables } from "../type/hono-context";
import { IepNarrativeValidation } from "../validation/iep-narrative-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: AuthVariables }>;

const body = async (c: Ctx) => c.req.json().catch(() => null);

export class IepNarrativeController {
  static async list(c: Ctx) {
    return c.json({ data: await IepNarrativeTemplateService.list(c.get("principal")) });
  }

  static async save(c: Ctx) {
    const params = Validation.validate(IepNarrativeValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepNarrativeValidation.SAVE, await body(c));
    return c.json({ data: await IepNarrativeTemplateService.save(params.score, request, c.get("principal")) });
  }

  static async clear(c: Ctx) {
    const params = Validation.validate(IepNarrativeValidation.PARAMS, c.req.param());
    await IepNarrativeTemplateService.clear(params.score, c.get("principal"));
    return c.json({ data: true });
  }
}
