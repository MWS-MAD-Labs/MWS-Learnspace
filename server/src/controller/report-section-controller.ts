import type { Context } from "hono";
import { ReportSectionService } from "../service/report-section-service";
import type { AuthVariables } from "../type/hono-context";
import { ClassReportValidation } from "../validation/class-report-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: AuthVariables }>;
const body = (c: Ctx) => c.req.json().catch(() => ({}));

// The parts of the Monthly report of a grade; each answer is every section of the grade, in order.
export class ReportSectionController {
  static async create(c: Ctx) {
    const params = Validation.validate(ClassReportValidation.GRADE_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.SAVE_SECTION, await body(c));
    return c.json({ data: await ReportSectionService.create(params.id, request, c.get("principal")) }, 201);
  }

  static async order(c: Ctx) {
    const params = Validation.validate(ClassReportValidation.GRADE_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.ORDER_SECTIONS, await body(c));
    return c.json({ data: await ReportSectionService.order(params.id, request, c.get("principal")) });
  }

  static async update(c: Ctx) {
    const params = Validation.validate(ClassReportValidation.SECTION_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.SAVE_SECTION, await body(c));
    return c.json({ data: await ReportSectionService.update(params.id, request, c.get("principal")) });
  }

  static async remove(c: Ctx) {
    const params = Validation.validate(ClassReportValidation.SECTION_PARAMS, c.req.param());
    return c.json({ data: await ReportSectionService.remove(params.id, c.get("principal")) });
  }
}
