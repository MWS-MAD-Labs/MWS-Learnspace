import type { Context } from "hono";
import { guardianPdfResponse } from "../service/guardian-report-pdf-service";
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

  static async photo(c: Ctx) {
    const params = Validation.validate(GuardianReportValidation.PHOTO_PARAMS, c.req.param());
    const photo = await GuardianReportService.photo(c.get("guardian"), params.id, params.photo_id);
    return c.body(photo.bytes as Uint8Array<ArrayBuffer>, 200, { "Content-Type": photo.contentType, "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" });
  }

  static async acknowledge(c: Ctx) {
    const params = Validation.validate(GuardianReportValidation.PARAMS, c.req.param());
    return c.json({ data: await GuardianReportService.acknowledge(c.get("guardian"), params.id) });
  }
}
