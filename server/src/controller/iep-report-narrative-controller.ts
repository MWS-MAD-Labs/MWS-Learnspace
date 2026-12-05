import type { Context } from "hono";
import { IepReportNarrativeService } from "../service/iep-report-narrative-service";
import type { AuthVariables } from "../type/hono-context";
import { IepReportNarrativeValidation as V } from "../validation/iep-report-narrative-validation";
import { Validation } from "../validation/validation";

type C = Context<{ Variables: AuthVariables }>;
const body = (c: C) => c.req.json().catch(() => null);

export class IepReportNarrativeController {
  static async get(c: C) {
    const { id } = Validation.validate(V.PARAMS, c.req.param());
    return c.json({ data: await IepReportNarrativeService.get(id, c.get("principal")) });
  }

  static async save(c: C) {
    const { id, part } = Validation.validate(V.PART_PARAMS, c.req.param());
    const request = Validation.validate(V.SAVE, await body(c));
    return c.json({ data: await IepReportNarrativeService.save(id, part, request, c.get("principal")) });
  }

  static async done(c: C) {
    const { id, part } = Validation.validate(V.PART_PARAMS, c.req.param());
    const request = Validation.validate(V.DONE, await body(c));
    return c.json({ data: await IepReportNarrativeService.done(id, part, request.expected_version, c.get("principal")) });
  }

  static async reopen(c: C) {
    const { id, part } = Validation.validate(V.PART_PARAMS, c.req.param());
    return c.json({ data: await IepReportNarrativeService.reopen(id, part, c.get("principal")) });
  }

  static async decide(c: C) {
    const { id } = Validation.validate(V.PARAMS, c.req.param());
    const request = Validation.validate(V.DECISION, await body(c));
    return c.json({ data: await IepReportNarrativeService.decide(id, request, c.get("principal")) });
  }

  static async reviews(c: C) {
    const { id } = Validation.validate(V.PARAMS, c.req.param());
    return c.json({ data: await IepReportNarrativeService.reviews(id, c.get("principal")) });
  }
}
