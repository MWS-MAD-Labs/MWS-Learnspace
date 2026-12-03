import type { Context } from "hono";
import { ReviewChainService } from "../service/review-chain-service";
import type { AuthVariables } from "../type/hono-context";
import { ClassNarrativeValidation } from "../validation/class-narrative-validation";
import { Validation } from "../validation/validation";

export class ReviewChainController {
  static async set(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassNarrativeValidation.UNIT_PARAMS, c.req.param());
    const request = Validation.validate(ClassNarrativeValidation.SET_CHAIN, await c.req.json().catch(() => null));
    return c.json({ data: await ReviewChainService.set(params.id, request, c.get("principal")) });
  }
}
