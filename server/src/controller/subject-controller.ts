import type { Context } from "hono";
import { Validation } from "../validation/validation";
import { ClassReportValidation } from "../validation/class-report-validation";
import { SubjectMergeService } from "../service/subject-merge-service";
import { SubjectService } from "../service/subject-service";

export class SubjectController {
  static async list(c: Context) {
    return c.json({ data: await SubjectService.list() });
  }

  static async merge(c: Context) {
    const params = Validation.validate(ClassReportValidation.MERGE_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.MERGE_SUBJECT, await c.req.json().catch(() => ({})));
    return c.json({ data: await SubjectMergeService.merge(params.id, request) });
  }

  static async setByReligion(c: Context) {
    const params = Validation.validate(ClassReportValidation.MERGE_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.SUBJECT_BY_RELIGION, await c.req.json().catch(() => ({})));
    return c.json({ data: await SubjectService.setByReligion(params.id, request) });
  }
}
