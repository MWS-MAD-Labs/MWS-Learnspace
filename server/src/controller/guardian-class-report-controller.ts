import { PERIOD_KIND, type PeriodKind } from "../constants/class-report";
import type { Context } from "hono";
import { classReportFileName, renderClassReportPdf } from "../utils/class-report-pdf";
import { pdfHeaders } from "../utils/pdf-kit";
import { ClassReportPhotoService } from "../service/class-report-photo-service";
import { MidSemesterSheetService } from "../service/mid-semester-sheet-service";
import { GuardianClassReportService } from "../service/guardian-class-report-service";
import type { GuardianVariables } from "../type/guardian-context";
import { GuardianReportValidation } from "../validation/guardian-report-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: GuardianVariables }>;

// The kind of report a request is for, from the path it came by: the Mid Semester and the Semester report are read the same way.
const kindOf = (c: Ctx): PeriodKind => (c.req.path.includes(`/${PERIOD_KIND.MID_SEMESTER.segment}`) ? "MID_SEMESTER" : "SEMESTER");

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

  static async listMid(c: Ctx) {
    const query = Validation.validate(GuardianReportValidation.LIST_QUERY, c.req.query());
    return c.json({ data: await GuardianClassReportService.list(c.get("guardian"), query, kindOf(c)) });
  }

  static async getMid(c: Ctx) {
    const params = Validation.validate(GuardianReportValidation.PARAMS, c.req.param());
    return c.json({ data: await GuardianClassReportService.getMid(c.get("guardian"), params.id, kindOf(c)) });
  }

  // The PDF of the school, made from the copy the guardian reads. `inline=1` has it shown in the page; without it it is a file to keep.
  static async pdfMid(c: Ctx) {
    const params = Validation.validate(GuardianReportValidation.PARAMS, c.req.param());
    const query = Validation.validate(GuardianReportValidation.PDF_QUERY, c.req.query());
    const file = await MidSemesterSheetService.pdfOf(await GuardianClassReportService.copyMid(c.get("guardian"), params.id, kindOf(c)), query.inline === "1");
    return c.body(file.bytes as Uint8Array<ArrayBuffer>, 200, file.headers);
  }

  static async photoMid(c: Ctx) {
    const params = Validation.validate(GuardianReportValidation.PHOTO_PARAMS, c.req.param());
    const photo = await GuardianClassReportService.photoMid(c.get("guardian"), params.id, params.photo_id, kindOf(c));
    return c.body(photo.bytes as Uint8Array<ArrayBuffer>, 200, { "Content-Type": "image/webp", "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" });
  }

  static async acknowledgeMid(c: Ctx) {
    const params = Validation.validate(GuardianReportValidation.PARAMS, c.req.param());
    return c.json({ data: await GuardianClassReportService.acknowledgeMid(c.get("guardian"), params.id, kindOf(c)) });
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
