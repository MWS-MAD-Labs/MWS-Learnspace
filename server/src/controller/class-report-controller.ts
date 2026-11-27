import type { Context } from "hono";
import { ClassReportService } from "../service/class-report-service";
import { ClassSubjectService } from "../service/class-subject-service";
import type { AuthVariables } from "../type/hono-context";
import { ClassValidation } from "../validation/class-validation";
import { ClassReportValidation } from "../validation/class-report-validation";
import { Validation } from "../validation/validation";

export class ClassReportController {
  static async classSubjects(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassValidation.CLASS_PARAMS, c.req.param());
    return c.json({ data: await ClassSubjectService.forClass(params.id, c.get("principal")) });
  }

  static async report(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
    return c.json({ data: await ClassReportService.get(params.id, params.month, c.get("principal")) });
  }

  static async saveSubject(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.SUBJECT_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.SAVE_SUBJECT, await c.req.json().catch(() => null));
    return c.json({ data: await ClassReportService.saveSubject(params.id, params.month, params.subject_id, request, c.get("principal")) });
  }

  static async gradeSubjects(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.GRADE_PARAMS, c.req.param());
    return c.json({ data: await ClassSubjectService.forGrade(params.id, c.get("principal")) });
  }

  static async setGradeSubjects(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.GRADE_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.SET_SUBJECTS, await c.req.json().catch(() => ({})));
    return c.json({ data: await ClassSubjectService.setForGrade(params.id, request, c.get("principal")) });
  }
}
