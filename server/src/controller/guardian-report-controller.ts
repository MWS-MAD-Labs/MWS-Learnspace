import type { Context } from "hono";
import { guardianPdfResponse } from "../utils/guardian-report-pdf";
import { GuardianReportService } from "../service/guardian-report-service";
import type { GuardianVariables } from "../type/guardian-context";
import { GuardianReportValidation } from "../validation/guardian-report-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: GuardianVariables }>;

export class GuardianReportController {
  static async list(c: Ctx) {
    const query = Validation.validate(GuardianReportValidation.LIST_QUERY, c.req.query());
    return c.json({ data: await GuardianReportService.list(c.get("guardian"), query) });
  }

  static async get(c: Ctx) {
    const params = Validation.validate(GuardianReportValidation.PARAMS, c.req.param());
    return c.json({ data: await GuardianReportService.get(c.get("guardian"), params.id) });
  }

  static async pdf(c: Ctx) {
    const params = Validation.validate(GuardianReportValidation.PARAMS, c.req.param());
    const file = await guardianPdfResponse(await GuardianReportService.copy(c.get("guardian"), params.id));
    return c.body(file.bytes as Uint8Array<ArrayBuffer>, 200, file.headers);
  }

  static async acknowledge(c: Ctx) {
    const params = Validation.validate(GuardianReportValidation.PARAMS, c.req.param());
    return c.json({ data: await GuardianReportService.acknowledge(c.get("guardian"), params.id) });
  }
}
