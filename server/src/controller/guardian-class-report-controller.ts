import type { Context } from "hono";
import { classReportFileName, renderClassReportPdf } from "../utils/class-report-pdf";
import { pdfHeaders } from "../utils/pdf-kit";
import { ClassReportPhotoService } from "../service/class-report-photo-service";
import { GuardianClassReportService } from "../service/guardian-class-report-service";
import type { GuardianVariables } from "../type/guardian-context";
import { GuardianReportValidation } from "../validation/guardian-report-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: GuardianVariables }>;

export class GuardianClassReportController {
  static async list(c: Ctx) {
    const query = Validation.validate(GuardianReportValidation.LIST_QUERY, c.req.query());
    return c.json({ data: await GuardianClassReportService.list(c.get("guardian"), query) });
  }

  static async get(c: Ctx) {
    const params = Validation.validate(GuardianReportValidation.PARAMS, c.req.param());
    return c.json({ data: await GuardianClassReportService.get(c.get("guardian"), params.id) });
  }

  static async pdf(c: Ctx) {
    const params = Validation.validate(GuardianReportValidation.PARAMS, c.req.param());
    const sheet = await GuardianClassReportService.copy(c.get("guardian"), params.id);
    return c.body((await renderClassReportPdf(sheet, await ClassReportPhotoService.forPdf(sheet))) as Uint8Array<ArrayBuffer>, 200, pdfHeaders(classReportFileName(sheet)));
  }

  static async photo(c: Ctx) {
    const params = Validation.validate(GuardianReportValidation.PHOTO_PARAMS, c.req.param());
    const photo = await GuardianClassReportService.photo(c.get("guardian"), params.id, params.photo_id);
    return c.body(photo.bytes as Uint8Array<ArrayBuffer>, 200, { "Content-Type": "image/webp", "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" });
  }

  static async acknowledge(c: Ctx) {
    const params = Validation.validate(GuardianReportValidation.PARAMS, c.req.param());
    return c.json({ data: await GuardianClassReportService.acknowledge(c.get("guardian"), params.id) });
  }
}
