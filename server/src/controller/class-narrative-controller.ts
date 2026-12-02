import type { Context } from "hono";
import { ClassNarrativeEditService } from "../service/class-narrative-edit-service";
import { ClassNarrativeService } from "../service/class-narrative-service";
import type { AuthVariables } from "../type/hono-context";
import { Validation } from "../validation/validation";
import { ClassNarrativeValidation } from "../validation/class-narrative-validation";
import { ClassReportValidation } from "../validation/class-report-validation";

type C = Context<{ Variables: AuthVariables }>;

export class ClassNarrativeController {
  static async get(c: C) {
    const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
    return c.json({ data: await ClassNarrativeService.get(params.id, params.month, c.get("principal")) });
  }

  static async saveSubject(c: C) {
    const params = Validation.validate(ClassReportValidation.SUBJECT_PARAMS, c.req.param());
    const request = Validation.validate(ClassNarrativeValidation.SAVE_SUBJECT, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeService.saveSubject(params.id, params.month, params.subject_id, request, c.get("principal")) });
  }

  static async submit(c: C) {
    const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
    const request = Validation.validate(ClassNarrativeValidation.SUBMIT, await c.req.json().catch(() => null));
    await ClassNarrativeService.submit(params.id, params.month, request, c.get("principal"));
    return c.json({ data: true });
  }

  static async decide(c: C) {
    const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
    const request = Validation.validate(ClassNarrativeValidation.DECIDE, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeService.decide(params.id, params.month, request, c.get("principal")) });
  }

  static async reviews(c: C) {
    const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
    return c.json({ data: await ClassNarrativeService.reviews(params.id, params.month, c.get("principal")) });
  }

  static async edit(c: C) {
    const params = Validation.validate(ClassReportValidation.STUDENT_PARAMS, c.req.param());
    const request = Validation.validate(ClassNarrativeValidation.EDIT, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeEditService.edit(params.id, params.month, params.student_id, request, c.get("principal")) });
  }

  static async reset(c: C) {
    const params = Validation.validate(ClassReportValidation.STUDENT_PARAMS, c.req.param());
    const request = Validation.validate(ClassNarrativeValidation.RESET, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeEditService.reset(params.id, params.month, params.student_id, request, c.get("principal")) });
  }

  static async pending(c: C) {
    const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
    return c.json({ data: await ClassNarrativeEditService.pending(params.id, params.month, c.get("principal")) });
  }

  static async review(c: C) {
    const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
    const request = Validation.validate(ClassNarrativeValidation.REVIEW, await c.req.json().catch(() => null));
    return c.json({ data: { reviewed: await ClassNarrativeEditService.review(params.id, params.month, request, c.get("principal")) } });
  }
}
